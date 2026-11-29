import { prisma } from "../common/prisma.js";
import { logger } from "../common/logger.js";
import { purgeExpiredAnonAttempts } from "../modules/privacy/purge.service.js";

/**
 * Purge manuelle des tentatives anonymes expirées.
 * Usage : pnpm --filter @leveldev/api purge:anon
 * (en prod : node dist/scripts/purge-anon-attempts.js via cron externe)
 */
async function main(): Promise<void> {
  await purgeExpiredAnonAttempts();
}

main()
  .catch((err: unknown) => {
    logger.error({ err }, "purge_failed");
    process.exitCode = 1;
  })
  .finally(() => {
    void prisma.$disconnect();
  });
