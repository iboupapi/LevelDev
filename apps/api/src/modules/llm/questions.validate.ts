import {
  LEVEL_DIFFICULTY_RANGE,
  QuestionType,
  type GeneratedQuestion,
  type TestLevel,
} from "@leveldev/shared";
import type { QuestionSpec } from "./prompts/generate.js";

/**
 * Contrôles métier obligatoires après validation Zod (spec §7).
 * Retourne la liste des problèmes ; vide = question valide.
 */
export function validateGeneratedQuestion(
  q: GeneratedQuestion,
  spec: QuestionSpec,
  level: TestLevel,
  allowedTechSlugs: ReadonlySet<string>,
): string[] {
  const problems: string[] = [];

  if (q.type !== spec.type) {
    problems.push(`type attendu ${spec.type}, reçu ${q.type}`);
  }
  if (!allowedTechSlugs.has(q.technoSlug)) {
    problems.push(`techno_slug "${q.technoSlug}" non demandée`);
  }
  const range = LEVEL_DIFFICULTY_RANGE[level];
  if (range && (q.difficulty < range.min || q.difficulty > range.max)) {
    problems.push(
      `difficulty ${String(q.difficulty)} hors fourchette ${level} (${String(range.min)}-${String(range.max)})`,
    );
  }

  if (q.type === QuestionType.MCQ_SINGLE || q.type === QuestionType.MCQ_MULTI) {
    const options = q.options ?? [];
    const ids = options.map((o) => o.id);
    if (new Set(ids).size !== ids.length) problems.push("ids d'options dupliqués");
    const correct = q.correctOptionIds ?? [];
    const correctSet = new Set(correct);
    if (correct.some((id) => !ids.includes(id))) {
      problems.push("correctOptionIds contient un id inexistant");
    }
    if (q.type === QuestionType.MCQ_SINGLE) {
      if (options.length !== 4)
        problems.push(`MCQ_SINGLE attend 4 options, reçu ${String(options.length)}`);
      if (correctSet.size !== 1) problems.push("MCQ_SINGLE attend exactement 1 bonne réponse");
    } else {
      if (options.length < 4 || options.length > 6) {
        problems.push(`MCQ_MULTI attend 4 à 6 options, reçu ${String(options.length)}`);
      }
      if (correctSet.size < 2) problems.push("MCQ_MULTI attend au moins 2 bonnes réponses");
      if (correctSet.size >= options.length)
        problems.push("MCQ_MULTI : toutes les options ne peuvent pas être correctes");
    }
  }

  const explanation = q.explanation.trim();
  if (!explanation) {
    problems.push("explanation vide");
  } else if (explanation.includes("?")) {
    problems.push("explication contient une question (doit être un constat, pas un énoncé)");
  }

  if (q.type === QuestionType.OPEN) {
    const rubric = q.rubric ?? [];
    if (rubric.length < 3 || rubric.length > 6) {
      problems.push(`OPEN attend 3 à 6 points de rubrique, reçu ${String(rubric.length)}`);
    }
    const sum = rubric.reduce((acc, r) => acc + r.weight, 0);
    if (sum !== 100) problems.push(`somme des poids de rubrique = ${String(sum)}, attendu 100`);
    if (!q.referenceAnswer?.trim()) problems.push("referenceAnswer vide pour OPEN");
  }

  return problems;
}

export interface BatchMatchResult {
  /** Questions valides appariées à leur spec (index dans specs). */
  matched: Map<number, GeneratedQuestion>;
  /** Problèmes par index de spec non couvert. */
  problems: Map<number, string[]>;
}

/**
 * Apparie les questions générées aux specs du lot (type + techno).
 * Glouton : chaque question ne sert qu'une seule spec.
 */
export function matchQuestionsToSpecs(
  questions: GeneratedQuestion[],
  specs: QuestionSpec[],
  level: TestLevel,
  allowedTechSlugs: ReadonlySet<string>,
): BatchMatchResult {
  const matched = new Map<number, GeneratedQuestion>();
  const problems = new Map<number, string[]>();
  const used = new Set<number>();

  specs.forEach((spec, specIndex) => {
    const problemsForSpec: string[] = [];
    let found = false;

    for (let qi = 0; qi < questions.length; qi++) {
      if (used.has(qi)) continue;
      const q = questions.at(qi);
      if (!q) continue;
      // Appariement souple : type + techno conformes, questions déjà appariées ignorées.
      if (q.type !== spec.type || q.technoSlug !== spec.technoSlug) continue;
      const qProblems = validateGeneratedQuestion(q, spec, level, allowedTechSlugs);
      if (qProblems.length === 0) {
        used.add(qi);
        matched.set(specIndex, q);
        found = true;
        break;
      }
      problemsForSpec.push(...qProblems);
    }

    if (!found) {
      problems.set(
        specIndex,
        problemsForSpec.length > 0
          ? problemsForSpec
          : [`aucune question valide pour ${spec.type}/${spec.technoSlug}`],
      );
    }
  });

  return { matched, problems };
}

/**
 * Détecte les explications contaminées par l'énoncé d'une AUTRE question
 * du même lot (cas réel : l'explication d'une question JS contenait la
 * question Laravel suivante, affichée telle quelle en feedback).
 * Retourne les index des questions à régénérer.
 */
export function contaminatedExplanationIndexes(questions: GeneratedQuestion[]): Set<number> {
  const promptNeedles = questions.map((q) => {
    const words = normalizeQuestionText(q.prompt).split(" ").filter(Boolean);
    return words.length >= 6 ? words.slice(0, 6).join(" ") : "";
  });
  const bad = new Set<number>();
  questions.forEach((q, i) => {
    const explanation = normalizeQuestionText(q.explanation);
    if (!explanation) return;
    for (let j = 0; j < questions.length; j++) {
      if (j === i) continue;
      const needle = promptNeedles.at(j) ?? "";
      if (needle && explanation.includes(needle)) {
        bad.add(i);
        break;
      }
    }
  });
  return bad;
}

// ---------- Déduplication ----------

export function normalizeQuestionText(text: string): string {
  return text
    .toLowerCase()
    .replace(/```[\s\S]*?```/g, " ") // retire le code
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function wordSet(text: string): Set<string> {
  return new Set(
    normalizeQuestionText(text)
      .split(" ")
      .filter((w) => w.length > 2),
  );
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const w of a) if (b.has(w)) intersection += 1;
  return intersection / (a.size + b.size - intersection);
}

const DUPLICATE_THRESHOLD = 0.8;

/**
 * Retourne les questions trop proches d'une question déjà conservée
 * (même test). Similarité de Jaccard sur les mots du prompt.
 */
export function filterDuplicates<T extends { prompt: string }>(
  questions: T[],
  existingPrompts: string[] = [],
): T[] {
  const keptSets = existingPrompts.map(wordSet);
  const result: T[] = [];

  for (const q of questions) {
    const qs = wordSet(q.prompt);
    const isDup = keptSets.some((ks) => jaccard(qs, ks) >= DUPLICATE_THRESHOLD);
    if (!isDup) {
      keptSets.push(qs);
      result.push(q);
    }
  }
  return result;
}
