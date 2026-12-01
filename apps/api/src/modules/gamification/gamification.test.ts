import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "../../common/prisma.js";
import {
  awardAttemptXp,
  computeStreak,
  getGamification,
  levelForXp,
  mainTechnoSlug,
  recordRankTrialPass,
} from "./gamification.service.js";
import { RANK_THRESHOLDS, XP_RULES, type TestLevel } from "@leveldev/shared";

let counter = 0;
function uniq() {
  counter += 1;
  return `gamif${String(Date.now())}${String(counter)}`;
}

async function makeUser() {
  return prisma.user.create({
    data: {
      email: `${uniq()}@test.dev`,
      passwordHash: "x".repeat(60),
      name: "Gamif",
      role: "CANDIDATE",
    },
  });
}

async function makeAttempt(
  userId: string,
  opts: {
    level?: TestLevel;
    scorePercent?: number | null;
    createdAt?: Date;
    durationSec?: number;
    trialRank?: number;
    slug?: string;
  } = {},
) {
  const slug = opts.slug ?? "javascript";
  const test = await prisma.test.create({
    data: {
      kind: "PRACTICE",
      ownerId: userId,
      language: "fr",
      level: opts.level ?? "JUNIOR",
      technologies: [{ slug, label: slug, weight: 1 }],
      questionCount: 5,
      durationMinutes: 10,
      questionTypes: { mcqSingle: 60, mcqMulti: 15, open: 25 },
      status: "READY",
      ...(opts.trialRank !== undefined ? { trialRank: opts.trialRank } : {}),
    },
  });
  const startedAt = opts.createdAt ?? new Date();
  const submittedAt = new Date(startedAt.getTime() + (opts.durationSec ?? 600) * 1000);
  return prisma.attempt.create({
    data: {
      testId: test.id,
      userId,
      candidateName: "Gamif",
      candidateEmail: `${uniq()}@test.dev`,
      tokenHash: uniq(),
      orderSeed: 1,
      deadlineAt: new Date(startedAt.getTime() + 3_600_000),
      startedAt,
      submittedAt,
      status: "GRADED",
      scorePercent: opts.scorePercent ?? 80,
      ...(opts.createdAt ? { createdAt: opts.createdAt } : {}),
    },
  });
}

/** Injecte de l'XP historique (datée d'hier) sans passer par le calcul. */
async function grantXp(userId: string, xp: number) {
  const yesterday = new Date(Date.now() - 86_400_000);
  const attempt = await makeAttempt(userId, { scorePercent: null, createdAt: yesterday });
  await prisma.xpEvent.create({
    data: { userId, attemptId: attempt.id, xpEarned: xp, createdAt: yesterday },
  });
}

afterAll(async () => {
  await prisma.$disconnect();
});

describe("levelForXp / mainTechnoSlug", () => {
  it("calcule le rang par seuils", () => {
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(99)).toBe(1);
    expect(levelForXp(100)).toBe(2);
    expect(levelForXp(349)).toBe(2);
    expect(levelForXp(350)).toBe(3);
    expect(levelForXp(899)).toBe(3);
    expect(levelForXp(900)).toBe(4);
    expect(levelForXp(29999)).toBe(9);
    expect(levelForXp(30000)).toBe(10);
  });

  it("extrait la techno principale (plus fort poids)", () => {
    expect(
      mainTechnoSlug([
        { slug: "js", weight: 1 },
        { slug: "ts", weight: 3 },
      ]),
    ).toBe("ts");
    expect(mainTechnoSlug([])).toBeNull();
  });
});

describe("awardAttemptXp — formule", () => {
  it("calcule l'XP : 10 × min(q,20) × qualité × multiplicateur", async () => {
    const user = await makeUser();
    // 2 questions notées, score 80 % → qualité (0,8-0,3)/0,7 ≈ 0,714 ;
    // niveau JUNIOR → ×0,6. base = 10×2×0,714×0,6 ≈ 8,57 → 9.
    const attempt = await makeAttempt(user.id, { scorePercent: 80 });
    const res = await awardAttemptXp(attempt.id, [
      { ratio: 1, technoSlug: "javascript" },
      { ratio: 0.6, technoSlug: "javascript" },
    ]);
    expect(res.xpDetail?.baseXp).toBe(9);
    expect(res.xpEarned).toBe(9);
    expect(res.newBadges.length).toBeGreaterThan(0);
  });

  it("exemple : 5 questions à 60 %, JUNIOR → 13 XP", async () => {
    const user = await makeUser();
    // qualité (0,6-0,3)/0,7 ≈ 0,429 ; base = 10×5×0,429×0,6 ≈ 12,86 → 13.
    const attempt = await makeAttempt(user.id, { scorePercent: 60 });
    const res = await awardAttemptXp(
      attempt.id,
      Array.from({ length: 5 }, () => ({ ratio: 0.6, technoSlug: "javascript" })),
    );
    expect(res.xpDetail?.quality).toBeCloseTo(3 / 7, 5);
    expect(res.xpEarned).toBe(13);
  });

  it("aucun XP sous 30 % de score", async () => {
    const user = await makeUser();
    const attempt = await makeAttempt(user.id, { scorePercent: 20 });
    const res = await awardAttemptXp(attempt.id, [{ ratio: 1, technoSlug: "javascript" }]);
    expect(res.xpEarned).toBe(0);
    expect(res.xpDetail?.quality).toBe(0);
    expect(res.xpDetail?.reasons).toContain("below_min_score");
  });

  it("score pile à 30 % : qualité nulle, aucun XP", async () => {
    const user = await makeUser();
    const attempt = await makeAttempt(user.id, { scorePercent: 30 });
    const res = await awardAttemptXp(attempt.id, [{ ratio: 1, technoSlug: "javascript" }]);
    expect(res.xpEarned).toBe(0);
    expect(res.xpDetail?.reasons).toContain("below_min_score");
  });

  it("aucun XP si durée moyenne < 20 s/question", async () => {
    const user = await makeUser();
    const attempt = await makeAttempt(user.id, { scorePercent: 90, durationSec: 50 });
    // graded.length pilote min(q,20) mais la durée est par question notée :
    // on passe 3 questions → 50/3 ≈ 16,7 s < 20.
    const res = await awardAttemptXp(attempt.id, [
      { ratio: 1, technoSlug: "javascript" },
      { ratio: 1, technoSlug: "javascript" },
      { ratio: 1, technoSlug: "javascript" },
    ]);
    expect(res.xpEarned).toBe(0);
    expect(res.xpDetail?.reasons).toContain("too_fast");
  });
});

describe("awardAttemptXp — rendements décroissants", () => {
  it("100 % / 50 % / 25 % / 0 % pour même techno+niveau le même jour", async () => {
    const user = await makeUser();
    const graded = [{ ratio: 1, technoSlug: "javascript" }];
    const gains: number[] = [];
    for (let i = 0; i < 4; i++) {
      // createdAt décalé : le rendement ne compte que les tentatives
      // strictement antérieures du même jour.
      const a = await makeAttempt(user.id, {
        scorePercent: 100,
        createdAt: new Date(Date.now() + i * 1000),
      });
      const res = await awardAttemptXp(a.id, graded);
      gains.push(res.xpEarned);
    }
    // base = 10×1×1×0,6 = 6 → 6 / 3 / ~1(1.5→2? floor) / 0
    expect(gains[0]).toBe(6);
    expect(gains[1]).toBe(3);
    expect(gains[2]).toBeGreaterThanOrEqual(1);
    expect(gains[3]).toBe(0);
  });
});

describe("awardAttemptXp — plafonds", () => {
  it("plafonne à 100 XP par jour", async () => {
    const user = await makeUser();
    // 20 questions, score 100 %, niveau LEAD → base = 10×20×1×2 = 400.
    const attempt = await makeAttempt(user.id, {
      level: "LEAD",
      scorePercent: 100,
      durationSec: 600,
    });
    const graded = Array.from({ length: 20 }, () => ({
      ratio: 1,
      technoSlug: "javascript",
    }));
    const res = await awardAttemptXp(attempt.id, graded);
    expect(res.xpEarned).toBe(XP_RULES.DAILY_CAP);
    expect(res.xpDetail?.dailyCapHit).toBe(true);
  });

  it("bloque l'XP au seuil du rang tant que l'épreuve n'est pas réussie", async () => {
    const user = await makeUser();
    await grantXp(user.id, RANK_THRESHOLDS[4]); // rang 5 atteint → épreuve 5 requise
    const attempt = await makeAttempt(user.id, { scorePercent: 100 });
    const res = await awardAttemptXp(attempt.id, [{ ratio: 1, technoSlug: "javascript" }]);
    expect(res.xpEarned).toBe(0);
    expect(res.xpDetail?.trialCapHit).toBe(true);
    expect(res.xpDetail?.reasons).toContain("trial_cap");
  });

  it("débloque l'XP après réussite de l'épreuve de rang", async () => {
    const user = await makeUser();
    await grantXp(user.id, RANK_THRESHOLDS[4]);
    const trial = await makeAttempt(user.id, {
      level: "MID",
      scorePercent: 80,
      trialRank: 5,
    });
    await recordRankTrialPass(trial.id);
    const g = await getGamification(user.id);
    expect(g.passedTrials).toContain(5);
    expect(g.rankCeiling).toBe(6);

    const next = await makeAttempt(user.id, { scorePercent: 100 });
    const res = await awardAttemptXp(next.id, [{ ratio: 1, technoSlug: "javascript" }]);
    expect(res.xpEarned).toBeGreaterThan(0);
  });
});

describe("awardAttemptXp — rang minimum", () => {
  it("réduit à 25 % si le test est sous le niveau minimal du rang", async () => {
    const user = await makeUser();
    // Rang 4 (seuil 900) exige JUNIOR ; un test BEGINNER donne ×0,25.
    await grantXp(user.id, RANK_THRESHOLDS[3]);
    const low = await makeAttempt(user.id, { level: "BEGINNER", scorePercent: 100 });
    const resLow = await awardAttemptXp(low.id, [{ ratio: 1, technoSlug: "javascript" }]);
    const ok = await makeAttempt(user.id, { level: "JUNIOR", scorePercent: 100 });
    const resOk = await awardAttemptXp(ok.id, [{ ratio: 1, technoSlug: "javascript" }]);
    // low : 10×1×1×0,3×0,25 = 0,75 → 1 (minLevelFactor) ; ok : 10×1×1×0,6 = 6
    // mais même techno+niveau ? niveaux différents → pas de diminishing.
    expect(resLow.xpDetail?.minLevelFactor).toBe(XP_RULES.LOW_LEVEL_FACTOR);
    expect(resLow.xpEarned).toBeLessThan(resOk.xpEarned);
    expect(resLow.xpDetail?.reasons).toContain("below_min_level");
  });
});

describe("computeStreak", () => {
  it("compte les jours consécutifs", async () => {
    const user = await makeUser();
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    const threeDaysAgo = new Date(today);
    threeDaysAgo.setUTCDate(threeDaysAgo.getUTCDate() - 3);
    await makeAttempt(user.id, { createdAt: today });
    await makeAttempt(user.id, { createdAt: yesterday });
    await makeAttempt(user.id, { createdAt: threeDaysAgo });
    expect(await computeStreak(user.id)).toBe(2);
  });

  it("renvoie 0 sans tentative", async () => {
    const user = await makeUser();
    expect(await computeStreak(user.id)).toBe(0);
  });
});
