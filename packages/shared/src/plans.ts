// Plans d'abonnement — source unique de vérité pour les limites.
// Partagée entre l'API (entitlements) et le web (page Abonnement, comparatif).
// `null` = illimité. Les champs candidats sont sans effet pour les plans
// recruteur (et inversement) : le plan effectif dépend du rôle du user.

import type { Role, TestLevel } from "./enums.js";

export const PlanId = {
  FREE: "FREE",
  PASS_7D: "PASS_7D",
  PRO: "PRO",
  RECRUITER_TRIAL: "RECRUITER_TRIAL",
  RECRUITER_PRO: "RECRUITER_PRO",
} as const;
export type PlanId = (typeof PlanId)[keyof typeof PlanId];

export const planIds = Object.values(PlanId) as PlanId[];

export function isPlanId(value: string): value is PlanId {
  return (planIds as string[]).includes(value);
}

export interface PlanLimits {
  /** Tests créés par jour calendaire (épreuves de rang exclues). null = illimité. */
  testsPerDay: number | null;
  /** Tests créés par mois calendaire. null = illimité. */
  testsPerMonth: number | null;
  /** Nombre max de questions par test. */
  maxQuestionsPerTest: number;
  /** Niveaux autorisés à la création (null = tous). */
  allowedLevels: readonly TestLevel[] | null;
  /** Exercices de code par jour (feature à venir — quota déjà prévu). */
  codeExercisesPerDay: number | null;
  /** Retests (tests de remédiation) par fenêtre glissante de 7 jours. */
  retestsPerWeek: number | null;
  /** Tests entreprise publiés simultanément (recruteur). null = illimité. */
  publishedTestsMax: number | null;
  /** Candidats entrants sur les liens publics (recruteur). null = illimité. */
  candidatesPerMonth: number | null;
  /** true : la limite candidats porte sur toute la durée de vie (trial), sinon par mois calendaire. */
  candidatesAllTime?: boolean;
}

const ALL_LEVELS: readonly TestLevel[] | null = null;
const FREE_LEVELS: readonly TestLevel[] = ["BEGINNER", "JUNIOR", "MID"];

// Limites côté candidat communes aux plans payants / recruteur.
const CANDIDATE_PRO: Pick<
  PlanLimits,
  | "testsPerDay"
  | "testsPerMonth"
  | "maxQuestionsPerTest"
  | "allowedLevels"
  | "codeExercisesPerDay"
  | "retestsPerWeek"
> = {
  testsPerDay: 5,
  testsPerMonth: 60,
  maxQuestionsPerTest: 30,
  allowedLevels: ALL_LEVELS,
  codeExercisesPerDay: 10,
  retestsPerWeek: null,
};

export const PLANS: Record<PlanId, PlanLimits> = {
  FREE: {
    testsPerDay: 1,
    testsPerMonth: 12,
    maxQuestionsPerTest: 10,
    allowedLevels: FREE_LEVELS,
    codeExercisesPerDay: 1,
    retestsPerWeek: 1,
    publishedTestsMax: 0,
    candidatesPerMonth: 0,
  },
  PASS_7D: {
    testsPerDay: 5,
    testsPerMonth: 20,
    maxQuestionsPerTest: 30,
    allowedLevels: ALL_LEVELS,
    codeExercisesPerDay: 5,
    retestsPerWeek: 7,
    publishedTestsMax: 0,
    candidatesPerMonth: 0,
  },
  PRO: {
    ...CANDIDATE_PRO,
    publishedTestsMax: 0,
    candidatesPerMonth: 0,
  },
  RECRUITER_TRIAL: {
    ...CANDIDATE_PRO,
    publishedTestsMax: 1,
    candidatesPerMonth: 3,
    candidatesAllTime: true,
  },
  RECRUITER_PRO: {
    ...CANDIDATE_PRO,
    publishedTestsMax: null,
    candidatesPerMonth: 100,
  },
};

/** Plan appliqué quand l'utilisateur n'a aucun abonnement actif. */
export const DEFAULT_PLAN_BY_ROLE: Record<Role, PlanId> = {
  CANDIDATE: PlanId.FREE,
  RECRUITER: PlanId.RECRUITER_TRIAL,
  // L'admin n'est jamais bridé : il administre les abonnements.
  ADMIN: PlanId.RECRUITER_PRO,
};
