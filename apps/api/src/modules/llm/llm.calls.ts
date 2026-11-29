import { prisma } from "../../common/prisma.js";
import { logger } from "../../common/logger.js";
import { estimateCostUsd } from "../../config/constants.js";
import type { GenerateJsonOptions, LlmClient, LlmResult } from "./llm.client.js";

export interface LlmCallContext {
  testId?: string | undefined;
  attemptId?: string | undefined;
  promptVersion?: string | undefined;
}

/**
 * Enveloppe un appel LLM : mesure la latence, journalise dans llm_calls
 * (tokens + coût estimé), ne propage jamais d'erreur de journalisation.
 */
export async function callLlmLogged<T>(
  llm: LlmClient,
  opts: GenerateJsonOptions<T>,
  ctx: LlmCallContext = {},
): Promise<LlmResult<T>> {
  const startedAt = Date.now();
  try {
    const result = await llm.generateJson(opts);
    const latencyMs = Date.now() - startedAt;
    const costUsd = estimateCostUsd(
      opts.model,
      result.usage.inputTokens,
      result.usage.outputTokens,
    );
    void recordLlmCall({
      purpose: opts.purpose,
      model: opts.model,
      inputTokens: result.usage.inputTokens,
      outputTokens: result.usage.outputTokens,
      latencyMs,
      status: "ok",
      costUsd,
      promptVersion: ctx.promptVersion ?? null,
      testId: ctx.testId ?? null,
      attemptId: ctx.attemptId ?? null,
      errorMessage: null,
    });
    return result;
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    void recordLlmCall({
      purpose: opts.purpose,
      model: opts.model,
      inputTokens: 0,
      outputTokens: 0,
      latencyMs,
      status: "error",
      costUsd: null,
      promptVersion: ctx.promptVersion ?? null,
      testId: ctx.testId ?? null,
      attemptId: ctx.attemptId ?? null,
      errorMessage: err instanceof Error ? err.message.slice(0, 500) : "unknown",
    });
    throw err;
  }
}

interface RecordInput {
  purpose: GenerateJsonOptions<unknown>["purpose"];
  model: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  status: string;
  costUsd: number | null;
  promptVersion: string | null;
  testId: string | null;
  attemptId: string | null;
  errorMessage: string | null;
}

export async function recordLlmCall(input: RecordInput): Promise<void> {
  try {
    await prisma.llmCall.create({ data: input });
  } catch (err) {
    // La journalisation ne doit jamais casser le flux métier.
    logger.error({ err }, "llm_call_log_failed");
  }
}
