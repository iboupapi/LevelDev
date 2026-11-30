import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "../../common/prisma.js";
import {
  awardAttemptXp,
  computeAttemptXp,
  computeStreak,
  levelForXp,
  XP_PER_QUESTION,
  LEVEL_XP_MULTIPLIER,
  BADGES,
} from "./gamification.service.js";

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
  opts: { createdAt?: Date; scorePercent?: number | null; breakdown?: unknown } = {},
) {
  const test = await prisma.test.create({
    data: {
      kind: "PRACTICE",
      ownerId: userId,
      language: "fr",
      level: "JUNIOR",
      technologies: [{ slug: "javascript", label: "JavaScript", weight: 1 }],
      questionCount: 5,
      durationMinutes: 10,
      questionTypes: { mcqSingle: 60, mcqMulti: 15, open: 25 },
      status: "READY",
    },
  });
  return prisma.attempt.create({
    data: {
      testId: test.id,
      userId,
      candidateName: "Gamif",
      candidateEmail: `${uniq()}@test.dev`,
      tokenHash: uniq(),
      orderSeed: 1,
      deadlineAt: new Date(Date.now() + 600_000),
      status: "GRADED",
      scorePercent: opts.scorePercent ?? 80,
      ...(opts.breakdown !== undefined ? { scoreBreakdown: opts.breakdown as never } : {}),
      ...(opts.createdAt ? { createdAt: opts.createdAt } : {}),
    },
  });
}

afterAll(async () => {
  await prisma.$disconnect();
});

describe("computeAttemptXp / levelForXp", () => {
  it("calcule l'XP depuis les ratios (max 12/question)", () => {
    const { total, perTechno } = computeAttemptXp([
      { ratio: 1, technoSlug: "js" },
      { ratio: 0.5, technoSlug: "js" },
      { ratio: null, technoSlug: "git" },
    ]);
    expect(total).toBe(XP_PER_QUESTION + Math.round(0.5 * XP_PER_QUESTION));
    expect(perTechno.get("js")).toBe(total);
    expect(perTechno.get("git")).toBe(0);
  });

  it("calcule le niveau par seuils", () => {
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(100)).toBe(2);
    expect(levelForXp(4500)).toBe(10);
  });
});

describe("awardAttemptXp", () => {
  it("attribue l'XP, met à jour techno_xp et débloque FIRST_TEST", async () => {
    const user = await makeUser();
    const attempt = await makeAttempt(user.id);
    const graded = [
      { ratio: 1, technoSlug: "javascript" },
      { ratio: 0.5, technoSlug: "javascript" },
    ];
    const res = await awardAttemptXp(attempt.id, graded);
    // Le test fixture est de niveau JUNIOR → multiplicateur LEVEL_XP_MULTIPLIER.JUNIOR.
    const expected = computeAttemptXp(graded, LEVEL_XP_MULTIPLIER.JUNIOR ?? 1).total;
    expect(res.xpEarned).toBe(expected);
    expect(res.newBadges).toContain(BADGES.FIRST_TEST);

    const updated = await prisma.attempt.findUniqueOrThrow({ where: { id: attempt.id } });
    expect(updated.xpEarned).toBe(expected);
    const techno = await prisma.technoXp.findUnique({
      where: { userId_technoSlug: { userId: user.id, technoSlug: "javascript" } },
    });
    expect(techno?.xp).toBe(expected);
  });

  it("est idempotent : un second appel ne recrédite pas", async () => {
    const user = await makeUser();
    const attempt = await makeAttempt(user.id);
    const graded = [{ ratio: 1, technoSlug: "javascript" }];
    await awardAttemptXp(attempt.id, graded);
    const second = await awardAttemptXp(attempt.id, graded);
    expect(second.xpEarned).toBe(0);
    const events = await prisma.xpEvent.count({ where: { attemptId: attempt.id } });
    expect(events).toBe(1);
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
