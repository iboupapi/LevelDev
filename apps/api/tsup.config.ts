import { defineConfig } from "tsup";

export default defineConfig({
  entry: { index: "src/index.ts", seed: "prisma/seed.ts" },
  format: ["esm"],
  target: "node22",
  outDir: "dist",
  clean: true,
  sourcemap: true,
  // Bundle workspace TS sources (shared package ships as TS).
  noExternal: ["@leveldev/shared"],
  external: [
    "express",
    "@prisma/client",
    "argon2",
    "jsonwebtoken",
    "pino",
    "pino-http",
    "helmet",
    "cors",
    "cookie-parser",
    "express-rate-limit",
    "zod",
    "@anthropic-ai/sdk",
    "nanoid",
    "p-limit",
    "dotenv",
    "node-cron",
  ],
});
