import { getEnv } from "../../config/env.js";
import { LlmError, type LlmClient } from "./llm.client.js";
import { AnthropicLlmClient } from "./llm.anthropic.js";
import { FakeLlmClient } from "./llm.fake.js";

let cached: LlmClient | null = null;

/**
 * Retourne le client LLM par défaut : Anthropic si une clé est configurée,
 * FakeLlmClient sinon (dev sans clé — jamais de crash).
 */
export function getLlmClient(): LlmClient {
  if (cached) return cached;
  const env = getEnv();
  cached = env.ANTHROPIC_API_KEY
    ? new AnthropicLlmClient(env.ANTHROPIC_API_KEY)
    : new FakeLlmClient();
  return cached;
}

/** Force un client (tests, eval). */
export function setLlmClient(client: LlmClient): void {
  cached = client;
}

/** Client réel Anthropic — à n'utiliser que dans eval:prompts. */
export function getRealLlmClient(): LlmClient {
  const env = getEnv();
  if (!env.ANTHROPIC_API_KEY) {
    throw new LlmError("ANTHROPIC_API_KEY is required for real LLM calls", false);
  }
  return new AnthropicLlmClient(env.ANTHROPIC_API_KEY);
}

export function modelForPurpose(purpose: "GENERATE" | "GRADE" | "SUMMARY"): string {
  const env = getEnv();
  switch (purpose) {
    case "GENERATE":
      return env.LLM_MODEL_GENERATION;
    case "GRADE":
    case "SUMMARY":
      return env.LLM_MODEL_GRADING;
  }
}
