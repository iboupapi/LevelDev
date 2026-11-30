import { z } from "zod";
import {
  attemptStatusSchema,
  gradedBySchema,
  languageSchema,
  llmPurposeSchema,
  questionTypeSchema,
  testKindSchema,
  testLevelSchema,
  testStatusSchema,
} from "./enums.js";

// ---------- Common ----------
export const uuidSchema = z.string().uuid();
export const emailSchema = z.string().email().max(254).toLowerCase();
export const passwordSchema = z
  .string()
  .min(10, "password_too_short")
  .max(128)
  .regex(/[a-zA-Z]/, "password_needs_letter")
  .regex(/[0-9]/, "password_needs_digit");
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

// ---------- Auth ----------
export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  name: z.string().trim().min(1).max(100),
  role: z.enum(["CANDIDATE", "RECRUITER"]).default("CANDIDATE"),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const forgotPasswordSchema = z.object({ email: emailSchema });
export const resetPasswordSchema = z.object({
  token: z.string().min(10).max(200),
  password: passwordSchema,
});
export const resetPasswordRequestSchema = z.object({ token: z.string().min(10).max(200) });
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

// ---------- Auth DTOs ----------
export const publicUserSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  name: z.string(),
  role: z.enum(["CANDIDATE", "RECRUITER", "ADMIN"]),
  locale: z.string(),
  emailVerified: z.boolean(),
});
export type PublicUser = z.infer<typeof publicUserSchema>;

export const authResponseSchema = z.object({
  accessToken: z.string(),
  user: publicUserSchema,
});
export type AuthResponse = z.infer<typeof authResponseSchema>;
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: passwordSchema,
});
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export const updateProfileSchema = z.object({
  name: z.string().trim().min(1).max(100),
});
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export const deleteAccountSchema = z.object({
  password: z.string().min(1).max(128),
});
export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;

// ---------- Technologies ----------
export const technologyWeightSchema = z.object({
  slug: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[a-z0-9][a-z0-9-]*$/),
  label: z.string().min(1).max(100),
  weight: z.number().int().min(1).max(10).default(1),
});
export type TechnologyWeight = z.infer<typeof technologyWeightSchema>;

// ---------- Tests ----------
export const questionTypesConfigSchema = z.object({
  mcqSingle: z.number().int().min(0).max(100).default(60),
  mcqMulti: z.number().int().min(0).max(100).default(15),
  open: z.number().int().min(0).max(100).default(25),
});
export type QuestionTypesConfig = z.infer<typeof questionTypesConfigSchema>;

export const createTestSchema = z
  .object({
    kind: testKindSchema.default("PRACTICE"),
    title: z.string().trim().max(200).optional(),
    language: languageSchema.default("fr"),
    level: testLevelSchema,
    technologies: z.array(technologyWeightSchema).min(1).max(8),
    questionCount: z.number().int().min(5).max(30).default(10),
    durationMinutes: z.number().int().min(5).max(120).default(20),
    questionTypes: questionTypesConfigSchema.default({
      mcqSingle: 60,
      mcqMulti: 15,
      open: 25,
    }),
    extraInstructions: z
      .string()
      .max(1000)
      .optional()
      .transform((v) => v?.trim() ?? undefined),
    // COMPANY-only fields
    isPublished: z.boolean().optional(),
    expiresAt: z.coerce.date().optional(),
    maxAttemptsPerEmail: z.number().int().min(1).max(10).default(1),
    shuffleQuestions: z.boolean().default(true),
    showResultToCandidate: z.boolean().default(false),
    // Retest targeting
    weakTopics: z
      .array(
        z.object({
          technoSlug: z.string().min(1).max(64),
          topic: z.string().max(200),
          score: z.number().min(0).max(100),
        }),
      )
      .max(10)
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.kind === "COMPANY" && !data.title) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["title"],
        message: "title_required_for_company",
      });
    }
    const types = data.questionTypes;
    const total = types.mcqSingle + types.mcqMulti + types.open;
    if (total !== 100) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["questionTypes"],
        message: "question_types_must_sum_to_100",
      });
    }
  });
export type CreateTestInput = z.infer<typeof createTestSchema>;

export const updateTestSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  language: languageSchema.optional(),
  level: testLevelSchema.optional(),
  durationMinutes: z.number().int().min(5).max(120).optional(),
  extraInstructions: z.string().max(1000).nullable().optional(),
  expiresAt: z.coerce.date().nullable().optional(),
  maxAttemptsPerEmail: z.number().int().min(1).max(10).optional(),
  shuffleQuestions: z.boolean().optional(),
  showResultToCandidate: z.boolean().optional(),
});
export type UpdateTestInput = z.infer<typeof updateTestSchema>;

// ---------- Attempts ----------
export const startPublicAttemptSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: emailSchema,
});
export type StartPublicAttemptInput = z.infer<typeof startPublicAttemptSchema>;

export const saveAnswerSchema = z.object({
  selectedOptionIds: z.array(z.string().max(64)).max(10).optional(),
  textAnswer: z.string().max(3000).optional(),
});
export type SaveAnswerInput = z.infer<typeof saveAnswerSchema>;

export const attemptEventSchema = z.object({
  type: z.literal("FOCUS_LOST"),
});
export type AttemptEventInput = z.infer<typeof attemptEventSchema>;

// ---------- LLM output schemas ----------
export const generatedQuestionSchema = z.object({
  type: questionTypeSchema,
  technoSlug: z.string().min(1).max(64),
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
  prompt: z.string().min(10).max(5000),
  codeSnippet: z.string().max(5000).optional(),
  codeLanguage: z.string().max(50).optional(),
  options: z
    .array(z.object({ id: z.string().max(20), text: z.string().min(1).max(1000) }))
    .min(1)
    .max(8)
    .optional(),
  correctOptionIds: z.array(z.string().max(20)).max(8).optional(),
  rubric: z
    .array(z.object({ point: z.string().min(1).max(300), weight: z.number().min(0).max(100) }))
    .min(3)
    .max(6)
    .optional(),
  referenceAnswer: z.string().max(5000).optional(),
  explanation: z.string().min(1).max(2000),
});
export type GeneratedQuestion = z.infer<typeof generatedQuestionSchema>;

export const generationOutputSchema = z.object({
  questions: z.array(generatedQuestionSchema).min(1).max(5),
});
export type GenerationOutput = z.infer<typeof generationOutputSchema>;

export const gradingOutputSchema = z.object({
  scoreRatio: z.number().min(0).max(1),
  matchedPoints: z.array(z.string().max(300)).max(10),
  missingPoints: z.array(z.string().max(300)).max(10),
  feedback: z.string().max(2000),
});
export type GradingOutput = z.infer<typeof gradingOutputSchema>;

export const summaryOutputSchema = z.object({
  summary: z.string().min(1).max(3000),
  studyPlan: z.object({
    weakPoints: z
      .array(
        z.object({
          technoSlug: z.string().min(1).max(64),
          topic: z.string().min(1).max(200),
          score: z.number().min(0).max(100),
          whatToReview: z.string().min(1).max(500),
          exerciseType: z.string().min(1).max(200),
        }),
      )
      .min(3)
      .max(5),
  }),
});
export type SummaryOutput = z.infer<typeof summaryOutputSchema>;

// ---------- Re-export enums for convenience ----------
export {
  attemptStatusSchema,
  gradedBySchema,
  languageSchema,
  llmPurposeSchema,
  questionTypeSchema,
  testKindSchema,
  testLevelSchema,
  testStatusSchema,
};
export * from "./enums.js";
