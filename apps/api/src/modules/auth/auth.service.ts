import argon2 from "argon2";
import type { Response } from "express";
import type { User } from "@prisma/client";
import { prisma } from "../../common/prisma.js";
import type {
  AuthResponse,
  ChangePasswordInput,
  LoginInput,
  PublicUser,
  RegisterInput,
  UpdateProfileInput,
} from "@leveldev/shared";
import { AppError } from "../../common/AppError.js";
import { getEnv } from "../../config/env.js";
import { usersRepository } from "../users/users.repository.js";
import { toPublicUser } from "../users/users.serializer.js";
import { sendEmail, passwordResetEmail } from "../email/email.service.js";
import {
  REFRESH_COOKIE_NAME,
  clearRefreshCookieOptions,
  generateRefreshToken,
  generateResetToken,
  hashToken,
  refreshCookieOptions,
  signAccessToken,
} from "./tokens.js";

const REFRESH_TOKEN_TTL_DAYS = () => getEnv().JWT_REFRESH_TTL_DAYS;
const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;

// Dummy hash to keep login timing roughly constant for unknown emails.
const DUMMY_HASH =
  "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

function buildAuthResponse(user: User, accessToken: string): AuthResponse {
  return { accessToken, user: toPublicUser(user) };
}

async function issueTokens(user: User, res: Response): Promise<AuthResponse> {
  const refreshToken = generateRefreshToken();
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_DAYS() * 24 * 60 * 60 * 1000);
  await usersRepository.createRefreshToken({
    userId: user.id,
    tokenHash: hashToken(refreshToken),
    expiresAt,
  });
  res.cookie(
    REFRESH_COOKIE_NAME,
    refreshToken,
    refreshCookieOptions(REFRESH_TOKEN_TTL_DAYS() * 24 * 60 * 60 * 1000),
  );
  return buildAuthResponse(user, signAccessToken({ sub: user.id, role: user.role }));
}

export const authService = {
  async register(input: RegisterInput, res: Response): Promise<AuthResponse> {
    const existing = await usersRepository.findByEmail(input.email);
    if (existing) throw AppError.conflict("Email already registered");

    const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
    const user = await usersRepository.create({
      email: input.email,
      passwordHash,
      name: input.name,
      role: input.role,
    });
    return issueTokens(user, res);
  },

  async login(input: LoginInput, res: Response): Promise<AuthResponse> {
    const user = await usersRepository.findByEmail(input.email);
    const hashToVerify = user?.passwordHash ?? DUMMY_HASH;
    const valid = await argon2.verify(hashToVerify, input.password).catch(() => false);
    if (!user || !valid) throw AppError.unauthorized("Invalid email or password");
    return issueTokens(user, res);
  },

  async refresh(refreshToken: string | undefined, res: Response): Promise<AuthResponse> {
    if (!refreshToken) throw AppError.unauthorized("Missing refresh token");
    const stored = await usersRepository.findRefreshTokenByHash(hashToken(refreshToken));
    if (!stored) throw AppError.unauthorized("Invalid refresh token");
    if (stored.revokedAt !== null || stored.expiresAt < new Date()) {
      throw AppError.unauthorized("Invalid refresh token");
    }
    // Rotation : révoquer l'ancien jeton avant d'en émettre un nouveau.
    await usersRepository.revokeRefreshToken(stored.id);
    res.clearCookie(REFRESH_COOKIE_NAME, clearRefreshCookieOptions());
    return issueTokens(stored.user, res);
  },

  async logout(refreshToken: string | undefined, res: Response): Promise<void> {
    if (refreshToken) {
      const stored = await usersRepository.findRefreshTokenByHash(hashToken(refreshToken));
      if (stored?.revokedAt === null) {
        await usersRepository.revokeRefreshToken(stored.id);
      }
    }
    res.clearCookie(REFRESH_COOKIE_NAME, clearRefreshCookieOptions());
  },

  async getMe(userId: string): Promise<PublicUser> {
    const user = await usersRepository.findById(userId);
    if (!user) throw AppError.unauthorized("User not found");
    return toPublicUser(user);
  },

  async updateProfile(userId: string, input: UpdateProfileInput): Promise<PublicUser> {
    const user = await usersRepository.findById(userId);
    if (!user) throw AppError.unauthorized("User not found");
    const updated = await usersRepository.updateName(userId, input.name);
    return toPublicUser(updated);
  },

  async changePassword(
    userId: string,
    input: ChangePasswordInput,
    currentRefreshToken?: string,
  ): Promise<void> {
    const user = await usersRepository.findById(userId);
    if (!user) throw AppError.unauthorized("User not found");
    const valid = await argon2.verify(user.passwordHash, input.currentPassword).catch(() => false);
    if (!valid) throw AppError.unauthorized("Invalid password");

    const passwordHash = await argon2.hash(input.newPassword, { type: argon2.argon2id });
    await usersRepository.updatePasswordHash(userId, passwordHash);
    // Révoque les autres sessions ; la session courante reste active.
    if (currentRefreshToken) {
      await usersRepository.revokeOtherRefreshTokens(userId, hashToken(currentRefreshToken));
    }
  },

  async deleteAccount(userId: string, password: string, res: Response): Promise<void> {
    const user = await usersRepository.findById(userId);
    if (!user) throw AppError.unauthorized("User not found");
    const valid = await argon2.verify(user.passwordHash, password).catch(() => false);
    if (!valid) throw AppError.unauthorized("Invalid password");

    // Attempt.userId est SetNull : on supprime explicitement les tentatives
    // (réponses en cascade) avant le compte, puis les tests possédés.
    await prisma.$transaction(async (tx) => {
      await tx.attempt.deleteMany({ where: { userId } });
      await tx.test.deleteMany({ where: { ownerId: userId } });
      await tx.user.delete({ where: { id: userId } });
    });
    res.clearCookie(REFRESH_COOKIE_NAME, clearRefreshCookieOptions());
  },

  async forgotPassword(email: string): Promise<void> {
    // Ne jamais révéler si l'email existe.
    const user = await usersRepository.findByEmail(email);
    if (!user) return;

    const resetToken = generateResetToken();
    await usersRepository.createPasswordReset({
      userId: user.id,
      tokenHash: hashToken(resetToken),
      expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
    });

    const env = getEnv();
    const resetUrl = `${env.WEB_ORIGIN}/reset-password?token=${resetToken}`;
    const mail = passwordResetEmail(resetUrl, user.locale);
    await sendEmail({ to: user.email, ...mail });
  },

  async resetPassword(token: string, newPassword: string): Promise<void> {
    const stored = await usersRepository.findValidPasswordReset(hashToken(token));
    if (!stored) throw AppError.badRequest("Invalid or expired reset token");

    const passwordHash = await argon2.hash(newPassword, { type: argon2.argon2id });
    await usersRepository.markPasswordResetUsed(stored.id);
    await usersRepository.updatePasswordHash(stored.userId, passwordHash);
    await usersRepository.revokeAllUserRefreshTokens(stored.userId);
  },
};
