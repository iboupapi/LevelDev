import { Prisma } from "@prisma/client";
import type { Test, TestQuestion } from "@prisma/client";
import { prisma } from "../../common/prisma.js";

export interface CreateTestData {
  kind: "PRACTICE" | "COMPANY";
  ownerId: string;
  organizationId?: string | null;
  title?: string | null;
  language: "fr" | "en";
  level: "BEGINNER" | "JUNIOR" | "MID" | "SENIOR" | "LEAD";
  technologies: Prisma.InputJsonValue;
  extraInstructions?: string | null;
  questionCount: number;
  durationMinutes: number;
  questionTypes: Prisma.InputJsonValue;
  sourceAttemptId?: string | null;
  trialRank?: number | null;
  // Champs COMPANY
  isPublished?: boolean;
  expiresAt?: Date | null;
  maxAttemptsPerEmail?: number;
  shuffleQuestions?: boolean;
  showResultToCandidate?: boolean;
}

export const testsRepository = {
  create(data: CreateTestData): Promise<Test> {
    return prisma.test.create({
      data: {
        kind: data.kind,
        ownerId: data.ownerId,
        organizationId: data.organizationId ?? null,
        title: data.title ?? null,
        language: data.language,
        level: data.level,
        technologies: data.technologies,
        extraInstructions: data.extraInstructions ?? null,
        questionCount: data.questionCount,
        durationMinutes: data.durationMinutes,
        questionTypes: data.questionTypes,
        sourceAttemptId: data.sourceAttemptId ?? null,
        trialRank: data.trialRank ?? null,
        isPublished: data.isPublished ?? false,
        expiresAt: data.expiresAt ?? null,
        maxAttemptsPerEmail: data.maxAttemptsPerEmail ?? 1,
        shuffleQuestions: data.shuffleQuestions ?? true,
        showResultToCandidate: data.showResultToCandidate ?? false,
        status: "GENERATING",
      },
    });
  },

  findById(id: string): Promise<Test | null> {
    return prisma.test.findUnique({ where: { id } });
  },

  markReady(
    testId: string,
    generationMeta: Prisma.InputJsonValue,
    questionCount: number,
  ): Promise<Test> {
    return prisma.test.update({
      where: { id: testId },
      data: { status: "READY", generationMeta, questionCount },
    });
  },

  markFailed(testId: string): Promise<Test> {
    return prisma.test.update({
      where: { id: testId },
      data: { status: "FAILED" },
    });
  },

  insertQuestions(
    testId: string,
    questions: {
      type: "MCQ_SINGLE" | "MCQ_MULTI" | "OPEN";
      technoSlug: string;
      difficulty: number;
      prompt: string;
      codeSnippet?: string | null;
      codeLanguage?: string | null;
      options?: Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput | null;
      correctOptionIds?: Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput | null;
      rubric?: Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput | null;
      referenceAnswer?: string | null;
      explanation?: string | null;
      points?: number;
    }[],
  ): Promise<Prisma.BatchPayload> {
    return prisma.testQuestion.createMany({
      data: questions.map((q, i) => ({
        testId,
        position: i + 1,
        type: q.type,
        technoSlug: q.technoSlug,
        difficulty: q.difficulty,
        prompt: q.prompt,
        codeSnippet: q.codeSnippet ?? null,
        codeLanguage: q.codeLanguage ?? null,
        options: q.options ?? Prisma.JsonNull,
        correctOptionIds: q.correctOptionIds ?? Prisma.JsonNull,
        rubric: q.rubric ?? Prisma.JsonNull,
        referenceAnswer: q.referenceAnswer ?? null,
        explanation: q.explanation ?? null,
        points: q.points ?? 10,
      })),
    });
  },

  listQuestions(testId: string): Promise<TestQuestion[]> {
    return prisma.testQuestion.findMany({
      where: { testId },
      orderBy: { position: "asc" },
    });
  },

  listByOwner(ownerId: string, take = 50): Promise<Test[]> {
    return prisma.test.findMany({
      where: { ownerId, archivedAt: null },
      orderBy: { createdAt: "desc" },
      take,
    });
  },

  resetForRetry(testId: string): Promise<Test> {
    return prisma.test.update({
      where: { id: testId },
      data: { status: "GENERATING" },
    });
  },

  archive(testId: string): Promise<Test> {
    return prisma.test.update({
      where: { id: testId },
      data: { archivedAt: new Date() },
    });
  },

  /** 30 derniers prompts courts d'un utilisateur pour une techno (anti-répétition). */
  async recentPromptsForUser(userId: string, technoSlug: string, limit = 30): Promise<string[]> {
    const tests = await prisma.test.findMany({
      where: { ownerId: userId, archivedAt: null },
      select: { id: true },
      orderBy: { createdAt: "desc" },
      take: 10,
    });
    if (tests.length === 0) return [];
    const questions = await prisma.testQuestion.findMany({
      where: {
        testId: { in: tests.map((t: { id: string }) => t.id) },
        technoSlug,
      },
      select: { prompt: true },
      orderBy: { createdAt: "desc" },
      take: limit,
    });
    return questions.map((q: { prompt: string }) => q.prompt.slice(0, 200));
  },
};
