import cron from "node-cron";
import { logger } from "../../common/logger.js";
import { purgeExpiredAnonAttempts, purgeExpiredFeedback } from "./purge.service.js";

/**
 * Planifie la purge quotidienne des tentatives anonymes (3h00 du matin,
 * heure serveur). Sans effet en test.
 */
export function scheduleAnonPurge(): void {
  if (process.env.NODE_ENV === "test") return;
  cron.schedule("0 3 * * *", () => {
    purgeExpiredAnonAttempts().catch((err: unknown) => {
      logger.error({ err }, "anon_purge_cron_failed");
    });
    purgeExpiredFeedback().catch((err: unknown) => {
      logger.error({ err }, "feedback_purge_cron_failed");
    });
  });
  logger.info("anon_purge_scheduled");
}
