import { TEST_LIMITS, LLM_LIMITS } from "@leveldev/shared";
import { getEnv } from "./env.js";

export const LIMITS = {
  ...TEST_LIMITS,
  quotaPracticePerDay: () => getEnv().QUOTA_PRACTICE_PER_DAY,
  quotaRecruiterPerDay: () => getEnv().QUOTA_RECRUITER_PER_DAY,
  llm: LLM_LIMITS,
} as const;

// Tarifs LLM en $ par million de tokens (entrée / sortie).
// Source : tarifs Anthropic au moment de l'écriture — à mettre à jour si besoin.
// Un modèle absent de la table (ex. modèle gratuit openai-compatible) coûte 0.
export const MODEL_PRICING_PER_MTOK: Record<string, { input: number; output: number }> = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
  "claude-sonnet-5-5": { input: 2.0, output: 10.0 },
};

export function estimateCostUsd(model: string, inputTokens: number, outputTokens: number): number {
  const pricing = MODEL_PRICING_PER_MTOK[model];
  if (!pricing) return 0;
  return (inputTokens * pricing.input + outputTokens * pricing.output) / 1_000_000;
}

export const HTTP_STATUS = {
  OK: 200,
  CREATED: 201,
  ACCEPTED: 202,
  NO_CONTENT: 204,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  UNPROCESSABLE: 422,
  TOO_MANY: 429,
  INTERNAL: 500,
} as const;
