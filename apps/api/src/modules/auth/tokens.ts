import { createHash, randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import type { CookieOptions } from "express";
import { getEnv } from "../../config/env.js";
import { AppError } from "../../common/AppError.js";
import type { Role } from "@leveldev/shared";

export const REFRESH_COOKIE_NAME = "ld_refresh";
const REFRESH_TOKEN_BYTES = 48;

export interface AccessTokenPayload {
  sub: string;
  role: Role;
}

export function signAccessToken(payload: AccessTokenPayload): string {
  const env = getEnv();
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_TTL as NonNullable<jwt.SignOptions["expiresIn"]>,
    issuer: "leveldev",
    audience: "leveldev-api",
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const env = getEnv();
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
      issuer: "leveldev",
      audience: "leveldev-api",
    });
    if (typeof decoded === "string" || typeof decoded.sub !== "string") {
      throw new Error("bad payload");
    }
    return { sub: decoded.sub, role: decoded.role as Role };
  } catch {
    throw AppError.unauthorized("Invalid or expired access token");
  }
}

export function generateRefreshToken(): string {
  return randomBytes(REFRESH_TOKEN_BYTES).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function generateResetToken(): string {
  return randomBytes(32).toString("base64url");
}

export function refreshCookieOptions(maxAgeMs: number): CookieOptions {
  const env = getEnv();
  return {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    domain: env.COOKIE_DOMAIN === "localhost" ? undefined : env.COOKIE_DOMAIN,
    path: "/",
    maxAge: maxAgeMs,
  };
}

export function clearRefreshCookieOptions(): CookieOptions {
  return { ...refreshCookieOptions(0), maxAge: 0 };
}
