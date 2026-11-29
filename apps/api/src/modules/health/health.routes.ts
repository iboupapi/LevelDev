import { Router } from "express";
import { asyncHandler, ok } from "../../common/http.js";
import { checkDbConnection } from "../../common/prisma.js";
import { getEnv } from "../../config/env.js";

export const healthRouter = Router();

healthRouter.get(
  "/health",
  asyncHandler(async (_req, res) => {
    const dbOk = await checkDbConnection();
    ok(res, {
      status: dbOk ? "ok" : "degraded",
      db: dbOk ? "up" : "down",
      env: getEnv().NODE_ENV,
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    });
  }),
);
