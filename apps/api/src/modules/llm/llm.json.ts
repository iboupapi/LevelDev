/**
 * Extraction tolérante du JSON dans une réponse texte de LLM :
 * retire les fences ```json, isole le premier objet { ... }.
 */
import { LlmValidationError } from "./llm.client.js";

export function extractJson(text: string): unknown {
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
