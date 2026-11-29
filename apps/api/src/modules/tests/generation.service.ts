import { Prisma } from "@prisma/client";
import type { CreateTestInput, GeneratedQuestion, GenerationOutput } from "@leveldev/shared";
import { LLM_LIMITS } from "@leveldev/shared";
import { prisma } from "../../common/prisma.js";
import { logger } from "../../common/logger.js";
import { getLlmClient } from "../llm/llm.factory.js";
import { callLlmLogged, type LlmCallContext } from "../llm/llm.calls.js";
import type { LlmClient } from "../llm/llm.client.js";
import { buildQuestionSpecs } from "./generation-plan.js";
import { generateQuestions, type GenerateJsonFn } from "./question-generator.js";
import { testsRepository } from "./tests.repository.js";
import { reportsRepository } from "../reports/reports.repository.js";

export interface RunGenerationParams {
  testId: string;
  ownerId: string;
  input: CreateTestInput;
  /** Injection pour les tests. */
  llm?: LlmClient | undefined;
}

/**
 * Pipeline de génération complet (spec §7) :
 * plan → batches parallèles → validation → dédoublonnage → transaction → READY.
 * Toute erreur → FAILED (jamais de crash, jamais de test bloqué en GENERATING).
 */
export async function runTestGeneration(params: RunGenerationParams): Promise<void> {
  const { testId, input } = params;
  const startedAt = Date.now();
  const llm = params.llm ?? getLlmClient();
  const llmContext: LlmCallContext = {
    testId,
    promptVersion: LLM_LIMITS.PROMPT_VERSION,
  };

  try {
    const { specs, allocations } = buildQuestionSpecs({
      technologies: input.technologies,
      questionCount: input.questionCount,
      questionTypes: input.questionTypes,
      level: input.level,
      language: input.language,
    });

    // Anti-répétition : 30 derniers prompts courts de l'utilisateur.
    const avoidPrompts: string[] = [];
    for (const tech of input.technologies) {
      const prompts = await testsRepository.recentPromptsForUser(params.ownerId, tech.slug);
      avoidPrompts.push(...prompts);
    }
    // Questions signalées par l'utilisateur : jamais reproposées.
    avoidPrompts.push(...(await reportsRepository.reportedPromptsForUser(params.ownerId)));

    const callLlm: GenerateJsonFn<GenerationOutput> = (opts) =>
      callLlmLogged(llm, opts, llmContext);

    const { questions, usage } = await generateQuestions({
      llm,
      specs,
      technologies: allocations,
      language: input.language,
      level: input.level,
      extraInstructions: input.extraInstructions,
      avoidPrompts,
      callLlm,
    });

    if (questions.length === 0) {
      throw new Error("generation produced no questions");
    }

    const generationMeta = {
      model: process.env.LLM_MODEL_GENERATION ?? "unknown",
      promptVersion: LLM_LIMITS.PROMPT_VERSION,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      llmCalls: usage.calls,
      durationMs: Date.now() - startedAt,
    };

    await persistGeneration(testId, questions, generationMeta, questions.length);

    logger.info(
      { testId, questions: questions.length, durationMs: generationMeta.durationMs },
      "test_generation_ready",
    );
  } catch (err) {
    logger.error({ err, testId }, "test_generation_failed");
    try {
      await testsRepository.markFailed(testId);
    } catch (markErr) {
      logger.error({ err: markErr, testId }, "test_mark_failed_error");
    }
    // FAILED ne consomme pas de quota (comptage côté service tests, Sprint 3).
    throw err;
  }
}

async function persistGeneration(
  testId: string,
  questions: GeneratedQuestion[],
  generationMeta: Record<string, unknown>,
  questionCount: number,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.testQuestion.createMany({
      data: questions.map((q, i) => ({
        testId,
        position: i + 1,
        type: q.type,
        technoSlug: q.technoSlug,
        difficulty: q.difficulty,
        prompt: q.prompt,
        codeSnippet: q.codeSnippet ?? null,
        codeLanguage: q.codeLanguage ?? null,
        options: toJson(q.options),
        correctOptionIds: toJson(q.correctOptionIds),
        rubric: toJson(q.rubric),
        referenceAnswer: q.referenceAnswer ?? null,
        explanation: q.explanation,
        points: 10,
      })),
    });
    await tx.test.update({
      where: { id: testId },
      data: {
        status: "READY",
        generationMeta: generationMeta as Prisma.InputJsonValue,
        questionCount,
      },
    });
  });
}

function toJson(value: unknown): Prisma.InputJsonValue | typeof Prisma.JsonNull {
  if (value === undefined || value === null) return Prisma.JsonNull;
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}
