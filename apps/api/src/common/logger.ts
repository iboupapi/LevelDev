import pino from "pino";
import { getEnv } from "../config/env.js";

export const logger = pino({
  level: getEnv().NODE_ENV === "production" ? "info" : "debug",
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "*.password",
      "*.passwordHash",
      "*.token",
      "*.attemptToken",
      "*.textAnswer",
    ],
    censor: "[REDACTED]",
  },
  ...(getEnv().NODE_ENV === "development"
    ? {
        transport: {
          target: "pino-pretty",
          options: { colorize: true, translateTime: "HH:MM:ss" },
        },
      }
    : {}),
});

export type Logger = typeof logger;
