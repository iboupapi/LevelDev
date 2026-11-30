import { Prisma } from "@prisma/client";
import { prisma } from "../../common/prisma.js";
import { logger } from "../../common/logger.js";

/** XP par question = ratio × XP_PER_QUESTION × multiplicateur de niveau. */
export const XP_PER_QUESTION = 12;

/** Multiplicateur d'XP selon le niveau du test (plus le test est dur, plus on gagne d'XP). */
export const LEVEL_XP_MULTIPLIER: Record<string, number> = {
  BEGINNER: 1,
  JUNIOR: 1.25,
  MID: 1.5,
  SENIOR: 2,
  LEAD: 2.5,
};

/** Seuils de niveau global et par techno (XP cumulés). */
export const LEVEL_THRESHOLDS = [0, 100, 300, 600, 1000, 1500, 2100, 2800, 3600, 4500] as const;

export const BADGES = {
  FIRST_TEST: "FIRST_TEST",
  STREAK_5: "STREAK_5",
  TESTS_10: "TESTS_10",
  TECH_90: "TECH_90",
  PERFECT_SCORE: "PERFECT_SCORE",
} as const;
export type Badge = (typeof BADGES)[keyof typeof BADGES];

export function levelForXp(xp: number): number {
  let level = 1;
  for (const [i, threshold] of LEVEL_THRESHOLDS.entries()) {
    if (xp >= threshold) level = i + 1;
  }
  return level;
}

/** Calcule l'XP d'une tentative depuis les ratios par question. */
export function computeAttemptXp(
  graded: { ratio: number | null; technoSlug: string }[],
  multiplier = 1,
): {
  total: number;
  perTechno: Map<string, number>;
} {
  const perTechno = new Map<string, number>();
  let total = 0;
  for (const g of graded) {
    const xp = Math.round((g.ratio ?? 0) * XP_PER_QUESTION * multiplier);
    total += xp;
    perTechno.set(g.technoSlug, (perTechno.get(g.technoSlug) ?? 0) + xp);
  }
  return { total, perTechno };
}

function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Jours consécutifs avec au moins une tentative GRADED (aujourd'hui inclus). */
export async function computeStreak(userId: string): Promise<number> {
  const attempts = await prisma.attempt.findMany({
    where: { userId, status: "GRADED" },
    select: { createdAt: true },
    orderBy: { createdAt: "desc" },
    take: 365,
  });
  const days = new Set(attempts.map((a) => dayKey(a.createdAt)));
  if (days.size === 0) return 0;

  const cursor = new Date();
  // Si aujourd'hui n'a pas encore d'activité, la série peut commencer hier.
  if (!days.has(dayKey(cursor))) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
    if (!days.has(dayKey(cursor))) return 0;
  }
  let streak = 0;
  for (;;) {
    const key = dayKey(cursor);
    if (!days.has(key)) break;
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
}

async function hasTechnoAtLeast(userId: string, minScore: number): Promise<boolean> {
  const attempts = await prisma.attempt.findMany({
    where: { userId, status: "GRADED", scoreBreakdown: { not: Prisma.JsonNull } },
    select: { scoreBreakdown: true },
    take: 100,
  });
  return attempts.some(
    (a) =>
      Array.isArray(a.scoreBreakdown) &&
      (a.scoreBreakdown as { score: number }[]).some((b) => b.score >= minScore),
  );
}

async function evaluateBadges(userId: string, sourceAttemptId: string): Promise<Badge[]> {
  const [gradedCount, perfect, tech90, streak] = await Promise.all([
    prisma.attempt.count({ where: { userId, status: "GRADED" } }),
    prisma.attempt.findFirst({ where: { userId, status: "GRADED", scorePercent: 100 } }),
    hasTechnoAtLeast(userId, 90),
    computeStreak(userId),
  ]);

  const candidates: Badge[] = [];
  if (gradedCount >= 1) candidates.push(BADGES.FIRST_TEST);
  if (gradedCount >= 10) candidates.push(BADGES.TESTS_10);
  if (streak >= 5) candidates.push(BADGES.STREAK_5);
  if (perfect) candidates.push(BADGES.PERFECT_SCORE);
  if (tech90) candidates.push(BADGES.TECH_90);

  const awarded: Badge[] = [];
  for (const badge of candidates) {
    try {
      await prisma.userBadge.create({
        data: { userId, badge, sourceAttemptId },
        select: { badge: true },
      });
      awarded.push(badge);
    } catch {
      // Doublon (unique userId+badge) → déjà débloqué.
    }
  }
  return awarded;
}

/**
 * Attribution d'XP après correction : idempotent via xp_events.attemptId
 * (unique). Met à jour attempt.xpEarned, techno_xp et évalue les badges.
 */
export async function awardAttemptXp(
  attemptId: string,
  graded: { ratio: number | null; technoSlug: string }[],
): Promise<{ xpEarned: number; newBadges: Badge[] }> {
  const attempt = await prisma.attempt.findUnique({
    where: { id: attemptId },
    select: {
      id: true,
      userId: true,
      status: true,
      xpEarned: true,
      test: { select: { level: true } },
    },
  });
  if (!attempt?.userId || attempt.status !== "GRADED" || attempt.xpEarned !== null) {
    // Déjà crédité ou non éligible : rien de nouveau à attribuer.
    return { xpEarned: 0, newBadges: [] };
  }

  const userId = attempt.userId;
  const multiplier = LEVEL_XP_MULTIPLIER[attempt.test.level] ?? 1;
  const { total, perTechno } = computeAttemptXp(graded, multiplier);
  try {
    await prisma.$transaction(async (tx) => {
      await tx.xpEvent.create({
        data: { userId, attemptId, xpEarned: total },
      });
      for (const [slug, xp] of perTechno) {
        await tx.technoXp.upsert({
          where: { userId_technoSlug: { userId, technoSlug: slug } },
          create: { userId, technoSlug: slug, xp },
          update: { xp: { increment: xp } },
        });
      }
      await tx.attempt.update({ where: { id: attemptId }, data: { xpEarned: total } });
    });
  } catch (err) {
    logger.error({ err, attemptId }, "xp_award_failed");
    return { xpEarned: 0, newBadges: [] };
  }

  const newBadges = await evaluateBadges(userId, attemptId).catch((err: unknown) => {
    logger.error({ err, attemptId }, "badge_evaluation_failed");
    return [] as Badge[];
  });
  return { xpEarned: total, newBadges };
}

export interface GamificationDto {
  totalXp: number;
  level: number;
  nextLevelXp: number | null;
  streak: number;
  gradedAttempts: number;
  perTechno: { technoSlug: string; xp: number; level: number }[];
  badges: { badge: string; unlockedAt: string }[];
}

export async function getGamification(userId: string): Promise<GamificationDto> {
  const [xpEvents, technoXp, badges, gradedAttempts, streak] = await Promise.all([
    prisma.xpEvent.findMany({ where: { userId }, select: { xpEarned: true } }),
    prisma.technoXp.findMany({ where: { userId }, orderBy: { xp: "desc" } }),
    prisma.userBadge.findMany({ where: { userId }, orderBy: { unlockedAt: "asc" } }),
    prisma.attempt.count({ where: { userId, status: "GRADED" } }),
    computeStreak(userId),
  ]);

  const totalXp = xpEvents.reduce((s, e) => s + e.xpEarned, 0);
  const level = levelForXp(totalXp);
  const nextThreshold = LEVEL_THRESHOLDS[level]; // seuil du niveau suivant
  return {
    totalXp,
    level,
    nextLevelXp: nextThreshold ?? null,
    streak,
    gradedAttempts,
    perTechno: technoXp.map((t) => ({
      technoSlug: t.technoSlug,
      xp: t.xp,
      level: levelForXp(t.xp),
    })),
    badges: badges.map((b) => ({ badge: b.badge, unlockedAt: b.unlockedAt.toISOString() })),
  };
}
