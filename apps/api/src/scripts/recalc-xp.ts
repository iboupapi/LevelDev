import { Prisma } from "@prisma/client";
import { prisma } from "../common/prisma.js";
import { logger } from "../common/logger.js";
import { awardAttemptXp } from "../modules/gamification/gamification.service.js";

/**
 * Recalcule l'XP de toutes les tentatives GRADED avec les règles actuelles
 * (qualité ≥ 30 %, nouveaux seuils de rang). Idempotent : tout est
 * reconstruit depuis zéro pour chaque utilisateur, dans l'ordre
 * chronologique, avec la date réelle de chaque tentative.
 *
 * Usage : pnpm --filter @leveldev/api xp:recalc
 */
async function main(): Promise<void> {
  const users = await prisma.user.findMany({ select: { id: true }, orderBy: { id: "asc" } });
  let attemptsProcessed = 0;
  let usersProcessed = 0;

  for (const { id: userId } of users) {
    const attempts = await prisma.attempt.findMany({
      where: { userId, status: "GRADED" },
      orderBy: { submittedAt: "asc" },
      select: { id: true, testId: true, submittedAt: true, createdAt: true },
    });
    if (attempts.length === 0) continue;

    // Remise à zéro : événements XP, XP par techno, et XP stocké sur les
    // tentatives (recalculé ensuite dans l'ordre chronologique).
    await prisma.$transaction([
      prisma.xpEvent.deleteMany({ where: { userId } }),
      prisma.technoXp.deleteMany({ where: { userId } }),
      prisma.attempt.updateMany({
        where: { id: { in: attempts.map((a) => a.id) } },
        data: { xpEarned: null, xpDetail: Prisma.DbNull },
      }),
    ]);
    usersProcessed += 1;

    for (const attempt of attempts) {
      const [questions, answers] = await Promise.all([
        prisma.testQuestion.findMany({
          where: { testId: attempt.testId },
          select: { id: true, technoSlug: true },
        }),
        prisma.answer.findMany({
          where: { attemptId: attempt.id },
          select: { questionId: true, scoreRatio: true },
        }),
      ]);
      const ratioByQuestion = new Map(
        answers.map((a) => [a.questionId, a.scoreRatio ?? 0] as const),
      );
      const graded = questions.map((q) => ({
        ratio: ratioByQuestion.get(q.id) ?? 0,
        technoSlug: q.technoSlug,
      }));
      const asOf = attempt.submittedAt ?? attempt.createdAt;
      await awardAttemptXp(attempt.id, graded, { asOf });
      attemptsProcessed += 1;
    }
    logger.info({ userId, attempts: attempts.length }, "xp_recalc_user_done");
  }

  logger.info({ usersProcessed, attemptsProcessed }, "xp_recalc_done");
}

main()
  .catch((err: unknown) => {
    logger.error({ err }, "xp_recalc_failed");
    process.exitCode = 1;
  })
  .finally(() => {
    void prisma.$disconnect();
  });
