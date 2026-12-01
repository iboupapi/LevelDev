// Gamification — source unique de vérité pour les seuils, multiplicateurs
// et règles d'attribution d'XP. Partagée entre l'API et le web.

/** Seuils de rang (XP cumulés). Le rang 10 est volontairement très exigeant. */
export const RANK_THRESHOLDS = [0, 150, 500, 1200, 2500, 4500, 8000, 13000, 20000, 30000] as const;

export const RANK_COUNT = RANK_THRESHOLDS.length;

/** XP par test = BASE_XP × min(nb questions, MAX_XP_QUESTIONS) × qualité × multiplicateur. */
export const XP_RULES = {
  BASE_XP: 10,
  MAX_QUESTIONS: 20,
  /** Sous ce score (ratio 0-1), la qualité vaut 0. Sinon (score - MIN) / (1 - MIN). */
  QUALITY_MIN_SCORE: 0.5,
  /** Rendement décroissant : même techno principale + même niveau, même jour. */
  DIMINISHING_FACTORS: [1, 0.5, 0.25, 0] as const,
  /** Plafond d'XP gagnés par jour (tous tests confondus). */
  DAILY_CAP: 100,
  /** Durée moyenne minimale par question (secondes) en dessous de laquelle aucun XP n'est donné. */
  MIN_SECONDS_PER_QUESTION: 20,
  /** Malus rang minimal : XP réduit à ce facteur si le test est sous le niveau requis. */
  LOW_LEVEL_FACTOR: 0.25,
} as const;

/** Multiplicateur d'XP selon le niveau (difficulty) du test. */
export const LEVEL_XP_MULTIPLIERS: Record<string, number> = {
  BEGINNER: 0.3,
  JUNIOR: 0.6,
  MID: 1,
  SENIOR: 1.5,
  LEAD: 2,
};

const LEVEL_ORDER = ["BEGINNER", "JUNIOR", "MID", "SENIOR", "LEAD"] as const;

/** Niveau de test minimal exigé à partir d'un rang (rangs 1-3 : aucun). */
export function minLevelForRank(rank: number): string {
  if (rank >= 8) return "SENIOR";
  if (rank >= 6) return "MID";
  if (rank >= 4) return "JUNIOR";
  return "BEGINNER";
}

export function levelRank(level: string): number {
  return LEVEL_ORDER.indexOf(level as (typeof LEVEL_ORDER)[number]) + 1;
}

/** Qualité d'une tentative : 0 si score < 50 %, sinon (score - 0,5) / 0,5 bornée à [0,1]. */
export function qualityForScore(scoreRatio: number): number {
  if (scoreRatio < XP_RULES.QUALITY_MIN_SCORE) return 0;
  return Math.min(1, (scoreRatio - XP_RULES.QUALITY_MIN_SCORE) / (1 - XP_RULES.QUALITY_MIN_SCORE));
}

/** Rang correspondant à un cumul d'XP. */
export function rankForXp(xp: number): number {
  let rank = 1;
  for (let i = 1; i < RANK_THRESHOLDS.length; i++) {
    if (xp >= (RANK_THRESHOLDS[i] ?? 0)) rank = i + 1;
  }
  return rank;
}

/** Seuil d'XP pour atteindre un rang (null si rang max ou invalide). */
export function rankThreshold(rank: number): number | null {
  if (rank < 1 || rank > RANK_COUNT) return null;
  return RANK_THRESHOLDS[rank - 1] ?? null;
}

/** Épreuves de passage : rang → niveau de test, score requis, nombre de questions. */
export interface RankTrialDef {
  rank: number;
  level: string;
  passScore: number;
  questionCount: number;
  cooldownDays: number;
}

export const RANK_TRIALS: Record<number, RankTrialDef> = {
  5: { rank: 5, level: "MID", passScore: 75, questionCount: 20, cooldownDays: 7 },
  7: { rank: 7, level: "SENIOR", passScore: 75, questionCount: 20, cooldownDays: 7 },
  9: { rank: 9, level: "LEAD", passScore: 75, questionCount: 20, cooldownDays: 7 },
  10: { rank: 10, level: "LEAD", passScore: 80, questionCount: 20, cooldownDays: 7 },
};

export const TRIAL_RANKS = Object.keys(RANK_TRIALS)
  .map(Number)
  .sort((a, b) => a - b);
