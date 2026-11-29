import { PrismaClient } from "@prisma/client";
import { getEnv } from "../config/env.js";
import { logger } from "../common/logger.js";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: getEnv().NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (getEnv().NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export async function checkDbConnection(): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch (err) {
    logger.error({ err }, "db_connection_failed");
    return false;
  }
}
