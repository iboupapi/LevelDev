import { z } from "zod";
import type { Role } from "./enums.js";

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

export const feedbackCategorySchema = z.enum(["BUG", "IDEA", "CONTENT", "OTHER", "GENERAL"]);
export const createFeedbackSchema = z.object({
  category: feedbackCategorySchema,
  rating: z.number().int().min(1).max(5).optional(),
  message: z.string().trim().min(10).max(1000),
  route: z.string().max(500).optional(),
  /** Honeypot anti-spam : doit rester vide. */
  website: z.string().max(200).optional(),
});
export type CreateFeedbackInput = z.infer<typeof createFeedbackSchema>;

export const feedbackStatusSchema = z.enum(["NEW", "READ", "DONE"]);
export const updateFeedbackStatusSchema = z.object({
  status: feedbackStatusSchema,
});
export type UpdateFeedbackStatusInput = z.infer<typeof updateFeedbackStatusSchema>;

export interface FeedbackItemDto {
  id: string;
  userId: string | null;
  category: string;
  rating: number | null;
  message: string;
  route: string | null;
  userAgent: string | null;
  status: string;
  createdAt: string;
}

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
  /** Détail du calcul d'XP (formule, malus, plafonds) pour l'écran de résultat. */
  xpDetail: XpDetailDto | null;
  newBadges: string[];
  questions: AttemptResultQuestionDto[];
}

export interface XpDetailDto {
  /** XP brut avant tout malus/plafond. */
  baseXp: number;
  /** Qualité retenue (0-1). */
  quality: number;
  /** Multiplicateur du niveau du test. */
  levelMultiplier: number;
  /** Facteur de rendement décroissant (1 / 0.5 / 0.25 / 0). */
  diminishingFactor: number;
  /** Facteur du niveau minimal de rang (1 ou 0.25). */
  minLevelFactor: number;
  /** XP avant plafonds journalier et épreuve. */
  beforeCaps: number;
  /** XP accordé après plafonds et pénalités. */
  xpEarned: number;
  /** Vrai si le plafond journalier a tronqué le gain. */
  dailyCapHit: boolean;
  /** Vrai si le blocage d'épreuve a tronqué le gain. */
  trialCapHit: boolean;
  /** Pénalité de perte de concentration déduite. */
  focusPenalty: number;
  /** Codes explicatifs quand le gain est réduit ou nul. */
  reasons: string[];
}

export interface AttemptListItemDto {
  id: string;
  testId: string;
  testTitle: string;
  status: string;
  scorePercent: number | null;
  createdAt: string;
}

export interface WeakTopicDto {
  technoSlug: string;
  topic: string;
  score: number;
}

export interface ProgressAttemptDto {
  id: string;
  testTitle: string;
  level: string;
  createdAt: string;
  scorePercent: number | null;
  scoreBreakdown: { technoSlug: string; score: number }[] | null;
  weakTopics: WeakTopicDto[] | null;
}

export interface RankTrialDto {
  rank: number;
  level: string;
  passScore: number;
  questionCount: number;
  cooldownUntil: string | null;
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
    /** XP gagnés aujourd'hui / plafond journalier. */
    dailyXp: number;
    dailyXpCap: number;
    /** XP restants avant le prochain rang. */
    xpToNextRank: number | null;
    /** Estimation du nombre de tests pour le prochain rang (moyenne des derniers gains). */
    estimatedTestsToNextRank: number | null;
    /** Rang maximal actuellement débloqué (épreuves de passage). */
    rankCeiling: number;
    /** Prochaine épreuve à passer, si le rang est bloqué par une épreuve. */
    pendingTrial: RankTrialDto | null;
    /** Rangs d'épreuve déjà réussis. */
    passedTrials: number[];
  };
}

export interface PublicProfileAttemptDto {
  id: string;
  testTitle: string;
  createdAt: string;
  scorePercent: number | null;
  scoreBreakdown: { technoSlug: string; score: number }[] | null;
}

// ---------- Abonnements / quotas ----------

export interface UsageGaugeDto {
  used: number;
  /** null = illimité. */
  limit: number | null;
  /** ISO date de réinitialisation de la fenêtre (null si non applicable). */
  resetAt: string | null;
}

export interface EntitlementsUsageDto {
  testsToday: UsageGaugeDto;
  testsThisMonth: UsageGaugeDto;
  retestsThisWeek: UsageGaugeDto;
  codeExercisesToday: UsageGaugeDto;
  publishedTests: UsageGaugeDto;
  /** Candidats sur les liens publics : mois calendaire, ou cumul selon le plan. */
  candidates: UsageGaugeDto;
}

export interface SubscriptionInfoDto {
  plan: string;
  /** null = plan par défaut (pas d'abonnement). */
  status: string | null;
  startsAt: string | null;
  endsAt: string | null;
  source: string | null;
}

export interface EntitlementsDto {
  plan: string;
  subscription: SubscriptionInfoDto;
  limits: {
    testsPerDay: number | null;
    testsPerMonth: number | null;
    maxQuestionsPerTest: number;
    allowedLevels: string[] | null;
    codeExercisesPerDay: number | null;
    retestsPerWeek: number | null;
    publishedTestsMax: number | null;
    candidatesPerMonth: number | null;
  };
  usage: EntitlementsUsageDto;
  /** Lien de contact pour passer à un plan payant (configurable). */
  upgradeContactUrl: string;
}

export interface AdminSubscriptionUserDto {
  id: string;
  email: string;
  name: string;
  role: string;
  plan: string;
}

export interface AdminSubscriptionDetailDto {
  user: AdminSubscriptionUserDto;
  subscription: (SubscriptionInfoDto & { id: string; paymentRef: string | null }) | null;
  usage: EntitlementsUsageDto;
  subscriptions: (SubscriptionInfoDto & { id: string; paymentRef: string | null })[];
}

/** Profil public partageable : identité + gamification + derniers scores. */
export interface PublicProfileDto {
  id: string;
  name: string;
  role: Role;
  locale: string;
  createdAt: string;
  gamification: ProgressDto["gamification"];
  attempts: PublicProfileAttemptDto[];
}
