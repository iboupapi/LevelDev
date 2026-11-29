import { getEnv } from "../../config/env.js";
import { logger } from "../../common/logger.js";
import {
  LlmError,
  LlmValidationError,
  type GenerateJsonOptions,
  type LlmClient,
  type LlmResult,
} from "./llm.client.js";
import { extractJson } from "./llm.json.js";

const MAX_RETRIES = 3;
const BASE_BACKOFF_MS = 500;
// Backoff dédié aux 429 (quotas RPM journaliers des free tiers) : fenêtres
// d'une minute côté provider, donc des attentes bien plus longues.
const RATE_LIMIT_BACKOFF_MS = [8_000, 20_000, 45_000];

interface OpenAiChatResponse {
  choices?: { message?: { content?: string | null } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableStatus(status: number | undefined): boolean {
  return status === 429 || (status !== undefined && status >= 500);
}

/**
 * Client pour toute API compatible OpenAI (OpenAI, OpenRouter, Ollama,
 * LM Studio, vLLM…). Appels via fetch — pas de SDK.
 * Config : LLM_BASE_URL (ex. https://api.openai.com/v1), LLM_API_KEY.
 */
export class OpenAiCompatibleLlmClient implements LlmClient {
  private readonly baseUrl: string;
  private readonly apiKey: string;

  constructor(opts?: { baseUrl?: string; apiKey?: string }) {
    const env = getEnv();
    const baseUrl = opts?.baseUrl ?? env.LLM_BASE_URL;
    const apiKey = opts?.apiKey ?? env.LLM_API_KEY;
    if (!baseUrl || !apiKey) {
      throw new LlmError(
        "LLM_BASE_URL and LLM_API_KEY are required for openai-compatible provider",
        false,
      );
    }
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.apiKey = apiKey;
  }

  async generateJson<T>(opts: GenerateJsonOptions<T>): Promise<LlmResult<T>> {
    const env = getEnv();
    let lastError: unknown;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        const response = await fetch(`${this.baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${this.apiKey}`,
          },
          body: JSON.stringify({
            model: opts.model,
            max_tokens: opts.maxTokens,
            temperature: opts.temperature,
            messages: [
              { role: "system", content: opts.system },
              { role: "user", content: opts.user },
            ],
            response_format: { type: "json_object" },
          }),
          signal: AbortSignal.timeout(env.LLM_TIMEOUT_MS),
        });

        if (!response.ok) {
          const status = response.status;
          const body = (await response.text()).slice(0, 300);
          throw new LlmHttpError(
            status,
            `LLM HTTP ${String(status)}: ${body}`,
            retryAfterMsFrom(response),
          );
        }

        const payload = (await response.json()) as OpenAiChatResponse;
        const text = payload.choices?.[0]?.message?.content ?? "";
        const usage = {
          inputTokens: payload.usage?.prompt_tokens ?? 0,
          outputTokens: payload.usage?.completion_tokens ?? 0,
        };

        const raw = extractJson(text);
        const parsed = opts.schema.safeParse(raw);
        if (!parsed.success) {
          throw new LlmValidationError("LLM output failed schema validation", parsed.error.issues);
        }
        return { data: parsed.data, usage };
      } catch (err) {
        lastError = err;
        const status = err instanceof LlmHttpError ? err.status : undefined;
        const retryable =
          err instanceof LlmValidationError
            ? false // erreurs de schéma : retry métier géré par l'appelant
            : isRetryableStatus(status) ||
              (err instanceof Error &&
                (err.name === "TimeoutError" ||
                  err.name === "AbortError" ||
                  err instanceof TypeError));

        if (!retryable || attempt === MAX_RETRIES) break;
        const httpErr = err instanceof LlmHttpError ? err : null;
        const scheduled =
          (httpErr?.retryAfterMs ??
            (httpErr?.status === 429
              ? (RATE_LIMIT_BACKOFF_MS[attempt] ?? 60_000)
              : BASE_BACKOFF_MS * 2 ** attempt)) + Math.floor(Math.random() * 500);
        const backoff = Math.min(scheduled, 90_000);
        logger.warn(
          { purpose: opts.purpose, model: opts.model, attempt, backoff, status },
          "llm_retry",
        );
        await sleep(backoff);
      }
    }

    if (lastError instanceof LlmValidationError) throw lastError;
    if (lastError instanceof LlmHttpError) {
      throw new LlmError(lastError.message, isRetryableStatus(lastError.status), lastError.status);
    }
    if (lastError instanceof Error) {
      throw new LlmError(`LLM call failed: ${lastError.message}`, true);
    }
    throw new LlmError("Unknown LLM failure", true);
  }
}

class LlmHttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly retryAfterMs: number | null = null,
  ) {
    super(message);
    this.name = "LlmHttpError";
  }
}

function retryAfterMsFrom(response: Response): number | null {
  const header = response.headers.get("retry-after");
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return Math.min(seconds * 1000, 90_000);
  const date = Date.parse(header);
  if (!Number.isNaN(date)) return Math.min(Math.max(date - Date.now(), 0), 90_000);
  return null;
}
