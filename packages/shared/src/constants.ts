// Shared domain constants — single source of truth for limits used by both API and web.

export const LEVEL_DESCRIPTORS: Record<string, string> = {
  BEGINNER:
    "syntax basics, fundamental concepts, simple code reading. Focus on fundamentals, no advanced patterns.",
  JUNIOR:
    "standard library usage, common patterns, simple debugging, everyday usage (basic git, basic SQL).",
  MID: "design, testing, error handling, basic performance, indexing, API design.",
  SENIOR:
    "architecture trade-offs, concurrency, scalability, observability, security, code review.",
  LEAD: "system design, migrations, reliability and incidents, costs, technical decisions at team scale.",
} as const;

export const TEST_LIMITS = {
  MIN_QUESTIONS: 5,
  MAX_QUESTIONS: 30,
  DEFAULT_QUESTIONS: 10,
  MIN_DURATION_MINUTES: 5,
  MAX_DURATION_MINUTES: 120,
  DEFAULT_DURATION_MINUTES: 20,
  MAX_TECHNOLOGIES: 8,
  MAX_OPEN_ANSWER_LENGTH: 3000,
  MAX_EXTRA_INSTRUCTIONS_LENGTH: 1000,
  OPTION_SHUFFLE_GRACE_SECONDS: 10,
  GRADING_DEADLINE_GRACE_SECONDS: 60,
  MAX_ATTEMPTS_PER_EMAIL_DEFAULT: 1,
  PUBLIC_TOKEN_LENGTH: 32,
  MAX_RECENT_PROMPTS_FOR_DEDUP: 30,
  MAX_WEAK_TOPICS_FOR_RETEST: 10,
} as const;

export const QUOTAS = {
  PRACTICE_PER_DAY_DEFAULT: 5,
  RECRUITER_PER_DAY_DEFAULT: 20,
} as const;

export const LLM_LIMITS = {
  GENERATION_BATCH_SIZE: 5,
  GENERATION_MAX_PARALLEL: 3,
  GRADING_MAX_PARALLEL: 5,
  GRADING_TIMEOUT_MS: 60_000,
  MAX_VALIDATION_RETRIES: 2,
  PROMPT_VERSION: "1.2.0",
  // Plafonds de tokens par appel (coût).
  MAX_TOKENS: {
    GENERATE: 6000,
    GRADE: 1200,
    SUMMARY: 2000,
  } as const,
  TEMPERATURE: {
    GENERATE: 0.7,
    GRADE: 0,
    SUMMARY: 0.3,
  } as const,
} as const;

// Fourchettes de difficulté (1-5) attendues par niveau — contrôle métier.
export const LEVEL_DIFFICULTY_RANGE: Record<string, { min: number; max: number }> = {
  BEGINNER: { min: 1, max: 2 },
  JUNIOR: { min: 2, max: 3 },
  MID: { min: 2, max: 4 },
  SENIOR: { min: 3, max: 5 },
  LEAD: { min: 4, max: 5 },
} as const;

export const ATTEMPT_EVENTS = {
  FOCUS_LOST: "FOCUS_LOST",
} as const;

export const API_PREFIX = "/api/v1";
export const PUBLIC_TOKEN_PARAM = "token";
