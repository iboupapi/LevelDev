import { Router } from "express";
import rateLimit from "express-rate-limit";
import type { NextFunction, Request, Response } from "express";
import {
  createFeedbackSchema,
  updateFeedbackStatusSchema,
  feedbackCategorySchema,
  feedbackStatusSchema,
} from "@leveldev/shared";
import { prisma } from "../../common/prisma.js";
import { AppError } from "../../common/AppError.js";
import { asyncHandler, ok, validateBody } from "../../common/http.js";
import { authenticate, requireRole } from "../auth/auth.middleware.js";
import { verifyAccessToken } from "../auth/tokens.js";

export const feedbackRouter = Router();

/** Auth optionnelle : attache req.user si un token valide est présent. */
function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (header?.startsWith("Bearer ")) {
    try {
      const payload = verifyAccessToken(header.slice(7));
      req.user = { id: payload.sub, role: payload.role };
    } catch {
      // Token invalide/expiré : on continue en anonyme.
    }
  }
  next();
}

/** 5 feedbacks / heure, par utilisateur connecté ou par IP sinon. */
const feedbackLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => (req.user ? `user:${req.user.id}` : `ip:${req.ip ?? "unknown"}`),
  handler: (_req, res) => {
    res.status(429).json({
      error: { code: "RATE_LIMITED", message: "Too much feedback, try again later" },
    });
  },
});

feedbackRouter.post(
  "/",
  optionalAuth,
  feedbackLimiter,
  validateBody(createFeedbackSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as {
      category: string;
      rating?: number;
      message: string;
      route?: string;
      website?: string;
    };
    // Honeypot : les bots remplissent le champ caché → on fait semblant d'accepter.
    if (body.website) {
      ok(res, { id: "ok", createdAt: new Date().toISOString() }, 201);
      return;
    }
    const feedback = await prisma.feedback.create({
      data: {
        userId: req.user?.id ?? null,
        category: body.category as never,
        rating: body.rating ?? null,
        message: body.message,
        route: body.route ?? null,
        userAgent: req.headers["user-agent"]?.slice(0, 300) ?? null,
      },
      select: { id: true, createdAt: true },
    });
    ok(res, feedback, 201);
  }),
);

// --- Administration (rôle ADMIN) ---

feedbackRouter.get(
  "/admin",
  authenticate,
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const { type, status } = req.query as { type?: string; status?: string };
    const where: Record<string, unknown> = {};
    if (type && feedbackCategorySchema.safeParse(type).success) where.category = type;
    if (status && feedbackStatusSchema.safeParse(status).success) where.status = status;
    const items = await prisma.feedback.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 300,
      select: {
        id: true,
        userId: true,
        category: true,
        rating: true,
        message: true,
        route: true,
        userAgent: true,
        status: true,
        createdAt: true,
      },
    });
    ok(res, {
      items: items.map((f) => ({ ...f, createdAt: f.createdAt.toISOString() })),
    });
  }),
);

feedbackRouter.patch(
  "/admin/:id",
  authenticate,
  requireRole("ADMIN"),
  validateBody(updateFeedbackStatusSchema),
  asyncHandler(async (req, res) => {
    const { id } = req.params as { id: string };
    const { status } = req.body as { status: "NEW" | "READ" | "DONE" };
    const existing = await prisma.feedback.findUnique({ where: { id }, select: { id: true } });
    if (!existing) throw AppError.notFound("feedback_not_found");
    const updated = await prisma.feedback.update({
      where: { id },
      data: { status },
      select: { id: true, status: true },
    });
    ok(res, updated);
  }),
);
