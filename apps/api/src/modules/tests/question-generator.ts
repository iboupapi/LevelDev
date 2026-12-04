import pLimit from "p-limit";
import {
  generationOutputSchema,
  LLM_LIMITS,
  type GeneratedQuestion,
  type GenerationOutput,
  type Language,
  type TestLevel,
} from "@leveldev/shared";
import { getEnv } from "../../config/env.js";
import type { LlmClient, LlmResult, Usage } from "../llm/llm.client.js";
import { modelForPurpose } from "../llm/llm.factory.js";
import {
  buildGeneratePrompt,
  type QuestionSpec,
  type TechAllocation,
} from "../llm/prompts/generate.js";
import {
  contaminatedExplanationIndexes,
  matchQuestionsToSpecs,
  filterDuplicates,
} from "../llm/questions.validate.js";
import type { LlmCallContext } from "../llm/llm.calls.js";
import { LlmValidationError } from "../llm/llm.client.js";

export type GenerateJsonFn<T> = (opts: {
  purpose: "GENERATE";
  system: string;
  user: string;
  schema: typeof generationOutputSchema;
  model: string;
  maxTokens: number;
  temperature: number;
}) => Promise<LlmResult<T>>;

export interface GenerateQuestionsParams {
  llm: LlmClient;
  specs: QuestionSpec[];
  technologies: TechAllocation[];
  language: Language;
  level: TestLevel;
  extraInstructions?: string | undefined;
  avoidPrompts?: string[] | undefined;
  /** Wrapper d'appel LLM (journalisation + coût). Sinon appel direct. */
  callLlm?: GenerateJsonFn<GenerationOutput> | undefined;
  llmContext?: LlmCallContext | undefined;
  /** Prompts déjà posés à éviter dans le dédoublonnage. */
  existingPrompts?: string[] | undefined;
}

export interface UsageTotals extends Usage {
  calls: number;
}

export interface GenerateQuestionsResult {
  questions: GeneratedQuestion[];
  usage: UsageTotals;
}

export class GenerationIncompleteError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GenerationIncompleteError";
  }
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

function getMatched(matched: Map<number, GeneratedQuestion>, index: number): GeneratedQuestion {
  const q = matched.get(index);
  if (!q) throw new GenerationIncompleteError(`missing matched question at index ${String(index)}`);
  return q;
}

function emptyUsage(): UsageTotals {
  return { inputTokens: 0, outputTokens: 0, calls: 0 };
}

function addUsage(a: UsageTotals, b: Usage): UsageTotals {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    calls: a.calls + 1,
  };
}

function correctionNoteFor(specs: QuestionSpec[], problems: Map<number, string[]>): string {
  const lines = specs
    .map((s, i) => {
      const p = problems.get(i);
      return p
        ? `- question ${String(i + 1)} (${s.type}/${s.technoSlug}) : ${p.join(" ; ")}`
        : null;
    })
    .filter((l): l is string => l !== null);
  return `Correction demandée — questions invalides ou manquantes à la tentative précédente :\n${lines.join("\n")}\nCorrige ces points et renvoie le JSON complet.`;
}

async function callGenerate(
  params: GenerateQuestionsParams,
  specs: QuestionSpec[],
  correctionNote?: string,
): Promise<LlmResult<GenerationOutput>> {
  const { system, user } = buildGeneratePrompt({
    specs,
    technologies: params.technologies,
    language: params.language,
    level: params.level,
    ...(params.extraInstructions !== undefined
      ? { extraInstructions: params.extraInstructions }
      : {}),
    ...(params.avoidPrompts !== undefined ? { avoidPrompts: params.avoidPrompts } : {}),
  });
  const finalUser = correctionNote ? `${user}\n\n${correctionNote}` : user;
  const opts = {
    purpose: "GENERATE" as const,
    system,
    user: finalUser,
    schema: generationOutputSchema,
    model: modelForPurpose("GENERATE"),
    maxTokens: LLM_LIMITS.MAX_TOKENS.GENERATE,
    temperature: LLM_LIMITS.TEMPERATURE.GENERATE,
  };
  if (params.callLlm) return params.callLlm(opts);
  return params.llm.generateJson(opts);
}

/**
 * Génère UN lot de questions (≤ GENERATION_BATCH_SIZE) avec retries de
 * validation : jusqu'à 1 + MAX_VALIDATION_RETRIES appels avec retour
 * d'erreur précis, puis une régénération des seules questions manquantes.
 */
async function generateBatch(
  params: GenerateQuestionsParams,
  specs: QuestionSpec[],
): Promise<{ questions: GeneratedQuestion[]; usage: UsageTotals }> {
  const allowedSlugs = new Set(params.technologies.map((t) => t.slug));
  let usage = emptyUsage();
  let matched = new Map<number, GeneratedQuestion>();
  let problems = new Map<number, string[]>();
  let correctionNote: string | undefined;

  for (let attempt = 0; attempt <= LLM_LIMITS.MAX_VALIDATION_RETRIES; attempt++) {
    let result: LlmResult<GenerationOutput>;
    try {
      result = await callGenerate(params, specs, correctionNote);
    } catch (err) {
      if (!(err instanceof LlmValidationError)) throw err;
      // Réponse non conforme (JSON invalide ou schéma) : on retente avec une
      // note de correction plutôt que d'échouer immédiatement.
      usage = addUsage(usage, { inputTokens: 0, outputTokens: 0 });
      matched = new Map();
      problems = new Map(
        specs.map((_, i) => [
          i,
          ["réponse LLM non conforme au schéma JSON — renvoyer le format exact demandé"],
        ]),
      );
      correctionNote = correctionNoteFor(specs, problems);
      continue;
    }
    usage = addUsage(usage, result.usage);
    const m = matchQuestionsToSpecs(result.data.questions, specs, params.level, allowedSlugs);
    matched = m.matched;
    problems = m.problems;
    if (matched.size === specs.length) {
      const batchQuestions = specs.map((_, i) => getMatched(matched, i));
      const contaminated = contaminatedExplanationIndexes(batchQuestions);
      if (contaminated.size === 0) {
        return { questions: batchQuestions, usage };
      }
      // Explication contaminée par une autre question du lot : on retire la
      // question de l'appariement pour forcer une régénération ciblée.
      for (const i of contaminated) {
        matched.delete(i);
        problems.set(i, [
          "explication contaminée par l'énoncé d'une autre question — renvoyer une explication courte et propre",
        ]);
      }
      correctionNote = correctionNoteFor(specs, problems);
      continue;
    }
    correctionNote = correctionNoteFor(specs, problems);
  }

  // Dernière chance : régénérer uniquement les questions manquantes.
  const missingIndexes = specs.map((_, i) => i).filter((i) => !matched.has(i));
  if (missingIndexes.length > 0 && missingIndexes.length < specs.length) {
    const missingSpecs = missingIndexes
      .map((i) => specs.at(i))
      .filter((s): s is QuestionSpec => s !== undefined);
    const result = await callGenerate(
      params,
      missingSpecs,
      `Questions invalides à remplacer (type/techno/difficulté) : ${missingSpecs
        .map((s) => `${s.type}/${s.technoSlug}`)
        .join(", ")}`,
    );
    usage = addUsage(usage, result.usage);
    const m2 = matchQuestionsToSpecs(
      result.data.questions,
      missingSpecs,
      params.level,
      allowedSlugs,
    );
    missingIndexes.forEach((specIndex, j) => {
      const q = m2.matched.get(j);
      if (q) matched.set(specIndex, q);
    });
    // Même contrôle anti-contamination sur l'ensemble final du lot.
    if (matched.size === specs.length) {
      const finalQuestions = specs.map((_, i) => getMatched(matched, i));
      for (const i of contaminatedExplanationIndexes(finalQuestions)) matched.delete(i);
    }
  }

  const stillMissing = specs.filter((_, i) => !matched.has(i));
  if (stillMissing.length > 0) {
    const details = stillMissing
      .map((s) => {
        const idx = specs.indexOf(s);
        return `${s.type}/${s.technoSlug} (${(problems.get(idx) ?? ["?"]).join(" ; ")})`;
      })
      .join(", ");
    throw new GenerationIncompleteError(`batch incomplete: ${details}`);
  }

  return { questions: specs.map((_, i) => getMatched(matched, i)), usage };
}

/**
 * Génère toutes les questions d'un test : lots de 5, parallélisme borné,
 * retries de validation, dédoublonnage intra-test et vs historique.
 */
export async function generateQuestions(
  params: GenerateQuestionsParams,
): Promise<GenerateQuestionsResult> {
  const batches = chunk(params.specs, LLM_LIMITS.GENERATION_BATCH_SIZE);
  const limit = pLimit(getEnv().LLM_MAX_CONCURRENCY);

  const results = await Promise.all(
    batches.map((batchSpecs) => limit(() => generateBatch(params, batchSpecs))),
  );

  const usage = results.reduce<UsageTotals>(
    (acc, r) => ({
      inputTokens: acc.inputTokens + r.usage.inputTokens,
      outputTokens: acc.outputTokens + r.usage.outputTokens,
      calls: acc.calls + r.usage.calls,
    }),
    emptyUsage(),
  );

  const allQuestions = results.flatMap((r) => r.questions);
  const deduped = filterDuplicates(allQuestions, params.existingPrompts ?? []);

  return { questions: deduped, usage };
}
