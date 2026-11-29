import type { ZodSchema } from "zod";
import type { LlmPurpose } from "@leveldev/shared";

export interface Usage {
  inputTokens: number;
  outputTokens: number;
}

export interface GenerateJsonOptions<T> {
  purpose: LlmPurpose;
  system: string;
  user: string;
  schema: ZodSchema<T>;
  model: string;
  maxTokens: number;
  temperature: number;
}

export interface LlmResult<T> {
  data: T;
  usage: Usage;
}

export interface LlmClient {
  generateJson<T>(opts: GenerateJsonOptions<T>): Promise<LlmResult<T>>;
}

/** Erreur levée quand le fournisseur LLM est indisponable ou répond mal. */
export class LlmError extends Error {
  constructor(
    message: string,
    public readonly retryable: boolean,
    public readonly statusCode?: number,
  ) {
    super(message);
    this.name = "LlmError";
  }
}

/** Erreur levée quand la sortie du LLM ne respecte pas le schéma. */
export class LlmValidationError extends Error {
  constructor(
    message: string,
    public readonly issues: unknown,
  ) {
    super(message);
    this.name = "LlmValidationError";
  }
}

export function isRetryableLlmError(err: unknown): boolean {
  return err instanceof LlmError && err.retryable;
}
