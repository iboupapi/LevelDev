import { createHash, randomBytes, randomInt } from "node:crypto";
import type {
  AttemptDto,
  AttemptListItemDto,
  AttemptResultDto,
  AttemptResultQuestionDto,
  AttemptQuestionDto,
  SaveAnswerInput,
} from "@leveldev/shared";
import { prisma } from "../../common/prisma.js";
import { AppError } from "../../common/AppError.js";
import { logger } from "../../common/logger.js";
import type { Attempt, Test, TestQuestion } from "@prisma/client";
import { gradeAttempt } from "./grading.service.js";
import { reportsRepository } from "../reports/reports.repository.js";
import { XP_PENALTY_EXPIRED_ATTEMPT } from "../gamification/gamification.service.js";

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

/** PRNG déterministe pour l'ordre des questions (seed stocké sur la tentative). */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: T[], seed: number): T[] {
  const rand = mulberry32(seed);
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const a = arr[i];
    const b = arr[j];
    if (a !== undefined && b !== undefined) {
      arr[i] = b;
      arr[j] = a;
    }
  }
  return arr;
}

async function getOwnedAttempt(userId: string, attemptId: string) {
  const attempt = await prisma.attempt.findUnique({
    where: { id: attemptId },
    include: { test: true },
  });
  if (attempt?.userId !== userId) {
    throw AppError.notFound("Attempt not found");
  }
  return attempt;
}

async function expireIfNeeded(
  attempt: Attempt & { test: Test },
): Promise<Attempt & { test: Test }> {
  if (attempt.status !== "IN_PROGRESS" || attempt.deadlineAt >= new Date()) {
    return attempt;
  }
  // Transition atomique : une seule expiration → une seule pénalité XP.
  const { count } = await prisma.attempt.updateMany({
    where: { id: attempt.id, status: "IN_PROGRESS" },
    data: { status: "EXPIRED" },
  });
  if (count === 1) {
    // Abandon = pénalité d'XP (une seule fois, le temps est écoulé).
    if (attempt.userId) {
      await prisma.xpEvent
        .create({
          data: {
            userId: attempt.userId,
            attemptId: attempt.id,
            xpEarned: -XP_PENALTY_EXPIRED_ATTEMPT,
          },
        })
        .catch((err: unknown) => {
          logger.error({ err, attemptId: attempt.id }, "expiry_xp_penalty_failed");
        });
    }
    return { ...attempt, status: "EXPIRED" };
  }
  return { ...attempt, status: "EXPIRED" };
}

/** Perte de concentration signalée pendant la tentative (onglet perdu, etc.). */
export async function reportFocusLoss(userId: string, attemptId: string): Promise<void> {
  const attempt = await prisma.attempt.findUnique({ where: { id: attemptId } });
  if (attempt?.userId !== userId || attempt.status !== "IN_PROGRESS") {
    throw AppError.conflict("attempt_closed");
  }
  await prisma.attempt.update({
    where: { id: attemptId },
    data: { focusLossCount: { increment: 1 } },
  });
}

export async function startAttempt(userId: string, testId: string) {
  const test = await prisma.test.findUnique({ where: { id: testId } });
  if (test?.ownerId !== userId || test.archivedAt) {
    throw AppError.notFound("Test not found");
  }
  if (test.status !== "READY") {
    throw AppError.conflict("test_not_ready");
  }

  // Épreuve de passage : une tentative par fenêtre de cooldown.
  if (test.trialRank !== null) {
    const { RANK_TRIALS } = await import("@leveldev/shared");
    const def = RANK_TRIALS[test.trialRank];
    if (def) {
      const since = new Date(Date.now() - def.cooldownDays * 24 * 60 * 60 * 1000);
      const recent = await prisma.attempt.findFirst({
        where: {
          userId,
          createdAt: { gte: since },
          test: { trialRank: test.trialRank },
        },
        select: { id: true },
      });
      if (recent) {
        throw AppError.conflict("trial_cooldown");
      }
    }
  }

  // Reprendre une tentative en cours si elle existe et n'est pas expirée.
  const existing = await prisma.attempt.findFirst({
    where: { testId, userId, status: "IN_PROGRESS" },
    orderBy: { createdAt: "desc" },
  });
  if (existing && existing.deadlineAt > new Date()) {
    return { attemptId: existing.id, deadlineAt: existing.deadlineAt, resumed: true };
  }

  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { name: true, email: true },
  });
  const token = randomBytes(32).toString("hex");
  const deadlineAt = new Date(Date.now() + test.durationMinutes * 60_000);
  const attempt = await prisma.attempt.create({
    data: {
      testId,
      userId,
      candidateName: user.name,
      candidateEmail: user.email,
      tokenHash: sha256(token),
      orderSeed: randomInt(0, 2 ** 31),
      deadlineAt,
    },
  });
  return { attemptId: attempt.id, deadlineAt, resumed: false };
}

export async function getAttemptDto(userId: string, attemptId: string): Promise<AttemptDto> {
  const attempt = await expireIfNeeded(await getOwnedAttempt(userId, attemptId));
  const questions = await prisma.testQuestion.findMany({
    where: { testId: attempt.testId },
    orderBy: { position: "asc" },
  });
  const ordered = attempt.test.shuffleQuestions
    ? shuffled(questions, attempt.orderSeed)
    : questions;
  const answers = await prisma.answer.findMany({ where: { attemptId } });
  const answersMap: AttemptDto["answers"] = {};
  for (const a of answers) {
    answersMap[a.questionId] = {
      selectedOptionIds: Array.isArray(a.selectedOptionIds)
        ? (a.selectedOptionIds as string[])
        : [],
      textAnswer: a.textAnswer,
    };
  }
  return {
    id: attempt.id,
    status: attempt.status,
    deadlineAt: attempt.deadlineAt.toISOString(),
    test: {
      id: attempt.test.id,
      title: attempt.test.title ?? "Test LevelDev",
      language: attempt.test.language,
      level: attempt.test.level,
    },
    questions: ordered.map(toQuestionDto),
    answers: answersMap,
  };
}

function toQuestionDto(q: TestQuestion): AttemptQuestionDto {
  return {
    id: q.id,
    position: q.position,
    type: q.type,
    technoSlug: q.technoSlug,
    difficulty: q.difficulty,
    prompt: q.prompt,
    codeSnippet: q.codeSnippet,
    codeLanguage: q.codeLanguage,
    options: Array.isArray(q.options)
      ? (q.options as { id: string; text: string }[]).map((o) => ({ id: o.id, text: o.text }))
      : [],
    points: q.points,
  };
}

export async function saveAnswer(
  userId: string,
  attemptId: string,
  questionId: string,
  input: SaveAnswerInput,
): Promise<void> {
  const attempt = await expireIfNeeded(await getOwnedAttempt(userId, attemptId));
  if (attempt.status !== "IN_PROGRESS") {
    throw AppError.conflict("attempt_closed");
  }
  const question = await prisma.testQuestion.findFirst({
    where: { id: questionId, testId: attempt.testId },
  });
  if (!question) throw AppError.notFound("Question not found");

  await prisma.answer.upsert({
    where: { attemptId_questionId: { attemptId, questionId } },
    create: {
      attemptId,
      questionId,
      selectedOptionIds: input.selectedOptionIds ?? [],
      textAnswer: input.textAnswer ?? null,
    },
    update: {
      selectedOptionIds: input.selectedOptionIds ?? [],
      textAnswer: input.textAnswer ?? null,
    },
  });
}

export async function submitAttempt(userId: string, attemptId: string) {
  const attempt = await expireIfNeeded(await getOwnedAttempt(userId, attemptId));
  if (attempt.status === "EXPIRED") {
    throw AppError.conflict("attempt_expired");
  }
  if (attempt.status !== "IN_PROGRESS" && attempt.status !== "SUBMITTED") {
    throw AppError.conflict("attempt_closed");
  }
  if (attempt.status === "IN_PROGRESS") {
    // Transition atomique : un seul submit déclenche la correction.
    const { count } = await prisma.attempt.updateMany({
      where: { id: attemptId, status: "IN_PROGRESS" },
      data: { status: "SUBMITTED", submittedAt: new Date() },
    });
    if (count === 1) {
      void gradeAttempt(attemptId).catch((err: unknown) => {
        logger.error({ err, attemptId }, "grade_attempt_failed");
      });
    }
  }
  return { status: "SUBMITTED" };
}

export async function getResultDto(
  userId: string,
  attemptId: string,
): Promise<AttemptResultDto | { status: string }> {
  const attempt = await getOwnedAttempt(userId, attemptId);
  if (attempt.status === "IN_PROGRESS") {
    const live = await expireIfNeeded(attempt);
    return { status: live.status };
  }
  if (attempt.status === "SUBMITTED" || attempt.status === "GRADING") {
    return { status: attempt.status };
  }
  if (attempt.status === "EXPIRED") {
    return { status: "EXPIRED" };
  }

  const questions = await prisma.testQuestion.findMany({
    where: { testId: attempt.testId },
    orderBy: { position: "asc" },
  });
  const ordered = attempt.test.shuffleQuestions
    ? shuffled(questions, attempt.orderSeed)
    : questions;
  const answers = await prisma.answer.findMany({ where: { attemptId } });
  const answersByQ = new Map(answers.map((a) => [a.questionId, a]));
  const reports = await reportsRepository.reportsForQuestions(
    questions.map((q) => q.id),
    userId,
  );

  const resultQuestions: AttemptResultQuestionDto[] = ordered.map((q) => {
    const a = answersByQ.get(q.id);
    return {
      ...toQuestionDto(q),
      correctOptionIds: Array.isArray(q.correctOptionIds) ? (q.correctOptionIds as string[]) : null,
      referenceAnswer: q.referenceAnswer,
      rubric: Array.isArray(q.rubric) ? (q.rubric as { point: string; weight: number }[]) : null,
      yourAnswer: a
        ? {
            selectedOptionIds: Array.isArray(a.selectedOptionIds)
              ? (a.selectedOptionIds as string[])
              : [],
            textAnswer: a.textAnswer,
          }
        : null,
      scoreRatio: a?.scoreRatio ?? null,
      feedback: a?.feedback ?? null,
      gradedBy: a?.gradedBy ?? null,
      myReport: (() => {
        const report = reports.get(q.id);
        return report ? { reason: report.reason, comment: report.comment } : null;
      })(),
    };
  });

  return {
    id: attempt.id,
    status: attempt.status,
    test: {
      id: attempt.test.id,
      title: attempt.test.title ?? "Test LevelDev",
      language: attempt.test.language,
      level: attempt.test.level,
    },
    scorePercent: attempt.scorePercent,
    scoreBreakdown: Array.isArray(attempt.scoreBreakdown)
      ? (attempt.scoreBreakdown as { technoSlug: string; score: number }[])
      : null,
    aiSummary: attempt.aiSummary,
    studyPlan: attempt.studyPlan ?? null,
    weakTopics: attempt.weakTopics ?? null,
    focusLossCount: attempt.focusLossCount,
    xpEarned: attempt.xpEarned,
    xpDetail: (attempt.xpDetail as AttemptResultDto["xpDetail"]) ?? null,
    newBadges: (
      await prisma.userBadge.findMany({
        where: { userId, sourceAttemptId: attemptId },
        select: { badge: true },
      })
    ).map((b) => b.badge),
    questions: resultQuestions,
  };
}

interface WeakTopicEntry {
  technoSlug: string;
  topic: string;
  score: number;
}

/**
 * Retest ciblé : crée un test PRACTICE centré sur les weak_topics de la
 * tentative (même niveau/langue, 5-10 questions), même quota + même file.
 */
export async function createRetest(userId: string, attemptId: string) {
  const attempt = await getOwnedAttempt(userId, attemptId);
  if (attempt.status !== "GRADED") {
    throw AppError.conflict("attempt_not_graded");
  }
  const weakTopics = Array.isArray(attempt.weakTopics)
    ? (attempt.weakTopics as unknown as WeakTopicEntry[])
    : [];
  if (weakTopics.length === 0) {
    throw AppError.conflict("no_weak_topics");
  }

  const slugs = [...new Set(weakTopics.map((w) => w.technoSlug))];
  const techs = await prisma.technology.findMany({
    where: { slug: { in: slugs } },
    select: { slug: true, label: true },
  });
  const labelBySlug = new Map(techs.map((t) => [t.slug, t.label]));
  const technologies = slugs.map((slug) => ({
    slug,
    label: labelBySlug.get(slug) ?? slug,
    weight: 1,
  }));
  if (technologies.length === 0) {
    throw AppError.conflict("no_weak_topics");
  }

  const isFr = attempt.test.language !== "en";
  const focusLines = weakTopics
    .slice(0, 10)
    .map((w) => `- ${w.technoSlug} / ${w.topic} (${String(Math.round(w.score))} %)`)
    .join("\n");
  const extraInstructions = isFr
    ? `Test de remédiation : concentre-toi sur les points faibles suivants.\n${focusLines}`
    : `Remediation test: focus on these weak points.\n${focusLines}`;

  const questionCount = Math.min(10, Math.max(5, weakTopics.length * 2));

  const { createPracticeTest } = await import("../tests/tests.service.js");
  const test = await createPracticeTest(
    userId,
    {
      kind: "PRACTICE",
      title: isFr ? "Remédiation points faibles" : "Weak points retest",
      language: attempt.test.language,
      level: attempt.test.level,
      technologies,
      questionCount,
      durationMinutes: Math.min(60, Math.max(10, questionCount * 2)),
      questionTypes: { mcqSingle: 50, mcqMulti: 20, open: 30 },
      extraInstructions,
      maxAttemptsPerEmail: 1,
      shuffleQuestions: true,
      showResultToCandidate: true,
    },
    { sourceAttemptId: attemptId },
  );

  return { testId: test.id };
}

export async function listMyAttempts(userId: string): Promise<AttemptListItemDto[]> {
  const attempts = await prisma.attempt.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { test: { select: { title: true } } },
  });
  return attempts.map((a) => ({
    id: a.id,
    testId: a.testId,
    testTitle: a.test.title ?? "Test LevelDev",
    status: a.status,
    scorePercent: a.scorePercent,
    createdAt: a.createdAt.toISOString(),
  }));
}
