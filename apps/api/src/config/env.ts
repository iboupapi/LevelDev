import { config as loadDotenv } from "dotenv";
import { z } from "zod";

loadDotenv();

const envSchema = z
  .object({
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
    /** Plafond global d'appels LLM par jour (toutes finalités). 0 = illimité. */
    LLM_DAILY_CALL_CAP: z.coerce.number().int().min(0).default(500),
    /** Durée de conservation des tentatives anonymes (jours). */
    ANON_ATTEMPT_RETENTION_DAYS: z.coerce.number().int().min(1).default(365),
    /** Lien de contact affiché pour les upgrades payants (page Abonnement). */
    UPGRADE_CONTACT_URL: z.string().default("mailto:contact@leveldev.app"),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV !== "production") return;
    const weak = (name: string, value: string | undefined, minLen = 32) => {
      if (!value || value.length < minLen || /change[-_]?me|example|localhost|your-/i.test(value)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [name],
          message: `${name} must be set to a strong non-default value in production`,
        });
      }
    };
    weak("JWT_ACCESS_SECRET", data.JWT_ACCESS_SECRET);
    weak("JWT_REFRESH_SECRET", data.JWT_REFRESH_SECRET);
    if (!data.DATABASE_URL || data.DATABASE_URL.includes("localhost")) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["DATABASE_URL"],
        message: "DATABASE_URL must point to a real database in production",
      });
    }
    if (data.WEB_ORIGIN.includes("localhost")) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["WEB_ORIGIN"],
        message: "WEB_ORIGIN must be the public frontend URL in production",
      });
    }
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
