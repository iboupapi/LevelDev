import {
  DEFAULT_PLAN_BY_ROLE,
  PLANS,
  isPlanId,
  type EntitlementsDto,
  type EntitlementsUsageDto,
  type PlanId as PlanIdType,
  type SubscriptionInfoDto,
  type UsageGaugeDto,
} from "@leveldev/shared";
import type { Subscription } from "@prisma/client";
import { prisma } from "../../common/prisma.js";
import { AppError } from "../../common/AppError.js";
import { getEnv } from "../../config/env.js";

// ---------- Fenêtres de comptage ----------

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

function startOfNextMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth() + 1, 1);
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function gauge(used: number, limit: number | null, resetAt: Date | null): UsageGaugeDto {
  return { used, limit, resetAt: resetAt?.toISOString() ?? null };
}

// ---------- Plan effectif ----------

/** Abonnement ACTIVE en cours (startsAt passé, endsAt null ou futur). Le plus récent gagne. */
export async function getActiveSubscription(userId: string): Promise<Subscription | null> {
  const now = new Date();
  return prisma.subscription.findFirst({
    where: {
      userId,
      status: "ACTIVE",
      startsAt: { lte: now },
      OR: [{ endsAt: null }, { endsAt: { gt: now } }],
    },
    orderBy: { createdAt: "desc" },
  });
}

/** Plan + abonnement actif pour un user déjà chargé (id + role suffisent). */
export async function resolvePlan(user: { id: string; role: string }): Promise<{
  plan: PlanIdType;
  subscription: Subscription | null;
}> {
  const subscription = await getActiveSubscription(user.id);
  if (subscription && isPlanId(subscription.plan)) {
    return { plan: subscription.plan, subscription };
  }
  return {
    plan: DEFAULT_PLAN_BY_ROLE[user.role as keyof typeof DEFAULT_PLAN_BY_ROLE],
    subscription: null,
  };
}

// ---------- Usage ----------

interface UsageCounts {
  testsToday: number;
  testsThisMonth: number;
  retestsThisWeek: number;
  /** createdAt du plus ancien retest dans la fenêtre (pour resetAt). */
  oldestRetestAt: Date | null;
  publishedTests: number;
  candidatesThisMonth: number;
  candidatesAllTime: number;
}

/**
 * Comptage de l'usage. Les tests FAILED ne consomment pas de quota et les
 * épreuves de rang (trialRank) sont hors quota. Les retests sont des tests
 * PRACTICE avec sourceAttemptId : ils comptent dans les quotas tests ET dans
 * le quota hebdomadaire dédié.
 */
async function countUsage(userId: string, now = new Date()): Promise<UsageCounts> {
  const dayStart = startOfDay(now);
  const monthStart = startOfMonth(now);
  const weekStart = new Date(now.getTime() - WEEK_MS);
  const testBase = { ownerId: userId, trialRank: null, status: { not: "FAILED" as const } };

  const [
    testsToday,
    testsThisMonth,
    retestsThisWeek,
    oldestRetest,
    publishedTests,
    candidatesThisMonth,
    candidatesAllTime,
  ] = await Promise.all([
    prisma.test.count({ where: { ...testBase, createdAt: { gte: dayStart } } }),
    prisma.test.count({ where: { ...testBase, createdAt: { gte: monthStart } } }),
    prisma.test.count({
      where: { ...testBase, sourceAttemptId: { not: null }, createdAt: { gte: weekStart } },
    }),
    prisma.test.findFirst({
      where: { ...testBase, sourceAttemptId: { not: null }, createdAt: { gte: weekStart } },
      orderBy: { createdAt: "asc" },
      select: { createdAt: true },
    }),
    prisma.test.count({
      where: { ownerId: userId, kind: "COMPANY", isPublished: true, archivedAt: null },
    }),
    prisma.attempt.count({
      where: {
        createdAt: { gte: monthStart },
        test: { ownerId: userId, kind: "COMPANY" },
      },
    }),
    prisma.attempt.count({
      where: { test: { ownerId: userId, kind: "COMPANY" } },
    }),
  ]);

  return {
    testsToday,
    testsThisMonth,
    retestsThisWeek,
    oldestRetestAt: oldestRetest?.createdAt ?? null,
    publishedTests,
    candidatesThisMonth,
    candidatesAllTime,
  };
}

function toUsage(
  counts: UsageCounts,
  limits: (typeof PLANS)[PlanIdType],
  now = new Date(),
): EntitlementsUsageDto {
  const nextDay = startOfDay(now);
  nextDay.setDate(nextDay.getDate() + 1);
  const candidatesUsed = limits.candidatesAllTime
    ? counts.candidatesAllTime
    : counts.candidatesThisMonth;
  const candidatesReset = limits.candidatesAllTime ? null : startOfNextMonth(now);
  return {
    testsToday: gauge(counts.testsToday, limits.testsPerDay, nextDay),
    testsThisMonth: gauge(counts.testsThisMonth, limits.testsPerMonth, startOfNextMonth(now)),
    retestsThisWeek: gauge(
      counts.retestsThisWeek,
      limits.retestsPerWeek,
      counts.oldestRetestAt ? new Date(counts.oldestRetestAt.getTime() + WEEK_MS) : null,
    ),
    // Feature « exercices de code » pas encore implémentée : jauge à 0.
    codeExercisesToday: gauge(0, limits.codeExercisesPerDay, nextDay),
    publishedTests: gauge(counts.publishedTests, limits.publishedTestsMax, null),
    candidates: gauge(candidatesUsed, limits.candidatesPerMonth, candidatesReset),
  };
}

function toSubscriptionInfo(sub: Subscription | null): SubscriptionInfoDto {
  if (!sub) return { plan: "", status: null, startsAt: null, endsAt: null, source: null };
  return {
    plan: sub.plan,
    status: sub.status,
    startsAt: sub.startsAt.toISOString(),
    endsAt: sub.endsAt?.toISOString() ?? null,
    source: sub.source,
  };
}

// ---------- API publique ----------

export async function getEntitlements(userId: string): Promise<EntitlementsDto> {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const { plan, subscription } = await resolvePlan(user);
  const limits = PLANS[plan];
  const counts = await countUsage(userId);
  return {
    plan,
    subscription: toSubscriptionInfo(subscription),
    limits: {
      testsPerDay: limits.testsPerDay,
      testsPerMonth: limits.testsPerMonth,
      maxQuestionsPerTest: limits.maxQuestionsPerTest,
      allowedLevels: limits.allowedLevels ? [...limits.allowedLevels] : null,
      codeExercisesPerDay: limits.codeExercisesPerDay,
      retestsPerWeek: limits.retestsPerWeek,
      publishedTestsMax: limits.publishedTestsMax,
      candidatesPerMonth: limits.candidatesPerMonth,
    },
    usage: toUsage(counts, limits),
    upgradeContactUrl: getEnv().UPGRADE_CONTACT_URL,
  };
}

interface QuotaDetails {
  plan: string;
  limit: number;
  used: number;
  resetAt: string | null;
}

function throwQuota(code: string, plan: PlanIdType, g: UsageGaugeDto): never {
  const details: QuotaDetails = { plan, limit: g.limit ?? 0, used: g.used, resetAt: g.resetAt };
  throw AppError.quotaExceeded(code, details);
}

/** Charge le user minimal nécessaire aux vérifications de quota. */
async function loadUser(userId: string) {
  return prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { id: true, role: true } });
}

/**
 * Vérifie qu'un utilisateur peut créer un test (quota + limites du plan).
 * Les épreuves de rang (isTrial) sont hors quota. Un test FAILED ne consomme
 * pas de quota (filtré au comptage).
 */
export async function assertCanCreateTest(
  userId: string,
  opts: { level: string; questionCount: number; isRetest?: boolean; isTrial?: boolean },
): Promise<void> {
  if (opts.isTrial) return;
  const user = await loadUser(userId);
  const { plan } = await resolvePlan(user);
  const limits = PLANS[plan];

  if (limits.allowedLevels && !limits.allowedLevels.includes(opts.level as never)) {
    throw AppError.forbidden("plan_level_not_allowed", { plan, level: opts.level });
  }
  if (opts.questionCount > limits.maxQuestionsPerTest) {
    throw AppError.forbidden("plan_question_limit", {
      plan,
      limit: limits.maxQuestionsPerTest,
      used: opts.questionCount,
    });
  }

  const counts = await countUsage(userId);
  const usage = toUsage(counts, limits);

  if (limits.testsPerDay !== null && usage.testsToday.used >= limits.testsPerDay) {
    throwQuota("quota_tests_per_day", plan, usage.testsToday);
  }
  if (limits.testsPerMonth !== null && usage.testsThisMonth.used >= limits.testsPerMonth) {
    throwQuota("quota_tests_per_month", plan, usage.testsThisMonth);
  }
  if (
    opts.isRetest &&
    limits.retestsPerWeek !== null &&
    usage.retestsThisWeek.used >= limits.retestsPerWeek
  ) {
    throwQuota("quota_retests_per_week", plan, usage.retestsThisWeek);
  }
}

/** Limites de configuration uniquement (niveau, nb questions) — tests entreprise. */
export async function assertPlanTestConfig(
  userId: string,
  opts: { level: string; questionCount: number },
): Promise<void> {
  const user = await loadUser(userId);
  const { plan } = await resolvePlan(user);
  const limits = PLANS[plan];
  if (limits.allowedLevels && !limits.allowedLevels.includes(opts.level as never)) {
    throw AppError.forbidden("plan_level_not_allowed", { plan, level: opts.level });
  }
  if (opts.questionCount > limits.maxQuestionsPerTest) {
    throw AppError.forbidden("plan_question_limit", {
      plan,
      limit: limits.maxQuestionsPerTest,
      used: opts.questionCount,
    });
  }
}

/** Quota de tests publiés simultanément (recruteur). */
export async function assertCanPublishTest(userId: string): Promise<void> {
  const user = await loadUser(userId);
  const { plan } = await resolvePlan(user);
  const limits = PLANS[plan];
  if (limits.publishedTestsMax === null) return;
  const counts = await countUsage(userId);
  const usage = toUsage(counts, limits);
  if (usage.publishedTests.used >= limits.publishedTestsMax) {
    throwQuota("quota_published_tests", plan, usage.publishedTests);
  }
}

/**
 * Quota de candidats entrants sur les liens publics d'un recruteur.
 * Erreur volontairement neutre : le candidat ne doit pas connaître le quota.
 */
export async function assertCandidateQuota(ownerId: string): Promise<void> {
  const owner = await loadUser(ownerId);
  const { plan } = await resolvePlan(owner);
  const limits = PLANS[plan];
  if (limits.candidatesPerMonth === null) return;
  const counts = await countUsage(ownerId);
  const usage = toUsage(counts, limits);
  if (usage.candidates.used >= limits.candidatesPerMonth) {
    throw AppError.conflict("test_unavailable");
  }
}
