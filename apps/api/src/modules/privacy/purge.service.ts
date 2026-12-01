import { prisma } from "../../common/prisma.js";
import { getEnv } from "../../config/env.js";
import { logger } from "../../common/logger.js";

/**
 * Purge des tentatives anonymes (userId null) plus vieilles que
 * ANON_ATTEMPT_RETENTION_DAYS jours. Les réponses suivent en cascade.
 */
export async function purgeExpiredAnonAttempts(): Promise<number> {
  const days = getEnv().ANON_ATTEMPT_RETENTION_DAYS;
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const { count } = await prisma.attempt.deleteMany({
    where: { userId: null, createdAt: { lt: cutoff } },
  });
  logger.info({ count, cutoff: cutoff.toISOString(), retentionDays: days }, "anon_attempts_purged");
  return count;
}

/** Durée de conservation des feedbacks (politique de confidentialité : 12 mois). */
export const FEEDBACK_RETENTION_DAYS = 365;

/** Purge des feedbacks plus vieux que FEEDBACK_RETENTION_DAYS jours. */
export async function purgeExpiredFeedback(): Promise<number> {
  const cutoff = new Date(Date.now() - FEEDBACK_RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const { count } = await prisma.feedback.deleteMany({ where: { createdAt: { lt: cutoff } } });
  logger.info({ count, cutoff: cutoff.toISOString() }, "feedback_purged");
  return count;
}
