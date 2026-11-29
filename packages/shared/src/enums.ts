import { z } from "zod";

export const Role = {
  CANDIDATE: "CANDIDATE",
  RECRUITER: "RECRUITER",
  ADMIN: "ADMIN",
} as const;
export type Role = (typeof Role)[keyof typeof Role];
export const roleSchema = z.enum([Role.CANDIDATE, Role.RECRUITER, Role.ADMIN]);

export const TestKind = {
  PRACTICE: "PRACTICE",
  COMPANY: "COMPANY",
} as const;
export type TestKind = (typeof TestKind)[keyof typeof TestKind];
export const testKindSchema = z.enum([TestKind.PRACTICE, TestKind.COMPANY]);

export const TestStatus = {
  GENERATING: "GENERATING",
  READY: "READY",
  FAILED: "FAILED",
} as const;
export type TestStatus = (typeof TestStatus)[keyof typeof TestStatus];
export const testStatusSchema = z.enum([
  TestStatus.GENERATING,
  TestStatus.READY,
  TestStatus.FAILED,
]);

export const QuestionType = {
  MCQ_SINGLE: "MCQ_SINGLE",
  MCQ_MULTI: "MCQ_MULTI",
  OPEN: "OPEN",
} as const;
export type QuestionType = (typeof QuestionType)[keyof typeof QuestionType];
export const questionTypeSchema = z.enum([
  QuestionType.MCQ_SINGLE,
  QuestionType.MCQ_MULTI,
  QuestionType.OPEN,
]);

export const TestLevel = {
  BEGINNER: "BEGINNER",
  JUNIOR: "JUNIOR",
  MID: "MID",
  SENIOR: "SENIOR",
  LEAD: "LEAD",
} as const;
export type TestLevel = (typeof TestLevel)[keyof typeof TestLevel];
export const testLevelSchema = z.enum([
  TestLevel.BEGINNER,
  TestLevel.JUNIOR,
  TestLevel.MID,
  TestLevel.SENIOR,
  TestLevel.LEAD,
]);

export const Language = {
  FR: "fr",
  EN: "en",
} as const;
export type Language = (typeof Language)[keyof typeof Language];
export const languageSchema = z.enum([Language.FR, Language.EN]);

export const AttemptStatus = {
  IN_PROGRESS: "IN_PROGRESS",
  SUBMITTED: "SUBMITTED",
  GRADING: "GRADING",
  GRADED: "GRADED",
  EXPIRED: "EXPIRED",
} as const;
export type AttemptStatus = (typeof AttemptStatus)[keyof typeof AttemptStatus];
export const attemptStatusSchema = z.enum([
  AttemptStatus.IN_PROGRESS,
  AttemptStatus.SUBMITTED,
  AttemptStatus.GRADING,
  AttemptStatus.GRADED,
  AttemptStatus.EXPIRED,
]);

export const GradedBy = {
  RULE: "RULE",
  LLM: "LLM",
} as const;
export type GradedBy = (typeof GradedBy)[keyof typeof GradedBy];
export const gradedBySchema = z.enum([GradedBy.RULE, GradedBy.LLM]);

export const LlmPurpose = {
  GENERATE: "GENERATE",
  GRADE: "GRADE",
  SUMMARY: "SUMMARY",
} as const;
export type LlmPurpose = (typeof LlmPurpose)[keyof typeof LlmPurpose];
export const llmPurposeSchema = z.enum([
  LlmPurpose.GENERATE,
  LlmPurpose.GRADE,
  LlmPurpose.SUMMARY,
]);
