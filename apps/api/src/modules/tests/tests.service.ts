import type { CreateTestInput, TestDto } from "@leveldev/shared";
import type { Test } from "@prisma/client";
import { prisma } from "../../common/prisma.js";
import { getEnv } from "../../config/env.js";
import { AppError } from "../../common/AppError.js";
import { logger } from "../../common/logger.js";
import { enqueueGeneration, generationQueueStatus } from "../llm/generation.queue.js";
import { runTestGeneration } from "./generation.service.js";
import { testsRepository } from "./tests.repository.js";

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Plafond global d'appels LLM/jour : au-delà, message clair sans crash. */
export async function assertLlmDailyCap(): Promise<void> {
  const cap = getEnv().LLM_DAILY_CALL_CAP;
  if (cap <= 0) return;
  const callsToday = await prisma.llmCall.count({
    where: { createdAt: { gte: startOfToday() } },
  });
  if (callsToday >= cap) {
    throw AppError.quotaExceeded("service_sature_reessaie_demain");
  }
}

export async function createPracticeTest(
  ownerId: string,
  input: CreateTestInput,
  opts?: { sourceAttemptId?: string },
): Promise<Test> {
  if (input.kind !== "PRACTICE") {
    throw AppError.badRequest("kind_company_not_available_yet");
  }
  await assertLlmDailyCap();

  // Quota journalier : les tests FAILED ne consomment pas de quota.
  const usedToday = await prisma.test.count({
    where: {
      ownerId,
      createdAt: { gte: startOfToday() },
      status: { not: "FAILED" },
    },
  });
  if (usedToday >= getEnv().QUOTA_PRACTICE_PER_DAY) {
    throw AppError.quotaExceeded("daily_practice_quota_exceeded");
  }

  const test = await testsRepository.create({
    kind: "PRACTICE",
    ownerId,
    title: input.title ?? null,
    language: input.language,
    level: input.level,
    technologies: input.technologies,
    extraInstructions: input.extraInstructions ?? null,
    questionCount: input.questionCount,
    durationMinutes: input.durationMinutes,
    questionTypes: input.questionTypes,
    shuffleQuestions: input.shuffleQuestions,
    sourceAttemptId: opts?.sourceAttemptId ?? null,
  });

  void enqueueGeneration(() => runTestGeneration({ testId: test.id, ownerId, input })).catch(
    (err: unknown) => {
      logger.error({ err, testId: test.id }, "generation_enqueue_failed");
    },
  );

  return test;
}

export async function retryGeneration(ownerId: string, testId: string): Promise<Test> {
  const test = await testsRepository.findById(testId);
  if (test?.ownerId !== ownerId || test.archivedAt) {
    throw AppError.notFound("Test not found");
  }
  if (test.status !== "FAILED") {
    throw AppError.conflict("test_not_failed");
  }
  const updated = await testsRepository.resetForRetry(testId);
  const input = buildInputFromTest(updated);
  void enqueueGeneration(() => runTestGeneration({ testId, ownerId, input })).catch(
    (err: unknown) => {
      logger.error({ err, testId }, "generation_retry_enqueue_failed");
    },
  );
  return updated;
}

function buildInputFromTest(test: Test): CreateTestInput {
  return {
    kind: "PRACTICE",
    title: test.title ?? undefined,
    language: test.language,
    level: test.level,
    technologies: test.technologies as unknown as CreateTestInput["technologies"],
    questionCount: test.questionCount,
    durationMinutes: test.durationMinutes,
    questionTypes: test.questionTypes as unknown as CreateTestInput["questionTypes"],
    extraInstructions: test.extraInstructions ?? undefined,
    shuffleQuestions: test.shuffleQuestions,
    maxAttemptsPerEmail: test.maxAttemptsPerEmail,
    showResultToCandidate: test.showResultToCandidate,
  };
}

export async function getOwnedTest(ownerId: string, testId: string): Promise<Test> {
  const test = await testsRepository.findById(testId);
  if (test?.ownerId !== ownerId || test.archivedAt) {
    throw AppError.notFound("Test not found");
  }
  return test;
}

export async function listMyTests(ownerId: string): Promise<TestDto[]> {
  const tests = await prisma.test.findMany({
    where: { ownerId, archivedAt: null },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  const testIds = tests.map((t) => t.id);
  const bestScores = await prisma.attempt.groupBy({
    by: ["testId"],
    where: { userId: ownerId, testId: { in: testIds }, status: "GRADED" },
    _max: { scorePercent: true },
  });
  const scoreMap = new Map(bestScores.map((s) => [s.testId, s._max.scorePercent]));
  const queue = generationQueueStatus();

  return tests.map((t) => ({
    id: t.id,
    kind: t.kind,
    title: t.title ?? defaultTitle(t),
    language: t.language,
    level: t.level,
    status: t.status,
    questionCount: t.questionCount,
    durationMinutes: t.durationMinutes,
    technologies: (t.technologies as { slug: string; label: string; weight: number }[]).map(
      (x) => ({ slug: x.slug, label: x.label, weight: x.weight }),
    ),
    queueDepth: t.status === "GENERATING" ? queue.waiting : 0,
    myBestScore: scoreMap.get(t.id) ?? null,
    createdAt: t.createdAt.toISOString(),
  }));
}

export async function getTestDto(ownerId: string, testId: string): Promise<TestDto> {
  const t = await getOwnedTest(ownerId, testId);
  const best = await prisma.attempt.findFirst({
    where: { userId: ownerId, testId, status: "GRADED", scorePercent: { not: null } },
    orderBy: { scorePercent: "desc" },
    select: { scorePercent: true },
  });
  const queue = generationQueueStatus();
  return {
    id: t.id,
    kind: t.kind,
    title: t.title ?? defaultTitle(t),
    language: t.language,
    level: t.level,
    status: t.status,
    questionCount: t.questionCount,
    durationMinutes: t.durationMinutes,
    technologies: (t.technologies as { slug: string; label: string; weight: number }[]).map(
      (x) => ({ slug: x.slug, label: x.label, weight: x.weight }),
    ),
    queueDepth: t.status === "GENERATING" ? queue.waiting : 0,
    myBestScore: best?.scorePercent ?? null,
    createdAt: t.createdAt.toISOString(),
  };
}

function defaultTitle(t: Test): string {
  const techs = (t.technologies as { label?: string }[])
    .map((x) => x.label)
    .filter(Boolean)
    .slice(0, 3)
    .join(", ");
  return techs ? `Test ${techs}` : "Test LevelDev";
}
