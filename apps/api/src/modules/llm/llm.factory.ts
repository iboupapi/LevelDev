import { getEnv } from "../../config/env.js";
import { LlmError, type LlmClient } from "./llm.client.js";
import { AnthropicLlmClient } from "./llm.anthropic.js";
import { OpenAiCompatibleLlmClient } from "./llm.openai.js";
import { FakeLlmClient } from "./llm.fake.js";

let cached: LlmClient | null = null;

/**
 * Construit le client LLM réel selon LLM_PROVIDER :
 * - "anthropic" → AnthropicLlmClient (ANTHROPIC_API_KEY)
 * - "openai-compatible" → OpenAiCompatibleLlmClient (LLM_BASE_URL + LLM_API_KEY)
 * Retourne null si le provider choisi n'a pas ses credentials.
 */
export function buildRealLlmClient(): LlmClient | null {
  const env = getEnv();
  switch (env.LLM_PROVIDER) {
    case "openai-compatible":
      return env.LLM_BASE_URL && env.LLM_API_KEY
        ? new OpenAiCompatibleLlmClient({ baseUrl: env.LLM_BASE_URL, apiKey: env.LLM_API_KEY })
        : null;
    case "anthropic":
      return env.ANTHROPIC_API_KEY ? new AnthropicLlmClient(env.ANTHROPIC_API_KEY) : null;
  }
}

/**
 * Retourne le client LLM par défaut : le provider réel configuré si ses
 * credentials sont présents, FakeLlmClient sinon (dev sans clé — jamais de crash).
 */
export function getLlmClient(): LlmClient {
  if (cached) return cached;
  cached = buildRealLlmClient() ?? new FakeLlmClient();
  return cached;
}

/** Force un client (tests, eval). */
export function setLlmClient(client: LlmClient): void {
  cached = client;
}

/** Client réel — à n'utiliser que dans eval:prompts. */
export function getRealLlmClient(): LlmClient {
  const client = buildRealLlmClient();
  if (!client) {
    throw new LlmError(`LLM credentials missing for provider "${getEnv().LLM_PROVIDER}"`, false);
  }
  return client;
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
