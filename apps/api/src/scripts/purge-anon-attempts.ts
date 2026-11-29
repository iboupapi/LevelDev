import { prisma } from "../common/prisma.js";
import { getEnv } from "../config/env.js";
import { logger } from "../common/logger.js";

/**
 * Purge des tentatives anonymes (userId null) plus vieilles que
 * ANON_ATTEMPT_RETENTION_DAYS jours. Les réponses suivent en cascade.
 * À planifier quotidiennement (cron / tache planifiée / worker).
 */
async function main(): Promise<void> {
  const days = getEnv().ANON_ATTEMPT_RETENTION_DAYS;
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const { count } = await prisma.attempt.deleteMany({
    where: { userId: null, createdAt: { lt: cutoff } },
  });
  logger.info({ count, cutoff: cutoff.toISOString(), retentionDays: days }, "anon_attempts_purged");
}

main()
  .catch((err: unknown) => {
    logger.error({ err }, "purge_failed");
    process.exitCode = 1;
  })
  .finally(() => {
    void prisma.$disconnect();
  });
