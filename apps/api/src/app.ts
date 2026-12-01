import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import { getEnv } from "./config/env.js";
import { requestIdMiddleware, errorHandler, notFoundHandler } from "./common/http.js";
import { logger } from "./common/logger.js";
import { healthRouter } from "./modules/health/health.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { technologiesRouter } from "./modules/technologies/technologies.routes.js";
import { testsRouter } from "./modules/tests/tests.routes.js";
import { attemptsRouter } from "./modules/attempts/attempts.routes.js";
import { reportsRouter } from "./modules/reports/reports.routes.js";
import { progressRouter } from "./modules/progress/progress.routes.js";
import { feedbackRouter } from "./modules/feedback/feedback.routes.js";
import { companyRouter, publicRouter } from "./modules/company/company.routes.js";
import { profilesRouter } from "./modules/profiles/profiles.routes.js";
import { API_PREFIX } from "@leveldev/shared";

export function createApp() {
  const app = express();
  const env = getEnv();

  app.set("trust proxy", 1);
  app.use(requestIdMiddleware);
  app.use(helmet());
  app.use(
    cors({
      // Liste blanche : WEB_ORIGIN accepte plusieurs origines séparées par des virgules.
      origin: env.WEB_ORIGIN.split(",")
        .map((o) => o.trim())
        .filter(Boolean),
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());

  const globalLimiter = rateLimit({
    windowMs: 60_000,
    limit: 100,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        error: { code: "RATE_LIMITED", message: "Too many requests, slow down" },
      });
    },
  });
  app.use(globalLimiter);

  app.use(`${API_PREFIX}/health`, healthRouter);
  app.use(`${API_PREFIX}/auth`, authRouter);
  app.use(`${API_PREFIX}/technologies`, technologiesRouter);
  app.use(`${API_PREFIX}/tests`, testsRouter);
  app.use(`${API_PREFIX}/attempts`, attemptsRouter);
  app.use(`${API_PREFIX}/questions`, reportsRouter);
  app.use(`${API_PREFIX}/progress`, progressRouter);
  app.use(`${API_PREFIX}/feedback`, feedbackRouter);
  app.use(`${API_PREFIX}/company`, companyRouter);
  app.use(`${API_PREFIX}/public`, publicRouter);
  app.use(`${API_PREFIX}/public/profiles`, profilesRouter);
  app.get("/health", (_req, res) => {
    res.redirect(301, `${API_PREFIX}/health`);
  });

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export function startServer() {
  const app = createApp();
  const env = getEnv();
  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, "api_started");
  });
  return server;
}
