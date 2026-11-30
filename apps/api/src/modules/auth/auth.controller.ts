import type { Request, Response } from "express";
import type {
  ChangePasswordInput,
  DeleteAccountInput,
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
  UpdateProfileInput,
} from "@leveldev/shared";
import { AppError } from "../../common/AppError.js";
import { asyncHandler, created, ok } from "../../common/http.js";
import { authService } from "./auth.service.js";
import { REFRESH_COOKIE_NAME } from "./tokens.js";

export const authController = {
  register: asyncHandler(async (req: Request, res: Response) => {
    const input = req.body as RegisterInput;
    created(res, await authService.register(input, res));
  }),

  login: asyncHandler(async (req: Request, res: Response) => {
    const input = req.body as LoginInput;
    ok(res, await authService.login(input, res));
  }),

  refresh: asyncHandler(async (req: Request, res: Response) => {
    const token = req.cookies[REFRESH_COOKIE_NAME] as string | undefined;
    ok(res, await authService.refresh(token, res));
  }),

  logout: asyncHandler(async (req: Request, res: Response) => {
    const token = req.cookies[REFRESH_COOKIE_NAME] as string | undefined;
    await authService.logout(token, res);
    res.status(204).end();
  }),

  me: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    ok(res, await authService.getMe(req.user.id));
  }),

  updateMe: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    const input = req.body as UpdateProfileInput;
    ok(res, await authService.updateProfile(req.user.id, input));
  }),

  changePassword: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    const input = req.body as ChangePasswordInput;
    const refreshToken = req.cookies[REFRESH_COOKIE_NAME] as string | undefined;
    await authService.changePassword(req.user.id, input, refreshToken);
    res.status(204).end();
  }),

  deleteMe: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    const { password } = req.body as DeleteAccountInput;
    await authService.deleteAccount(req.user.id, password, res);
    res.status(204).end();
  }),

  forgotPassword: asyncHandler(async (req: Request, res: Response) => {
    const { email } = req.body as ForgotPasswordInput;
    await authService.forgotPassword(email);
    ok(res, { sent: true });
  }),

  resetPassword: asyncHandler(async (req: Request, res: Response) => {
    const { token, password } = req.body as ResetPasswordInput;
    await authService.resetPassword(token, password);
    ok(res, { reset: true });
  }),

  verifyEmail: asyncHandler(async (_req: Request, _res: Response) => {
    // MVP : vérification email désactivée (prévue en V2).
    throw AppError.badRequest("Email verification is not enabled yet");
  }),
};
