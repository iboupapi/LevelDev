import { prisma } from "../../common/prisma.js";
import type { ReportReason } from "@prisma/client";

export const reportsRepository = {
  /** Prompts des questions signalées par un utilisateur (anti-reproposition). */
  async reportedPromptsForUser(userId: string): Promise<string[]> {
    const reports = await prisma.questionReport.findMany({
      where: { userId },
      select: { question: { select: { prompt: true } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    return reports.map((r) => r.question.prompt.slice(0, 200));
  },

  async findByQuestionAndUser(questionId: string, userId: string) {
    return prisma.questionReport.findUnique({
      where: { questionId_userId: { questionId, userId } },
    });
  },

  create(input: {
    questionId: string;
    testId: string;
    userId: string;
    reason: ReportReason;
    comment?: string | undefined;
  }) {
    return prisma.questionReport.upsert({
      where: {
        questionId_userId: { questionId: input.questionId, userId: input.userId },
      },
      create: {
        questionId: input.questionId,
        testId: input.testId,
        userId: input.userId,
        reason: input.reason,
        comment: input.comment ?? null,
      },
      update: {
        reason: input.reason,
        comment: input.comment ?? null,
      },
    });
  },

  /** Rapports d'un utilisateur sur les questions d'une liste d'ids. */
  async reportsForQuestions(questionIds: string[], userId: string) {
    const reports = await prisma.questionReport.findMany({
      where: { questionId: { in: questionIds }, userId },
      select: { questionId: true, reason: true, comment: true },
    });
    return new Map(reports.map((r) => [r.questionId, { reason: r.reason, comment: r.comment }]));
  },
};
