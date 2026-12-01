import { Prisma } from "@prisma/client";
import type { TestQuestion, Answer } from "@prisma/client";
import {
  gradingOutputSchema,
  summaryOutputSchema,
  type GradingOutput,
  type SummaryOutput,
} from "@leveldev/shared";
import { LLM_LIMITS } from "@leveldev/shared";
import { prisma } from "../../common/prisma.js";
import { logger } from "../../common/logger.js";
import { getLlmClient, modelForPurpose } from "../llm/llm.factory.js";
import { callLlmLogged, type LlmCallContext } from "../llm/llm.calls.js";
import type { LlmClient } from "../llm/llm.client.js";
import { buildGradePrompt } from "../llm/prompts/grade.js";
import { buildSummaryPrompt } from "../llm/prompts/summary.js";
import { awardAttemptXp, recordRankTrialPass } from "../gamification/gamification.service.js";

const GRADE_CONCURRENCY = 3;

function toJson(value: unknown): Prisma.InputJsonValue | typeof Prisma.JsonNull {
  if (value === undefined || value === null) return Prisma.JsonNull;
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

/** Score MCQ par règle : SINGLE = match exact ; MULTI = (bonnes - mauvaises) / total. */
export function scoreMcq(
  type: "MCQ_SINGLE" | "MCQ_MULTI" | "OPEN",
  selected: string[],
  correct: string[],
): number {
  if (selected.length === 0 || correct.length === 0) return 0;
  const sel = new Set(selected);
  const cor = new Set(correct);
  if (type === "MCQ_SINGLE") {
    const only = [...sel][0];
    return sel.size === 1 && only !== undefined && cor.has(only) ? 1 : 0;
  }
  const hits = [...cor].filter((id) => sel.has(id)).length;
  const misses = [...sel].filter((id) => !cor.has(id)).length;
  return Math.max(0, Math.min(1, (hits - misses) / cor.size));
}

async function gradeOpenQuestion(
  llm: LlmClient,
  ctx: LlmCallContext,
  test: { language: string },
  q: TestQuestion,
  answer: Answer,
): Promise<{ scoreRatio: number | null; feedback: string | null; gradedBy: "LLM" | "RULE" }> {
  const rubric = asArray<{ point: string; weight: number }>(q.rubric);
  const referenceAnswer = q.referenceAnswer ?? "";
  const candidateAnswer = answer.textAnswer ?? "";

  try {
    const prompt = buildGradePrompt({
      language: test.language as "fr" | "en",
      prompt: q.prompt,
      codeSnippet: q.codeSnippet ?? undefined,
      codeLanguage: q.codeLanguage ?? undefined,
      rubric,
      referenceAnswer,
      candidateAnswer,
    });
    const result = await callLlmLogged<GradingOutput>(
      llm,
      {
        purpose: "GRADE",
        model: modelForPurpose("GRADE"),
        system: prompt.system,
        user: prompt.user,
        schema: gradingOutputSchema,
        maxTokens: LLM_LIMITS.MAX_TOKENS.GRADE,
        temperature: LLM_LIMITS.TEMPERATURE.GRADE,
      },
      ctx,
    );
    return {
      scoreRatio: result.data.scoreRatio,
      feedback: result.data.feedback,
      gradedBy: "LLM",
    };
  } catch (err) {
    logger.error({ err, questionId: q.id }, "open_question_grade_failed");
    return { scoreRatio: null, feedback: null, gradedBy: "RULE" };
  }
}

/**
 * Corrige une tentative : MCQ par règle, OPEN par LLM, puis résumé IA.
 * Ne doit jamais lever — toute erreur partielle dégrade proprement.
 */
export async function gradeAttempt(attemptId: string, llm?: LlmClient): Promise<void> {
  const client = llm ?? getLlmClient();
  const attempt = await prisma.attempt.findUnique({
    where: { id: attemptId },
    include: {
      answers: true,
      test: { include: { questions: { orderBy: { position: "asc" } } } },
    },
  });
  if (!attempt) return;

  await prisma.attempt.update({
    where: { id: attemptId },
    data: { status: "GRADING", submittedAt: attempt.submittedAt ?? new Date() },
  });

  const ctx: LlmCallContext = { attemptId, promptVersion: LLM_LIMITS.PROMPT_VERSION };
  const answersByQuestion = new Map(attempt.answers.map((a) => [a.questionId, a]));
  const graded: { q: TestQuestion; answer: Answer | null; ratio: number | null }[] = [];

  const openQuestions = attempt.test.questions.filter(
    (q) => q.type === "OPEN" && answersByQuestion.get(q.id)?.textAnswer,
  );

  // OPEN : grading LLM par paquets de 3.
  const openResults = new Map<
    string,
    { scoreRatio: number | null; feedback: string | null; gradedBy: "LLM" | "RULE" }
  >();
  for (let i = 0; i < openQuestions.length; i += GRADE_CONCURRENCY) {
    const batch = openQuestions.slice(i, i + GRADE_CONCURRENCY);
    await Promise.all(
      batch.map(async (q) => {
        const answer = answersByQuestion.get(q.id);
        if (!answer) return;
        openResults.set(q.id, await gradeOpenQuestion(client, ctx, attempt.test, q, answer));
      }),
    );
  }

  for (const q of attempt.test.questions) {
    const answer = answersByQuestion.get(q.id) ?? null;
    if (q.type === "OPEN") {
      const open = answer?.textAnswer ? openResults.get(q.id) : undefined;
      graded.push({
        q,
        answer,
        ratio: open?.scoreRatio ?? 0,
      });
      if (answer) {
        await prisma.answer.update({
          where: { id: answer.id },
          data: {
            scoreRatio: open?.scoreRatio ?? null,
            feedback: open?.feedback ?? null,
            gradedBy: open?.gradedBy ?? "RULE",
          },
        });
      } else {
        await prisma.answer.create({
          data: {
            attemptId,
            questionId: q.id,
            scoreRatio: 0,
            gradedBy: "RULE",
          },
        });
      }
    } else {
      const selected = asArray<string>(answer?.selectedOptionIds);
      const correct = asArray<string>(q.correctOptionIds);
      const ratio = scoreMcq(q.type, selected, correct);
      graded.push({ q, answer, ratio });
      if (answer) {
        await prisma.answer.update({
          where: { id: answer.id },
          data: {
            scoreRatio: ratio,
            feedback: q.explanation ?? null,
            gradedBy: "RULE",
          },
        });
      } else {
        await prisma.answer.create({
          data: {
            attemptId,
            questionId: q.id,
            scoreRatio: 0,
            feedback: q.explanation ?? null,
            gradedBy: "RULE",
          },
        });
      }
    }
  }

  // Score global + breakdown par techno.
  const totalPoints = graded.reduce((s, g) => s + g.q.points, 0);
  const earned = graded.reduce((s, g) => s + (g.ratio ?? 0) * g.q.points, 0);
  const scorePercent = totalPoints > 0 ? Math.round((earned / totalPoints) * 100) : 0;

  const byTechno = new Map<string, { earned: number; total: number }>();
  for (const g of graded) {
    const cur = byTechno.get(g.q.technoSlug) ?? { earned: 0, total: 0 };
    cur.total += g.q.points;
    cur.earned += (g.ratio ?? 0) * g.q.points;
    byTechno.set(g.q.technoSlug, cur);
  }
  const scoreBreakdown = [...byTechno.entries()].map(([technoSlug, v]) => ({
    technoSlug,
    score: v.total > 0 ? Math.round((v.earned / v.total) * 100) : 0,
  }));

  const weakTopics = graded
    .filter((g) => (g.ratio ?? 0) < 0.6)
    .slice(0, 10)
    .map((g) => ({
      technoSlug: g.q.technoSlug,
      topic: g.q.prompt.slice(0, 120),
      score: Math.round((g.ratio ?? 0) * 100),
    }));

  // Résumé IA — best effort : en cas d'échec on garde le score sans résumé.
  let aiSummary: string | null = null;
  let studyPlan: Prisma.InputJsonValue | typeof Prisma.JsonNull = Prisma.JsonNull;
  try {
    const perTechno = scoreBreakdown.map((b) => {
      const qs = graded.filter((g) => g.q.technoSlug === b.technoSlug);
      const correct = qs.filter((g) => (g.ratio ?? 0) >= 0.6).length;
      return {
        technoSlug: b.technoSlug,
        scorePercent: b.score,
        details: `${String(correct)}/${String(qs.length)} questions réussies`,
      };
    });
    const prompt = buildSummaryPrompt({
      language: attempt.test.language,
      perTechno,
      weakTopics,
    });
    const result = await callLlmLogged<SummaryOutput>(
      client,
      {
        purpose: "SUMMARY",
        model: modelForPurpose("SUMMARY"),
        system: prompt.system,
        user: prompt.user,
        schema: summaryOutputSchema,
        maxTokens: LLM_LIMITS.MAX_TOKENS.SUMMARY,
        temperature: LLM_LIMITS.TEMPERATURE.SUMMARY,
      },
      { ...ctx, testId: attempt.testId },
    );
    aiSummary = result.data.summary;
    studyPlan = toJson(result.data.studyPlan);
  } catch (err) {
    logger.error({ err, attemptId }, "attempt_summary_failed");
  }

  await prisma.attempt.update({
    where: { id: attemptId },
    data: {
      status: "GRADED",
      scorePercent,
      scoreBreakdown: toJson(scoreBreakdown),
      aiSummary,
      studyPlan,
      weakTopics: toJson(weakTopics),
    },
  });
  logger.info({ attemptId, scorePercent }, "attempt_graded");

  // Gamification : XP + badges (idempotent, ne doit jamais casser le grading).
  try {
    await awardAttemptXp(
      attemptId,
      graded.map((g) => ({ ratio: g.ratio, technoSlug: g.q.technoSlug })),
    );
    await recordRankTrialPass(attemptId).catch((err: unknown) => {
      logger.error({ err, attemptId }, "rank_trial_pass_failed");
    });
  } catch (err) {
    logger.error({ err, attemptId }, "xp_award_unexpected_error");
  }
}
