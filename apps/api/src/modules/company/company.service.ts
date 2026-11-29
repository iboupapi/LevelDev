import { createHash, randomBytes, randomInt } from "node:crypto";
import { Prisma } from "@prisma/client";
import type { CreateTestInput, SaveAnswerInput } from "@leveldev/shared";
import { prisma } from "../../common/prisma.js";
import { AppError } from "../../common/AppError.js";
import { logger } from "../../common/logger.js";
import { enqueueGeneration } from "../llm/generation.queue.js";
import { runTestGeneration } from "../tests/generation.service.js";
import { getLlmClient } from "../llm/llm.factory.js";
import { callLlmLogged } from "../llm/llm.calls.js";
import { generateQuestions, type GenerateJsonFn } from "../tests/question-generator.js";
import type { GenerationOutput } from "@leveldev/shared";
import { LLM_LIMITS } from "@leveldev/shared";
import { gradeAttempt } from "../attempts/grading.service.js";
import { assertLlmDailyCap } from "../tests/tests.service.js";
import type { QuestionSpec, TechAllocation } from "../llm/prompts/generate.js";

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function newPublicToken(): string {
  return randomBytes(16).toString("hex"); // 32 caractères
}

async function getOwnedCompanyTest(ownerId: string, testId: string) {
  const test = await prisma.test.findUnique({ where: { id: testId } });
  if (test?.kind !== "COMPANY" || test.ownerId !== ownerId || test.archivedAt) {
    throw AppError.notFound("Test not found");
  }
  return test;
}

function assertEditable(test: { isPublished: boolean }): void {
  if (test.isPublished) throw AppError.conflict("test_published_locked");
}

// ---------- Côté recruteur ----------

export async function createCompanyTest(ownerId: string, input: CreateTestInput) {
  if (input.kind !== "COMPANY") throw AppError.badRequest("kind_must_be_company");
  await assertLlmDailyCap();

  // Organisation paresseuse : une par propriétaire.
  const organization = await prisma.organization.upsert({
    where: { ownerId },
    create: { ownerId, name: `Org ${ownerId.slice(0, 8)}` },
    update: {},
  });

  const test = await prisma.test.create({
    data: {
      kind: "COMPANY",
      ownerId,
      organizationId: organization.id,
      title: input.title ?? null,
      language: input.language,
      level: input.level,
      technologies: input.technologies,
      extraInstructions: input.extraInstructions ?? null,
      questionCount: input.questionCount,
      durationMinutes: input.durationMinutes,
      questionTypes: input.questionTypes,
      shuffleQuestions: input.shuffleQuestions,
      maxAttemptsPerEmail: input.maxAttemptsPerEmail,
      showResultToCandidate: input.showResultToCandidate,
      expiresAt: input.expiresAt ?? null,
    },
  });

  void enqueueGeneration(() => runTestGeneration({ testId: test.id, ownerId, input })).catch(
    (err: unknown) => {
      logger.error({ err, testId: test.id }, "company_generation_enqueue_failed");
    },
  );
  return { testId: test.id };
}

export interface CompanyTestListItem {
  id: string;
  title: string;
  status: string;
  isPublished: boolean;
  expired: boolean;
  questionCount: number;
  candidateCount: number;
  hasPublicToken: boolean;
  expiresAt: string | null;
  createdAt: string;
}

export async function listCompanyTests(ownerId: string): Promise<CompanyTestListItem[]> {
  const tests = await prisma.test.findMany({
    where: { ownerId, kind: "COMPANY", archivedAt: null },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { _count: { select: { attempts: true } } },
  });
  const now = new Date();
  return tests.map((t) => ({
    id: t.id,
    title: t.title ?? "Test",
    status: t.status,
    isPublished: t.isPublished,
    expired: t.expiresAt !== null && t.expiresAt < now,
    questionCount: t.questionCount,
    candidateCount: t._count.attempts,
    hasPublicToken: t.publicToken !== null,
    expiresAt: t.expiresAt?.toISOString() ?? null,
    createdAt: t.createdAt.toISOString(),
  }));
}

export async function getCompanyTestDetail(ownerId: string, testId: string) {
  const t = await getOwnedCompanyTest(ownerId, testId);
  return {
    id: t.id,
    title: t.title ?? "Test",
    status: t.status,
    isPublished: t.isPublished,
    publicToken: t.publicToken,
    expiresAt: t.expiresAt?.toISOString() ?? null,
    showResultToCandidate: t.showResultToCandidate,
    maxAttemptsPerEmail: t.maxAttemptsPerEmail,
    questionCount: t.questionCount,
    durationMinutes: t.durationMinutes,
    level: t.level,
    language: t.language,
  };
}

export async function listReviewQuestions(ownerId: string, testId: string) {
  const test = await getOwnedCompanyTest(ownerId, testId);
  assertEditable(test);
  const questions = await prisma.testQuestion.findMany({
    where: { testId },
    orderBy: { position: "asc" },
  });
  return questions.map((q) => ({
    id: q.id,
    position: q.position,
    type: q.type,
    technoSlug: q.technoSlug,
    difficulty: q.difficulty,
    prompt: q.prompt,
    codeSnippet: q.codeSnippet,
    codeLanguage: q.codeLanguage,
    options: q.options,
    correctOptionIds: q.correctOptionIds,
    rubric: q.rubric,
    referenceAnswer: q.referenceAnswer,
    explanation: q.explanation,
    points: q.points,
  }));
}

export async function deleteQuestion(ownerId: string, testId: string, questionId: string) {
  const test = await getOwnedCompanyTest(ownerId, testId);
  assertEditable(test);
  const q = await prisma.testQuestion.findFirst({ where: { id: questionId, testId } });
  if (!q) throw AppError.notFound("Question not found");
  await prisma.testQuestion.delete({ where: { id: questionId } });
  await prisma.test.update({
    where: { id: testId },
    data: { questionCount: { decrement: 1 } },
  });
}

/** Régénère une question via le LLM (même pipeline, lot d'une spec). */
export async function regenerateQuestion(ownerId: string, testId: string, questionId: string) {
  const test = await getOwnedCompanyTest(ownerId, testId);
  assertEditable(test);
  const old = await prisma.testQuestion.findFirst({ where: { id: questionId, testId } });
  if (!old) throw AppError.notFound("Question not found");

  const technologies = test.technologies as { slug: string; label: string; weight: number }[];
  const tech = technologies.find((t) => t.slug === old.technoSlug);
  const spec: QuestionSpec = {
    technoSlug: old.technoSlug,
    type: old.type,
    targetDifficulty: old.difficulty,
  };
  const allocations: TechAllocation[] = tech
    ? [{ slug: tech.slug, label: tech.label, count: 1 }]
    : [{ slug: old.technoSlug, label: old.technoSlug, count: 1 }];

  const llm = getLlmClient();
  const callLlm: GenerateJsonFn<GenerationOutput> = (opts) =>
    callLlmLogged(llm, opts, {
      testId,
      attemptId: undefined,
      promptVersion: LLM_LIMITS.PROMPT_VERSION,
    });
  const { questions } = await generateQuestions({
    llm,
    specs: [spec],
    technologies: allocations,
    language: test.language,
    level: test.level,
    extraInstructions: test.extraInstructions ?? undefined,
    callLlm,
  });
  const q = questions[0];
  if (!q) throw AppError.conflict("regeneration_failed");

  await prisma.$transaction(async (tx) => {
    await tx.testQuestion.delete({ where: { id: questionId } });
    await tx.testQuestion.create({
      data: {
        testId,
        position: old.position,
        type: q.type,
        technoSlug: q.technoSlug,
        difficulty: q.difficulty,
        prompt: q.prompt,
        codeSnippet: q.codeSnippet ?? null,
        codeLanguage: q.codeLanguage ?? null,
        options: q.options === undefined ? Prisma.JsonNull : (q.options as Prisma.InputJsonValue),
        correctOptionIds:
          q.correctOptionIds === undefined
            ? Prisma.JsonNull
            : (q.correctOptionIds as Prisma.InputJsonValue),
        rubric: q.rubric === undefined ? Prisma.JsonNull : (q.rubric as Prisma.InputJsonValue),
        referenceAnswer: q.referenceAnswer ?? null,
        explanation: q.explanation,
        points: old.points,
      },
    });
  });
}

export async function publishTest(ownerId: string, testId: string) {
  const test = await getOwnedCompanyTest(ownerId, testId);
  assertEditable(test);
  if (test.status !== "READY") throw AppError.conflict("test_not_ready");
  const count = await prisma.testQuestion.count({ where: { testId } });
  if (count === 0) throw AppError.conflict("test_empty");
  await prisma.test.update({
    where: { id: testId },
    data: { isPublished: true, publicToken: newPublicToken() },
  });
}

export async function regeneratePublicToken(ownerId: string, testId: string) {
  const test = await getOwnedCompanyTest(ownerId, testId);
  if (!test.isPublished) throw AppError.conflict("test_not_published");
  await prisma.test.update({
    where: { id: testId },
    data: { publicToken: newPublicToken() },
  });
}

export async function disablePublicLink(ownerId: string, testId: string) {
  const test = await getOwnedCompanyTest(ownerId, testId);
  if (!test.isPublished) throw AppError.conflict("test_not_published");
  await prisma.test.update({
    where: { id: testId },
    data: { publicToken: null },
  });
}

export async function updatePublicLink(
  ownerId: string,
  testId: string,
  input: { expiresAt?: string | null; showResultToCandidate?: boolean },
) {
  const test = await getOwnedCompanyTest(ownerId, testId);
  if (!test.isPublished) throw AppError.conflict("test_not_published");
  const data: Prisma.TestUpdateInput = {};
  if (input.expiresAt !== undefined) {
    data.expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;
  }
  if (input.showResultToCandidate !== undefined) {
    data.showResultToCandidate = input.showResultToCandidate;
  }
  await prisma.test.update({ where: { id: testId }, data });
}

// ---------- Côté recruteur : résultats ----------

export async function listTestResults(ownerId: string, testId: string) {
  await getOwnedCompanyTest(ownerId, testId);
  const attempts = await prisma.attempt.findMany({
    where: { testId },
    orderBy: [{ scorePercent: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
    select: {
      id: true,
      candidateName: true,
      candidateEmail: true,
      status: true,
      scorePercent: true,
      startedAt: true,
      submittedAt: true,
      createdAt: true,
    },
  });
  return attempts;
}

export async function getAttemptDetail(ownerId: string, attemptId: string) {
  const attempt = await prisma.attempt.findUnique({
    where: { id: attemptId },
    include: { test: true },
  });
  if (attempt?.test.kind !== "COMPANY" || attempt.test.ownerId !== ownerId) {
    throw AppError.notFound("Attempt not found");
  }
  const answers = await prisma.answer.findMany({
    where: { attemptId },
    include: { question: true },
  });
  return {
    id: attempt.id,
    candidateName: attempt.candidateName,
    candidateEmail: attempt.candidateEmail,
    status: attempt.status,
    scorePercent: attempt.scorePercent,
    scoreBreakdown: attempt.scoreBreakdown,
    aiSummary: attempt.aiSummary,
    studyPlan: attempt.studyPlan,
    weakTopics: attempt.weakTopics,
    startedAt: attempt.startedAt,
    submittedAt: attempt.submittedAt,
    answers: answers.map((a) => ({
      questionId: a.questionId,
      prompt: a.question.prompt,
      type: a.question.type,
      technoSlug: a.question.technoSlug,
      options: a.question.options,
      correctOptionIds: a.question.correctOptionIds,
      referenceAnswer: a.question.referenceAnswer,
      rubric: a.question.rubric,
      explanation: a.question.explanation,
      selectedOptionIds: a.selectedOptionIds,
      textAnswer: a.textAnswer,
      scoreRatio: a.scoreRatio,
      feedback: a.feedback,
      gradedBy: a.gradedBy,
    })),
  };
}

export async function exportResultsCsv(ownerId: string, testId: string): Promise<string> {
  const test = await getOwnedCompanyTest(ownerId, testId);
  const attempts = await prisma.attempt.findMany({
    where: { testId },
    orderBy: { scorePercent: { sort: "desc", nulls: "last" } },
  });
  const isFr = test.language !== "en";
  const header = isFr
    ? "nom;email;statut;score_pourcent;debut;fin"
    : "name;email;status;score_percent;started_at;submitted_at";
  const statusLabel = (s: string) =>
    isFr
      ? ({
          IN_PROGRESS: "en cours",
          SUBMITTED: "envoyé",
          GRADING: "correction",
          GRADED: "corrigé",
          EXPIRED: "expiré",
        }[s] ?? s)
      : s;
  const rows = attempts.map((a) =>
    [
      a.candidateName,
      a.candidateEmail,
      statusLabel(a.status),
      a.scorePercent === null ? "" : String(a.scorePercent).replace(".", ","),
      a.startedAt.toISOString(),
      a.submittedAt?.toISOString() ?? "",
    ]
      .map(csvCell)
      .join(";"),
  );
  const title = test.title ?? testId;
  // BOM UTF-8 pour qu'Excel affiche correctement les accents.
  return `\uFEFF# ${csvCell(title)}\n${header}\n${rows.join("\n")}\n`;
}

function csvCell(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

// ---------- Côté public (candidat anonyme) ----------

async function getTestByPublicToken(token: string) {
  const test = await prisma.test.findUnique({ where: { publicToken: token } });
  if (
    !test ||
    !test.isPublished ||
    test.status !== "READY" ||
    test.publicToken === null ||
    (test.expiresAt !== null && test.expiresAt < new Date())
  ) {
    throw AppError.notFound("Test not found");
  }
  return test;
}

export async function getPublicTestInfo(token: string) {
  const test = await getTestByPublicToken(token);
  return {
    title: test.title ?? "Test LevelDev",
    language: test.language,
    level: test.level,
    durationMinutes: test.durationMinutes,
    questionCount: test.questionCount,
    expiresAt: test.expiresAt?.toISOString() ?? null,
  };
}

export async function startPublicAttempt(
  token: string,
  input: { name: string; email: string; consent: boolean },
) {
  if (!input.consent) throw AppError.badRequest("consent_required");
  const test = await getTestByPublicToken(token);

  // Un passage par email (maxAttemptsPerEmail).
  const prior = await prisma.attempt.count({
    where: { testId: test.id, candidateEmail: input.email.toLowerCase() },
  });
  if (prior >= test.maxAttemptsPerEmail) {
    throw AppError.conflict("attempt_already_used");
  }

  const attemptToken = randomBytes(32).toString("hex");
  const attempt = await prisma.attempt.create({
    data: {
      testId: test.id,
      userId: null,
      candidateName: input.name,
      candidateEmail: input.email.toLowerCase(),
      tokenHash: sha256(attemptToken),
      orderSeed: randomInt(0, 2 ** 31),
      deadlineAt: new Date(Date.now() + test.durationMinutes * 60_000),
    },
  });
  // Le token brut n'est retourné qu'ici, une seule fois.
  return { attemptId: attempt.id, attemptToken, deadlineAt: attempt.deadlineAt };
}

/** Authentifie une tentative anonyme via son attempt_token (Bearer). */
export async function getAttemptByToken(token: string) {
  const attempt = await prisma.attempt.findUnique({
    where: { tokenHash: sha256(token) },
    include: { test: true },
  });
  if (attempt?.userId !== null) throw AppError.unauthorized("Invalid attempt token");
  return attempt;
}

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

function toPublicQuestion(q: {
  id: string;
  position: number;
  type: string;
  technoSlug: string;
  difficulty: number;
  prompt: string;
  codeSnippet: string | null;
  codeLanguage: string | null;
  options: Prisma.JsonValue;
  points: number;
}) {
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

export async function getPublicAttempt(token: string) {
  const attempt = await getAttemptByToken(token);
  if (attempt.status === "IN_PROGRESS" && attempt.deadlineAt < new Date()) {
    await prisma.attempt.update({ where: { id: attempt.id }, data: { status: "EXPIRED" } });
    return { status: "EXPIRED" as const };
  }
  const questions = await prisma.testQuestion.findMany({
    where: { testId: attempt.testId },
    orderBy: { position: "asc" },
  });
  const ordered = attempt.test.shuffleQuestions
    ? shuffled(questions, attempt.orderSeed)
    : questions;
  const answers = await prisma.answer.findMany({ where: { attemptId: attempt.id } });
  const answersMap: Record<string, { selectedOptionIds: string[]; textAnswer: string | null }> = {};
  for (const a of answers) {
    answersMap[a.questionId] = {
      selectedOptionIds: Array.isArray(a.selectedOptionIds)
        ? (a.selectedOptionIds as string[])
        : [],
      textAnswer: a.textAnswer,
    };
  }
  return {
    status: attempt.status,
    deadlineAt: attempt.deadlineAt.toISOString(),
    test: {
      title: attempt.test.title ?? "Test LevelDev",
      language: attempt.test.language,
      level: attempt.test.level,
      durationMinutes: attempt.test.durationMinutes,
    },
    questions: ordered.map(toPublicQuestion),
    answers: answersMap,
  };
}

export async function savePublicAnswer(
  token: string,
  questionId: string,
  input: SaveAnswerInput,
): Promise<void> {
  const attempt = await getAttemptByToken(token);
  if (attempt.status !== "IN_PROGRESS") throw AppError.conflict("attempt_closed");
  const question = await prisma.testQuestion.findFirst({
    where: { id: questionId, testId: attempt.testId },
  });
  if (!question) throw AppError.notFound("Question not found");
  await prisma.answer.upsert({
    where: { attemptId_questionId: { attemptId: attempt.id, questionId } },
    create: {
      attemptId: attempt.id,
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

export async function submitPublicAttempt(token: string) {
  const attempt = await getAttemptByToken(token);
  if (attempt.status === "EXPIRED") throw AppError.conflict("attempt_expired");
  if (attempt.status !== "IN_PROGRESS" && attempt.status !== "SUBMITTED") {
    throw AppError.conflict("attempt_closed");
  }
  if (attempt.status === "IN_PROGRESS") {
    const { count } = await prisma.attempt.updateMany({
      where: { id: attempt.id, status: "IN_PROGRESS" },
      data: { status: "SUBMITTED", submittedAt: new Date() },
    });
    if (count === 1) {
      void gradeAttempt(attempt.id).catch((err: unknown) => {
        logger.error({ err, attemptId: attempt.id }, "public_grade_failed");
      });
    }
  }
  return { status: "SUBMITTED" };
}

/** Résultat candidat : uniquement si le recruteur l'a autorisé. */
export async function getPublicResult(token: string) {
  const attempt = await getAttemptByToken(token);
  if (
    attempt.status === "IN_PROGRESS" ||
    attempt.status === "SUBMITTED" ||
    attempt.status === "GRADING"
  ) {
    return { status: attempt.status };
  }
  if (attempt.status === "EXPIRED") return { status: "EXPIRED" };
  if (!attempt.test.showResultToCandidate) {
    return { status: "HIDDEN" };
  }
  return {
    status: "GRADED" as const,
    scorePercent: attempt.scorePercent,
    aiSummary: attempt.aiSummary,
  };
}
