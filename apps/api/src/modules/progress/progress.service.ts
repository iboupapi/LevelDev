import { prisma } from "../../common/prisma.js";
import type { ProgressDto } from "@leveldev/shared";
import { getGamification } from "../gamification/gamification.service.js";

/** Progression : historique des scores par techno + gamification. */
export async function getProgress(userId: string): Promise<ProgressDto> {
  const [attempts, gamification] = await Promise.all([
    prisma.attempt.findMany({
      where: { userId, status: "GRADED" },
      orderBy: { createdAt: "asc" },
      take: 100,
      include: { test: { select: { title: true, level: true } } },
    }),
    getGamification(userId),
  ]);

  return {
    attempts: attempts.map((a) => ({
      id: a.id,
      testTitle: a.test.title ?? "Test LevelDev",
      level: a.test.level,
      createdAt: a.createdAt.toISOString(),
      scorePercent: a.scorePercent,
      scoreBreakdown: Array.isArray(a.scoreBreakdown)
        ? (a.scoreBreakdown as { technoSlug: string; score: number }[])
        : null,
      weakTopics: Array.isArray(a.weakTopics)
        ? (a.weakTopics as { technoSlug: string; topic: string; score: number }[])
        : null,
    })),
    gamification,
  };
}
