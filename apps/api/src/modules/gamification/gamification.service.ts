import { Prisma } from "@prisma/client";
import {
  LEVEL_XP_MULTIPLIERS,
  RANK_COUNT,
  RANK_THRESHOLDS,
  RANK_TRIALS,
  TRIAL_RANKS,
  XP_RULES,
  levelRank,
  minLevelForRank,
  qualityForScore,
  rankForXp,
} from "@leveldev/shared";
import type { RankTrialDto, XpDetailDto } from "@leveldev/shared";
import { prisma } from "../../common/prisma.js";
import { logger } from "../../common/logger.js";

/** Pénalités XP : tentative expirée (abandon) et perte de concentration. */
export const XP_PENALTY_EXPIRED_ATTEMPT = 15;
export const XP_PENALTY_FOCUS_LOSS = 3;

export const BADGES = {
  FIRST_TEST: "FIRST_TEST",
  STREAK_5: "STREAK_5",
  TESTS_10: "TESTS_10",
  TECH_90: "TECH_90",
  PERFECT_SCORE: "PERFECT_SCORE",
} as const;
export type Badge = (typeof BADGES)[keyof typeof BADGES];

export { levelForXp, rankForXp, RANK_THRESHOLDS };
function levelForXp(xp: number): number {
  return rankForXp(xp);
}

function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

function startOfToday(): Date {
  return startOfDay(new Date());
}

/** Technologie principale d'un test : plus fort poids (égalité → première). */
export function mainTechnoSlug(technologies: unknown): string | null {
  if (!Array.isArray(technologies)) return null;
  let best: { slug: string; weight: number } | null = null;
  for (const t of technologies as { slug?: string; weight?: number }[]) {
    if (!t.slug) continue;
    const w = t.weight ?? 1;
    if (!best || w > best.weight) best = { slug: t.slug, weight: w };
  }
  return best?.slug ?? null;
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

/** Rangs d'épreuve déjà réussis par l'utilisateur. */
export async function passedTrialRanks(userId: string): Promise<number[]> {
  const rows = await prisma.rankTrialPass.findMany({
    where: { userId },
    select: { rank: true },
  });
  return rows.map((r) => r.rank);
}

/**
 * Rang maximal débloqué : le premier rang d'épreuve non réussi plafonne
 * l'accès au rang précédent (5→4, 7→6, 9→8, 10→9).
 */
export function rankCeiling(passed: number[]): number {
  for (const g of TRIAL_RANKS) {
    if (!passed.includes(g)) return g - 1;
  }
  return RANK_COUNT;
}

/** Prochaine épreuve à passer (premier rang d'épreuve non réussi), ou null. */
export function nextPendingTrial(passed: number[]): number | null {
  for (const g of TRIAL_RANKS) {
    if (!passed.includes(g)) return g;
  }
  return null;
}

/**
 * Enregistre la réussite d'une épreuve de passage si la tentative
 * concerne un test d'épreuve et que le score requis est atteint.
 */
export async function recordRankTrialPass(attemptId: string): Promise<void> {
  const attempt = await prisma.attempt.findUnique({
    where: { id: attemptId },
    select: {
      id: true,
      userId: true,
      status: true,
      scorePercent: true,
      test: { select: { trialRank: true } },
    },
  });
  const rank = attempt?.test.trialRank;
  if (!attempt?.userId || attempt.status !== "GRADED" || rank === null || rank === undefined)
    return;
  const def = RANK_TRIALS[rank];
  if (!def || (attempt.scorePercent ?? 0) < def.passScore) return;
  try {
    await prisma.rankTrialPass.create({
      data: { userId: attempt.userId, rank, attemptId },
      select: { rank: true },
    });
    logger.info({ userId: attempt.userId, rank, attemptId }, "rank_trial_passed");
  } catch {
    // Doublon (unique userId+rank) → déjà enregistré.
  }
}

interface XpComputation {
  detail: XpDetailDto;
  perTechno: Map<string, number>;
}

/**
 * Calcule l'XP d'une tentative selon la règle complète :
 * qualité (score ≥ 30 %), multiplicateur de niveau, rendement
 * décroissant, niveau minimal de rang, plafond journalier et
 * blocage par épreuve de passage.
 */
async function computeAttemptXp(
  attemptId: string,
  graded: { ratio: number | null; technoSlug: string }[],
  /** Date de référence pour les règles « du jour » (rejeu historique). */
  asOf: Date = new Date(),
): Promise<XpComputation | null> {
  const attempt = await prisma.attempt.findUnique({
    where: { id: attemptId },
    select: {
      id: true,
      userId: true,
      status: true,
      xpEarned: true,
      focusLossCount: true,
      scorePercent: true,
      startedAt: true,
      submittedAt: true,
      createdAt: true,
      test: { select: { level: true, technologies: true } },
    },
  });
  if (!attempt?.userId || attempt.status !== "GRADED" || attempt.xpEarned !== null) {
    return null;
  }
  const userId = attempt.userId;
  const questionCount = graded.length;
  const reasons: string[] = [];
  // Bornes du « jour » de la tentative (jour de soumission/correction).
  const dayStart = startOfDay(asOf);
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
  const attemptTime = attempt.submittedAt ?? attempt.createdAt;
  // Tentatives antérieures du même jour : on borne à la création de
  // cette tentative pour reproduire le rendu décroissant réel.
  const sameDayBefore = attempt.createdAt > dayStart ? attempt.createdAt : dayEnd;

  // 1. Qualité : 0 sous 30 %, sinon (score - 0,3) / 0,7.
  const scoreRatio = (attempt.scorePercent ?? 0) / 100;
  const quality = qualityForScore(scoreRatio);
  if (quality === 0) reasons.push("below_min_score");

  // 2. Base : 10 × min(nb questions, 20) × qualité × multiplicateur.
  const levelMultiplier = LEVEL_XP_MULTIPLIERS[attempt.test.level] ?? 1;
  const baseXp = Math.round(
    XP_RULES.BASE_XP * Math.min(questionCount, XP_RULES.MAX_QUESTIONS) * quality * levelMultiplier,
  );

  // 3. Durée moyenne minimale par question.
  const durationSec =
    ((attempt.submittedAt ?? attempt.createdAt).getTime() - attempt.startedAt.getTime()) / 1000;
  const avgSecPerQuestion = questionCount > 0 ? durationSec / questionCount : 0;
  const tooFast = avgSecPerQuestion < XP_RULES.MIN_SECONDS_PER_QUESTION;
  if (tooFast) reasons.push("too_fast");

  // 4. Rendement décroissant : même techno principale + même niveau, même jour.
  const mainSlug = mainTechnoSlug(attempt.test.technologies);
  const todayAttempts = await prisma.attempt.findMany({
    where: {
      userId,
      status: "GRADED",
      id: { not: attemptId },
      createdAt: { gte: dayStart, lt: sameDayBefore },
    },
    select: { test: { select: { level: true, technologies: true } } },
    take: 50,
  });
  const sameDayCount = todayAttempts.filter(
    (a) => a.test.level === attempt.test.level && mainTechnoSlug(a.test.technologies) === mainSlug,
  ).length;
  const diminishingFactor = XP_RULES.DIMINISHING_FACTORS[Math.min(sameDayCount, 3)] ?? 0;
  if (diminishingFactor < 1) reasons.push("diminishing_returns");

  // 5. Niveau minimal de rang.
  const totalXpBefore = await prisma.xpEvent.aggregate({
    where: { userId },
    _sum: { xpEarned: true },
  });
  const xpBefore = totalXpBefore._sum.xpEarned ?? 0;
  const currentRank = rankForXp(xpBefore);
  const requiredLevel = minLevelForRank(currentRank);
  const minLevelFactor =
    levelRank(attempt.test.level) < levelRank(requiredLevel) ? XP_RULES.LOW_LEVEL_FACTOR : 1;
  if (minLevelFactor < 1) reasons.push("below_min_level");

  let xp = Math.round(baseXp * diminishingFactor * minLevelFactor);
  if (tooFast || quality === 0) xp = 0;
  const beforeCaps = xp;

  // 6. Plafond par épreuve de passage : l'XP s'arrête au seuil du rang bloqué.
  const passed = await passedTrialRanks(userId);
  const pendingGate = nextPendingTrial(passed);
  let trialCapHit = false;
  if (pendingGate !== null) {
    const gateThreshold = RANK_THRESHOLDS[pendingGate - 1] ?? 0;
    const allowed = Math.max(0, gateThreshold - xpBefore);
    if (xp > allowed) {
      xp = allowed;
      trialCapHit = true;
      reasons.push("trial_cap");
    }
  }

  // 7. Plafond journalier de 100 XP.
  const xpToday = await prisma.xpEvent.aggregate({
    where: { userId, createdAt: { gte: dayStart, lt: attemptTime } },
    _sum: { xpEarned: true },
  });
  const remainingToday = Math.max(0, XP_RULES.DAILY_CAP - (xpToday._sum.xpEarned ?? 0));
  let dailyCapHit = false;
  if (xp > remainingToday) {
    xp = remainingToday;
    dailyCapHit = true;
    reasons.push("daily_cap");
  }

  // 8. Pénalité de perte de concentration.
  const focusPenalty = Math.min(xp, attempt.focusLossCount * XP_PENALTY_FOCUS_LOSS);
  xp = Math.max(0, xp - focusPenalty);
  if (focusPenalty > 0) reasons.push("focus_penalty");

  // Répartition par techno : pondérée par la somme des ratios (fallback : parts égales).
  const weights = new Map<string, number>();
  const counts = new Map<string, number>();
  for (const g of graded) {
    counts.set(g.technoSlug, (counts.get(g.technoSlug) ?? 0) + 1);
    weights.set(g.technoSlug, (weights.get(g.technoSlug) ?? 0) + Math.max(0, g.ratio ?? 0));
  }
  const totalWeight = [...weights.values()].reduce((s, v) => s + v, 0);
  const totalCount = graded.length;
  const weightOf = (slug: string): number =>
    totalWeight > 0 ? (weights.get(slug) ?? 0) / totalWeight : 1 / Math.max(1, totalCount);

  const perTechno = new Map<string, number>();
  let allocated = 0;
  let maxSlug = "";
  let maxXp = -1;
  for (const slug of counts.keys()) {
    const exact = xp * weightOf(slug);
    const rounded = Math.floor(exact);
    perTechno.set(slug, rounded);
    allocated += rounded;
    if (rounded > maxXp) {
      maxXp = rounded;
      maxSlug = slug;
    }
  }
  // Distribue le reste au prorata en favorisant les parts les plus grandes.
  let leftover = xp - allocated;
  const byRemainder = [...counts.keys()]
    .map((slug) => ({ slug, rem: xp * weightOf(slug) - Math.floor(xp * weightOf(slug)) }))
    .sort((a, b) => b.rem - a.rem);
  for (const { slug } of byRemainder) {
    if (leftover <= 0) break;
    perTechno.set(slug, (perTechno.get(slug) ?? 0) + 1);
    leftover -= 1;
  }
  if (maxSlug && leftover !== 0) {
    perTechno.set(maxSlug, Math.max(0, (perTechno.get(maxSlug) ?? 0) + leftover));
  }

  const detail: XpDetailDto = {
    baseXp,
    quality,
    levelMultiplier,
    diminishingFactor,
    minLevelFactor,
    beforeCaps,
    xpEarned: xp,
    dailyCapHit,
    trialCapHit,
    focusPenalty,
    reasons,
  };
  return { detail, perTechno };
}

/**
 * Attribution d'XP après correction : idempotent via xp_events.attemptId
 * (unique) et attempt.xpEarned. Met à jour attempt.xpEarned/xpDetail,
 * techno_xp et évalue les badges.
 */
export async function awardAttemptXp(
  attemptId: string,
  graded: { ratio: number | null; technoSlug: string }[],
  /** Date de référence pour les règles « du jour » et l'horodatage de
   * l'événement XP (rejeu historique via scripts/recalc-xp). */
  opts: { asOf?: Date } = {},
): Promise<{ xpEarned: number; newBadges: Badge[]; xpDetail: XpDetailDto | null }> {
  const asOf = opts.asOf ?? new Date();
  const computation = await computeAttemptXp(attemptId, graded, asOf).catch((err: unknown) => {
    logger.error({ err, attemptId }, "xp_compute_failed");
    return null;
  });
  if (!computation) {
    return { xpEarned: 0, newBadges: [], xpDetail: null };
  }
  const { detail, perTechno } = computation;
  const attempt = await prisma.attempt.findUniqueOrThrow({
    where: { id: attemptId },
    select: { userId: true },
  });
  const userId = attempt.userId;
  if (!userId) return { xpEarned: 0, newBadges: [], xpDetail: detail };

  try {
    await prisma.$transaction(async (tx) => {
      await tx.xpEvent.create({
        data: { userId, attemptId, xpEarned: detail.xpEarned, createdAt: asOf },
      });
      for (const [slug, xp] of perTechno) {
        if (xp === 0) continue;
        await tx.technoXp.upsert({
          where: { userId_technoSlug: { userId, technoSlug: slug } },
          create: { userId, technoSlug: slug, xp },
          update: { xp: { increment: xp } },
        });
      }
      await tx.attempt.update({
        where: { id: attemptId },
        data: {
          xpEarned: detail.xpEarned,
          xpDetail: detail as unknown as Prisma.InputJsonValue,
        },
      });
    });
  } catch (err) {
    logger.error({ err, attemptId }, "xp_award_failed");
    return { xpEarned: 0, newBadges: [], xpDetail: detail };
  }

  const newBadges = await evaluateBadges(userId, attemptId).catch((err: unknown) => {
    logger.error({ err, attemptId }, "badge_evaluation_failed");
    return [] as Badge[];
  });
  return { xpEarned: detail.xpEarned, newBadges, xpDetail: detail };
}

export interface GamificationDto {
  totalXp: number;
  level: number;
  nextLevelXp: number | null;
  streak: number;
  gradedAttempts: number;
  perTechno: { technoSlug: string; xp: number; level: number }[];
  badges: { badge: string; unlockedAt: string }[];
  dailyXp: number;
  dailyXpCap: number;
  xpToNextRank: number | null;
  estimatedTestsToNextRank: number | null;
  rankCeiling: number;
  pendingTrial: RankTrialDto | null;
  passedTrials: number[];
}

export async function getGamification(userId: string): Promise<GamificationDto> {
  const [xpEvents, technoXp, badges, gradedAttempts, streak, trialPasses, xpTodayAgg, recentXp] =
    await Promise.all([
      prisma.xpEvent.findMany({ where: { userId }, select: { xpEarned: true } }),
      prisma.technoXp.findMany({ where: { userId }, orderBy: { xp: "desc" } }),
      prisma.userBadge.findMany({ where: { userId }, orderBy: { unlockedAt: "asc" } }),
      prisma.attempt.count({ where: { userId, status: "GRADED" } }),
      computeStreak(userId),
      prisma.rankTrialPass.findMany({ where: { userId }, select: { rank: true } }),
      prisma.xpEvent.aggregate({
        where: { userId, createdAt: { gte: startOfToday() } },
        _sum: { xpEarned: true },
      }),
      prisma.xpEvent.findMany({
        where: { userId, xpEarned: { gt: 0 } },
        orderBy: { createdAt: "desc" },
        take: 10,
        select: { xpEarned: true },
      }),
    ]);

  const totalXp = xpEvents.reduce((s, e) => s + e.xpEarned, 0);
  const xpRank = rankForXp(totalXp);
  const passed = trialPasses.map((t) => t.rank);
  const ceiling = rankCeiling(passed);
  const level = Math.min(xpRank, ceiling);
  const nextThreshold = level < RANK_COUNT ? (RANK_THRESHOLDS[level] ?? null) : null;
  const xpToNextRank = nextThreshold !== null ? Math.max(0, nextThreshold - totalXp) : null;

  const pendingGate = nextPendingTrial(passed);
  let pendingTrial: RankTrialDto | null = null;
  if (pendingGate !== null) {
    const def = RANK_TRIALS[pendingGate];
    if (def) {
      const lastTrialAttempt = await prisma.attempt.findFirst({
        where: {
          userId,
          test: { trialRank: pendingGate },
        },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      });
      const cooldownUntil = lastTrialAttempt
        ? new Date(lastTrialAttempt.createdAt.getTime() + def.cooldownDays * 24 * 60 * 60 * 1000)
        : null;
      pendingTrial = {
        rank: def.rank,
        level: def.level,
        passScore: def.passScore,
        questionCount: def.questionCount,
        cooldownUntil:
          cooldownUntil && cooldownUntil > new Date() ? cooldownUntil.toISOString() : null,
      };
    }
  }

  const avgRecentXp =
    recentXp.length > 0 ? recentXp.reduce((s, e) => s + e.xpEarned, 0) / recentXp.length : 0;
  const estimatedTestsToNextRank =
    xpToNextRank !== null && avgRecentXp > 0
      ? Math.max(1, Math.ceil(xpToNextRank / avgRecentXp))
      : null;

  return {
    totalXp,
    level,
    nextLevelXp: nextThreshold,
    streak,
    gradedAttempts,
    perTechno: technoXp.map((t) => ({
      technoSlug: t.technoSlug,
      xp: t.xp,
      level: levelForXp(t.xp),
    })),
    badges: badges.map((b) => ({ badge: b.badge, unlockedAt: b.unlockedAt.toISOString() })),
    dailyXp: xpTodayAgg._sum.xpEarned ?? 0,
    dailyXpCap: XP_RULES.DAILY_CAP,
    xpToNextRank,
    estimatedTestsToNextRank,
    rankCeiling: ceiling,
    pendingTrial,
    passedTrials: passed,
  };
}
