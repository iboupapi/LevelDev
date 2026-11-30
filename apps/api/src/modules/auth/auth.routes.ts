import { Router } from "express";
import rateLimit from "express-rate-limit";
import { getEnv } from "../../config/env.js";
import {
  changePasswordSchema,
  deleteAccountSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
} from "@leveldev/shared";
import { validateBody } from "../../common/http.js";
import { authController } from "./auth.controller.js";
import { authenticate } from "./auth.middleware.js";

const authLimiter = rateLimit({
  windowMs: 60_000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => getEnv().NODE_ENV === "test",
  handler: (_req, res) => {
    res.status(429).json({
      error: { code: "RATE_LIMITED", message: "Too many attempts, try again later" },
    });
  },
});

export const authRouter = Router();

authRouter.post("/register", authLimiter, validateBody(registerSchema), authController.register);
authRouter.post("/login", authLimiter, validateBody(loginSchema), authController.login);
authRouter.post("/refresh", authController.refresh);
authRouter.post("/logout", authController.logout);
authRouter.post(
  "/forgot-password",
  authLimiter,
  validateBody(forgotPasswordSchema),
  authController.forgotPassword,
);
authRouter.post("/reset-password", validateBody(resetPasswordSchema), authController.resetPassword);
authRouter.post("/verify-email", authController.verifyEmail);
authRouter.get("/me", authenticate, authController.me);
authRouter.patch("/me", authenticate, validateBody(updateProfileSchema), authController.updateMe);
authRouter.post(
  "/change-password",
  authenticate,
  validateBody(changePasswordSchema),
  authController.changePassword,
);
authRouter.delete(
  "/me",
  authenticate,
  authLimiter,
  validateBody(deleteAccountSchema),
  authController.deleteMe,
);
