import type { CreateTestInput, TestDto } from "@leveldev/shared";
import { RANK_TRIALS, RANK_THRESHOLDS, rankForXp } from "@leveldev/shared";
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
  opts?: { sourceAttemptId?: string; trialRank?: number },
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
    title: input.title,
    language: input.language,
    level: input.level,
    technologies: input.technologies,
    extraInstructions: input.extraInstructions ?? null,
    questionCount: input.questionCount,
    durationMinutes: input.durationMinutes,
    questionTypes: input.questionTypes,
    shuffleQuestions: input.shuffleQuestions,
    sourceAttemptId: opts?.sourceAttemptId ?? null,
    trialRank: opts?.trialRank ?? null,
  });

  void enqueueGeneration(() => runTestGeneration({ testId: test.id, ownerId, input })).catch(
    (err: unknown) => {
      logger.error({ err, testId: test.id }, "generation_enqueue_failed");
    },
  );

  return test;
}

/**
 * Crée une épreuve de passage pour un rang (5, 7, 9, 10) : test PRACTICE
 * de 20 questions au niveau requis, même file de génération et quota.
 * Refusé si une tentative a déjà eu lieu dans la fenêtre de cooldown.
 */
export async function createRankTrial(ownerId: string, rank: number): Promise<Test> {
  const def = RANK_TRIALS[rank];
  if (!def) {
    throw AppError.badRequest("invalid_trial_rank");
  }

  // Éligibilité : toutes les épreuves précédentes réussies + seuil d'XP atteint.
  const { passedTrialRanks } = await import("../gamification/gamification.service.js");
  const passed = await passedTrialRanks(ownerId);
  const xpEvents = await prisma.xpEvent.findMany({
    where: { userId: ownerId },
    select: { xpEarned: true },
  });
  const totalXp = xpEvents.reduce((s, e) => s + e.xpEarned, 0);
  for (const g of Object.keys(RANK_TRIALS).map(Number)) {
    if (g < rank && !passed.includes(g)) {
      throw AppError.conflict("previous_trial_required");
    }
  }
  const seuil = RANK_THRESHOLDS[rank - 1] ?? 0;
  if (rankForXp(totalXp) < rank || totalXp < seuil) {
    throw AppError.conflict("trial_xp_required");
  }

  // Cooldown : une tentative par fenêtre (défense en profondeur, startAttempt revérifie).
  const since = new Date(Date.now() - def.cooldownDays * 24 * 60 * 60 * 1000);
  const recent = await prisma.attempt.findFirst({
    where: {
      userId: ownerId,
      createdAt: { gte: since },
      test: { trialRank: rank },
    },
    select: { id: true },
  });
  if (recent) {
    throw AppError.conflict("trial_cooldown");
  }

  // Technologies : top 3 par XP, sinon 3 premières technologies connues.
  const topTechno = await prisma.technoXp.findMany({
    where: { userId: ownerId },
    orderBy: { xp: "desc" },
    take: 3,
    select: { technoSlug: true },
  });
  let slugs = topTechno.map((t) => t.technoSlug);
  if (slugs.length === 0) {
    const techs = await prisma.technology.findMany({
      orderBy: { slug: "asc" },
      take: 3,
      select: { slug: true },
    });
    slugs = techs.map((t) => t.slug);
  }
  if (slugs.length === 0) {
    throw AppError.conflict("no_technologies");
  }
  const labels = await prisma.technology.findMany({
    where: { slug: { in: slugs } },
    select: { slug: true, label: true },
  });
  const labelBySlug = new Map(labels.map((t) => [t.slug, t.label]));
  const technologies = slugs.map((slug) => ({
    slug,
    label: labelBySlug.get(slug) ?? slug,
    weight: 1,
  }));

  const user = await prisma.user.findUniqueOrThrow({
    where: { id: ownerId },
    select: { locale: true },
  });
  const isFr = user.locale !== "en";
  const level = def.level as CreateTestInput["level"];

  return createPracticeTest(
    ownerId,
    {
      kind: "PRACTICE",
      title: isFr ? `Épreuve de rang ${String(rank)}` : `Rank ${String(rank)} trial`,
      language: isFr ? "fr" : "en",
      level,
      technologies,
      questionCount: def.questionCount,
      durationMinutes: Math.ceil(def.questionCount * 1.5),
      questionTypes: { mcqSingle: 70, mcqMulti: 20, open: 10 },
      extraInstructions: isFr
        ? `Épreuve officielle : ${String(def.questionCount)} questions de niveau ${level}. Réussite à ${String(def.passScore)} % minimum.`
        : `Official trial: ${String(def.questionCount)} ${level}-level questions. Pass at ${String(def.passScore)}% minimum.`,
      maxAttemptsPerEmail: 1,
      shuffleQuestions: true,
      showResultToCandidate: true,
    },
    { trialRank: rank },
  );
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
    title: test.title ?? defaultTitle(test),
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
