import { z } from "zod";

export const ReportReason = {
  WRONG_ANSWER: "WRONG_ANSWER",
  AMBIGUOUS: "AMBIGUOUS",
  TOO_EASY: "TOO_EASY",
  TOO_HARD: "TOO_HARD",
  BADLY_WRITTEN: "BADLY_WRITTEN",
} as const;
export type ReportReason = (typeof ReportReason)[keyof typeof ReportReason];
export const reportReasonSchema = z.enum([
  ReportReason.WRONG_ANSWER,
  ReportReason.AMBIGUOUS,
  ReportReason.TOO_EASY,
  ReportReason.TOO_HARD,
  ReportReason.BADLY_WRITTEN,
]);

export const createReportSchema = z.object({
  reason: reportReasonSchema,
  comment: z.string().max(1000).optional(),
});
export type CreateReportInput = z.infer<typeof createReportSchema>;

export const feedbackCategorySchema = z.enum(["BUG", "IDEA", "GENERAL"]);
export const createFeedbackSchema = z.object({
  category: feedbackCategorySchema,
  message: z.string().trim().min(10).max(2000),
});
export type CreateFeedbackInput = z.infer<typeof createFeedbackSchema>;

export interface TestTechnologyDto {
  slug: string;
  label: string;
  weight: number;
}

export interface TestDto {
  id: string;
  kind: string;
  title: string;
  language: string;
  level: string;
  status: string;
  questionCount: number;
  durationMinutes: number;
  technologies: TestTechnologyDto[];
  queueDepth: number;
  myBestScore: number | null;
  createdAt: string;
}

export interface AttemptQuestionDto {
  id: string;
  position: number;
  type: string;
  technoSlug: string;
  difficulty: number;
  prompt: string;
  codeSnippet: string | null;
  codeLanguage: string | null;
  options: { id: string; text: string }[];
  points: number;
}

export interface AttemptDto {
  id: string;
  status: string;
  deadlineAt: string;
  test: { id: string; title: string; language: string; level: string };
  questions: AttemptQuestionDto[];
  answers: Record<string, { selectedOptionIds: string[]; textAnswer: string | null }>;
}

export interface AttemptResultQuestionDto {
  id: string;
  position: number;
  type: string;
  technoSlug: string;
  difficulty: number;
  prompt: string;
  codeSnippet: string | null;
  codeLanguage: string | null;
  options: { id: string; text: string }[];
  points: number;
  correctOptionIds: string[] | null;
  referenceAnswer: string | null;
  rubric: { point: string; weight: number }[] | null;
  yourAnswer: { selectedOptionIds: string[]; textAnswer: string | null } | null;
  scoreRatio: number | null;
  feedback: string | null;
  gradedBy: string | null;
  myReport: { reason: string; comment: string | null } | null;
}

export interface AttemptResultDto {
  id: string;
  status: string;
  test: { id: string; title: string; language: string; level: string };
  scorePercent: number | null;
  scoreBreakdown: { technoSlug: string; score: number }[] | null;
  aiSummary: string | null;
  studyPlan: unknown;
  weakTopics: unknown;
  focusLossCount: number;
  xpEarned: number | null;
  newBadges: string[];
  questions: AttemptResultQuestionDto[];
}

export interface AttemptListItemDto {
  id: string;
  testId: string;
  testTitle: string;
  status: string;
  scorePercent: number | null;
  createdAt: string;
}

export interface ProgressAttemptDto {
  id: string;
  testTitle: string;
  createdAt: string;
  scorePercent: number | null;
  scoreBreakdown: { technoSlug: string; score: number }[] | null;
}

export interface ProgressDto {
  attempts: ProgressAttemptDto[];
  gamification: {
    totalXp: number;
    level: number;
    nextLevelXp: number | null;
    streak: number;
    gradedAttempts: number;
    perTechno: { technoSlug: string; xp: number; level: number }[];
    badges: { badge: string; unlockedAt: string }[];
  };
}
