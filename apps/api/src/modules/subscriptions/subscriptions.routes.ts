import { Router } from "express";
import { z } from "zod";
import { isPlanId, planIds } from "@leveldev/shared";
import type { AdminSubscriptionDetailDto, AdminSubscriptionUserDto } from "@leveldev/shared";
import { prisma } from "../../common/prisma.js";
import { AppError } from "../../common/AppError.js";
import { asyncHandler, ok, userId, validateBody } from "../../common/http.js";
import { authenticate, requireRole } from "../auth/auth.middleware.js";
import { logger } from "../../common/logger.js";
import { getEntitlements, resolvePlan } from "./entitlements.service.js";

export const subscriptionsRouter = Router();

subscriptionsRouter.use(authenticate);

/** Mes droits : plan effectif, limites et jauges d'usage. */
subscriptionsRouter.get(
  "/me",
  asyncHandler(async (req, res) => {
    ok(res, await getEntitlements(userId(req)));
  }),
);

// ---------- Administration (rôle ADMIN) ----------

export const adminSubscriptionsRouter = Router();

adminSubscriptionsRouter.use(authenticate, requireRole("ADMIN"));

const lookupQuery = z.object({ email: z.string().trim().min(3).max(254) });
const grantBody = z.object({
  email: z.string().trim().email().max(254),
  plan: z.string().refine(isPlanId, "invalid_plan"),
  /** Durée en jours ; absent = sans expiration. */
  durationDays: z.number().int().min(1).max(3650).optional(),
});
const idParams = z.object({ id: z.string().uuid() });

/** Recherche d'utilisateurs par email (contient, insensible à la casse). */
adminSubscriptionsRouter.get(
  "/lookup",
  asyncHandler(async (req, res) => {
    const { email } = lookupQuery.parse(req.query);
    const users = await prisma.user.findMany({
      where: { email: { contains: email, mode: "insensitive" } },
      orderBy: { email: "asc" },
      take: 10,
      select: { id: true, email: true, name: true, role: true },
    });
    const items: AdminSubscriptionUserDto[] = [];
    for (const u of users) {
      const { plan } = await resolvePlan(u);
      items.push({ id: u.id, email: u.email, name: u.name, role: u.role, plan });
    }
    ok(res, { items });
  }),
);

/** Détail : plan, abonnement courant, usage et historique des abonnements. */
adminSubscriptionsRouter.get(
  "/users/:id",
  asyncHandler(async (req, res) => {
    const { id } = idParams.parse(req.params);
    const user = await prisma.user.findUnique({
      where: { id },
      select: { id: true, email: true, name: true, role: true },
    });
    if (!user) throw AppError.notFound("User not found");
    const entitlements = await getEntitlements(id);
    const subscriptions = await prisma.subscription.findMany({
      where: { userId: id },
      orderBy: { createdAt: "desc" },
      take: 20,
    });
    const { plan } = await resolvePlan(user);
    const detail: AdminSubscriptionDetailDto = {
      user: { ...user, plan },
      subscription:
        entitlements.subscription.status === null
          ? null
          : {
              id: "",
              ...entitlements.subscription,
              paymentRef: null,
            },
      usage: entitlements.usage,
      subscriptions: subscriptions.map((s) => ({
        id: s.id,
        plan: s.plan,
        status: s.status,
        startsAt: s.startsAt.toISOString(),
        endsAt: s.endsAt?.toISOString() ?? null,
        source: s.source,
        paymentRef: s.paymentRef,
      })),
    };
    ok(res, detail);
  }),
);

/** Attribution d'un plan (MANUAL). Annule les abonnements ACTIVE existants. */
adminSubscriptionsRouter.post(
  "/",
  validateBody(grantBody),
  asyncHandler(async (req, res) => {
    const { email, plan, durationDays } = req.body as z.infer<typeof grantBody>;
    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (!user) throw AppError.notFound("User not found");
    if (!planIds.includes(plan)) throw AppError.badRequest("invalid_plan");

    const startsAt = new Date();
    const endsAt = durationDays ? new Date(startsAt.getTime() + durationDays * 86_400_000) : null;
    const subscription = await prisma.$transaction(async (tx) => {
      await tx.subscription.updateMany({
        where: { userId: user.id, status: "ACTIVE" },
        data: { status: "CANCELED" },
      });
      return tx.subscription.create({
        data: {
          userId: user.id,
          plan: plan as never,
          status: "ACTIVE",
          startsAt,
          endsAt,
          source: "MANUAL",
          createdBy: userId(req),
        },
      });
    });
    logger.info(
      {
        action: "subscription_grant",
        adminId: userId(req),
        targetUserId: user.id,
        plan,
        durationDays,
      },
      "admin_subscription_grant",
    );
    ok(res, {
      id: subscription.id,
      plan: subscription.plan,
      status: subscription.status,
      startsAt: subscription.startsAt.toISOString(),
      endsAt: subscription.endsAt?.toISOString() ?? null,
    });
  }),
);

/** Annulation d'un abonnement. */
adminSubscriptionsRouter.post(
  "/:id/cancel",
  asyncHandler(async (req, res) => {
    const { id } = idParams.parse(req.params);
    const sub = await prisma.subscription.findUnique({ where: { id } });
    if (!sub) throw AppError.notFound("Subscription not found");
    if (sub.status === "CANCELED") throw AppError.conflict("subscription_already_canceled");
    const updated = await prisma.subscription.update({
      where: { id },
      data: { status: "CANCELED" },
    });
    logger.info(
      {
        action: "subscription_cancel",
        adminId: userId(req),
        subscriptionId: id,
        targetUserId: sub.userId,
      },
      "admin_subscription_cancel",
    );
    ok(res, { id: updated.id, status: updated.status });
  }),
);
