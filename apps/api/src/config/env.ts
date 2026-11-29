import { config as loadDotenv } from "dotenv";
import { z } from "zod";

loadDotenv();

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "staging", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.string().url(),
  WEB_ORIGIN: z.string().url().default("http://localhost:5173"),
  COOKIE_DOMAIN: z.string().default("localhost"),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  JWT_ACCESS_TTL: z.string().default("15m"),
  JWT_REFRESH_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  ANTHROPIC_API_KEY: z.string().optional().default(""),
  LLM_PROVIDER: z.enum(["anthropic", "openai-compatible"]).default("anthropic"),
  LLM_BASE_URL: z.string().optional().default(""),
  LLM_API_KEY: z.string().optional().default(""),
  LLM_MODEL_GENERATION: z.string().default("claude-haiku-5-5"),
  LLM_MODEL_GRADING: z.string().default("claude-haiku-5-5"),
  LLM_TIMEOUT_MS: z.coerce.number().int().min(1000).default(60_000),
  LLM_MAX_CONCURRENCY: z.coerce.number().int().min(1).max(10).default(3),
  LLM_GENERATION_CONCURRENCY: z.coerce.number().int().min(1).max(10).default(2),
  EMAIL_PROVIDER_KEY: z.string().optional().default(""),
  EMAIL_FROM: z.string().default("LevelDev <no-reply@leveldev.app>"),
  SENTRY_DSN: z.string().optional().default(""),
  QUOTA_PRACTICE_PER_DAY: z.coerce.number().int().min(0).default(5),
  QUOTA_RECRUITER_PER_DAY: z.coerce.number().int().min(0).default(20),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | null = null;

export function getEnv(): Env {
  if (cached) return cached;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `  - ${i.path.join(".")}: ${i.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  cached = parsed.data;
  return cached;
}

// For tests: allow injecting a custom env without process.env mutation.
export function setEnvForTests(env: Partial<Env>): void {
  cached = { ...getEnv(), ...env };
}
