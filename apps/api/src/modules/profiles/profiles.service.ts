import { prisma } from "../../common/prisma.js";
import { AppError } from "../../common/AppError.js";
import type { PublicProfileDto } from "@leveldev/shared";
import { getGamification } from "../gamification/gamification.service.js";

/** Profil public : identité + gamification + 10 derniers tests notés. */
export async function getPublicProfile(userId: string): Promise<PublicProfileDto> {
  const [user, gamification, attempts] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, role: true, locale: true, createdAt: true },
    }),
    getGamification(userId),
    prisma.attempt.findMany({
      where: { userId, status: "GRADED" },
      orderBy: { createdAt: "desc" },
      take: 10,
      include: { test: { select: { title: true } } },
    }),
  ]);
  if (!user) throw AppError.notFound("Profile not found");

  return {
    id: user.id,
    name: user.name,
    role: user.role,
    locale: user.locale,
    createdAt: user.createdAt.toISOString(),
    gamification,
    attempts: attempts.map((a) => ({
      id: a.id,
      testTitle: a.test.title ?? "Test LevelDev",
      createdAt: a.createdAt.toISOString(),
      scorePercent: a.scorePercent,
      scoreBreakdown: Array.isArray(a.scoreBreakdown)
        ? (a.scoreBreakdown as { technoSlug: string; score: number }[])
        : null,
    })),
  };
}
