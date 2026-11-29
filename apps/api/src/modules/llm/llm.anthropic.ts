import Anthropic from "@anthropic-ai/sdk";
import { getEnv } from "../../config/env.js";
import { logger } from "../../common/logger.js";
import {
  LlmError,
  LlmValidationError,
  type GenerateJsonOptions,
  type LlmClient,
  type LlmResult,
} from "./llm.client.js";

const MAX_RETRIES = 2;
const BASE_BACKOFF_MS = 500;

function extractJson(text: string): unknown {
  // Tolère un éventuel bloc ```json ... ``` autour du JSON.
  const cleaned = text.replace(/```(?:json)?/gi, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new LlmValidationError("No JSON object found in LLM response", text.slice(0, 500));
  }
  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as unknown;
  } catch {
    throw new LlmValidationError("LLM response is not valid JSON", text.slice(0, 500));
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableStatus(status: number | undefined): boolean {
  return status === 429 || (status !== undefined && status >= 500);
}

function apiErrorStatus(err: unknown): number | undefined {
  if (err instanceof Anthropic.APIError) {
    return typeof err.status === "number" ? err.status : undefined;
  }
  return undefined;
}

export class AnthropicLlmClient implements LlmClient {
  private readonly client: Anthropic;

  constructor(apiKey?: string) {
    const key = apiKey ?? getEnv().ANTHROPIC_API_KEY;
    if (!key) {
      throw new LlmError("ANTHROPIC_API_KEY is not configured", false);
    }
    this.client = new Anthropic({ apiKey: key });
  }

  async generateJson<T>(opts: GenerateJsonOptions<T>): Promise<LlmResult<T>> {
    const env = getEnv();
    let lastError: unknown;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        const response = await this.client.messages.create(
          {
            model: opts.model,
            max_tokens: opts.maxTokens,
            temperature: opts.temperature,
            system: opts.system,
            messages: [{ role: "user", content: opts.user }],
          },
          { signal: AbortSignal.timeout(env.LLM_TIMEOUT_MS), timeout: env.LLM_TIMEOUT_MS },
        );

        const text = response.content
          .filter((b): b is Anthropic.TextBlock => b.type === "text")
          .map((b) => b.text)
          .join("\n");
        const usage = {
          inputTokens: response.usage.input_tokens,
          outputTokens: response.usage.output_tokens,
        };

        const raw = extractJson(text);
        const parsed = opts.schema.safeParse(raw);
        if (!parsed.success) {
          throw new LlmValidationError("LLM output failed schema validation", parsed.error.issues);
        }
        return { data: parsed.data, usage };
      } catch (err) {
        lastError = err;
        const status = apiErrorStatus(err);
        const retryable =
          err instanceof LlmValidationError
            ? false // les erreurs de schéma sont gérées par l'appelant (retry métier)
            : isRetryableStatus(status) ||
              err instanceof Anthropic.APIConnectionError ||
              err instanceof Anthropic.APIConnectionTimeoutError ||
              (err instanceof Error && err.name === "TimeoutError");

        if (!retryable || attempt === MAX_RETRIES) break;
        const backoff = BASE_BACKOFF_MS * 2 ** attempt + Math.floor(Math.random() * 200);
        logger.warn(
          { purpose: opts.purpose, model: opts.model, attempt, backoff, status },
          "llm_retry",
        );
        await sleep(backoff);
      }
    }

    if (lastError instanceof LlmValidationError) throw lastError;
    if (lastError instanceof Anthropic.APIError) {
      const status = apiErrorStatus(lastError);
      throw new LlmError(
        `Anthropic API error ${String(status)}`,
        isRetryableStatus(status),
        status,
      );
    }
    if (lastError instanceof Error) {
      throw new LlmError(`LLM call failed: ${lastError.message}`, true);
    }
    throw new LlmError("Unknown LLM failure", true);
  }
}
