import { QuestionType, type Language, type QuestionTypesConfig } from "@leveldev/shared";
import type { QuestionSpec, TechAllocation } from "../llm/prompts/generate.js";
import { LEVEL_DIFFICULTY_RANGE, type TestLevel } from "@leveldev/shared";

export interface SpecContext {
  technologies: { slug: string; label: string; weight: number }[];
  questionCount: number;
  questionTypes: QuestionTypesConfig;
  level: TestLevel;
  language: Language;
}

/**
 * Répartit les questions entre les technos : proportionnelle aux poids,
 * méthode du plus grand reste, chaque techno a au moins 1 question.
 */
export function allocateTechnoCounts(
  technologies: { slug: string; label: string; weight: number }[],
  questionCount: number,
): TechAllocation[] {
  if (technologies.length > questionCount) {
    throw new Error(
      `cannot give at least 1 question to each of ${String(technologies.length)} technologies with only ${String(questionCount)} questions`,
    );
  }

  const totalWeight = technologies.reduce((acc, t) => acc + t.weight, 0);
  const raw = technologies.map((t) => ({
    ...t,
    exact: (t.weight / totalWeight) * questionCount,
    count: 0,
  }));

  // Minimum 1 par techno : on retire d'abord aux technos les plus dotés.
  for (const t of raw) {
    t.count = Math.max(1, Math.floor(t.exact));
  }
  let assigned = raw.reduce((acc, t) => acc + t.count, 0);

  // Si le minimum 1 dépasse questionCount (impossible : gardé ci-dessus),
  // ou si floor+min sous-alloue : distribution du reste par plus grand reste.
  const withFraction = [...raw]
    .map((t) => ({ ...t, fraction: t.exact - Math.floor(t.exact), ref: t }))
    .sort((a, b) => b.fraction - a.fraction);

  let i = 0;
  while (assigned < questionCount) {
    const target = withFraction.at(i % withFraction.length);
    if (target) target.ref.count += 1;
    assigned += 1;
    i += 1;
  }

  // Cas où les minimums forcent un dépassement : on retire aux plus gros counts.
  while (assigned > questionCount) {
    const biggest = raw.reduce((a, b) => (b.count > a.count ? b : a));
    if (biggest.count <= 1) break; // ne devrait pas arriver
    biggest.count -= 1;
    assigned -= 1;
  }

  return raw.map((t) => ({ slug: t.slug, label: t.label, count: t.count }));
}

/** Répartit les types de questions (60/15/25 par défaut) sur le total. */
export function allocateTypeCounts(
  questionCount: number,
  types: QuestionTypesConfig,
): { single: number; multi: number; open: number } {
  const pcts = [
    { key: "single" as const, pct: types.mcqSingle },
    { key: "multi" as const, pct: types.mcqMulti },
    { key: "open" as const, pct: types.open },
  ];
  const totalPct = pcts.reduce((a, p) => a + p.pct, 0);
  const exact = pcts.map((p) => ({ ...p, exact: (p.pct / totalPct) * questionCount }));
  const counts = { single: 0, multi: 0, open: 0 };
  for (const e of exact) {
    counts[e.key] = Math.floor(e.exact);
  }
  let assigned = counts.single + counts.multi + counts.open;
  const byFraction = [...exact].sort(
    (a, b) => b.exact - Math.floor(b.exact) - (a.exact - Math.floor(a.exact)),
  );
  let i = 0;
  while (assigned < questionCount) {
    const target = byFraction.at(i % byFraction.length);
    if (target) counts[target.key] += 1;
    assigned += 1;
    i += 1;
  }
  return counts;
}

/**
 * Construit la liste ordonnée des specs (techno + type + difficulté cible)
 * pour une génération complète. L'ordre est entrelacé pour éviter que
 * les questions d'une même techno ou d'un même type se suivent.
 */
export function buildQuestionSpecs(ctx: SpecContext): {
  specs: QuestionSpec[];
  allocations: TechAllocation[];
} {
  const allocations = allocateTechnoCounts(
    ctx.technologies.map((t) => ({ slug: t.slug, label: t.label, weight: t.weight })),
    ctx.questionCount,
  );
  const typeCounts = allocateTypeCounts(ctx.questionCount, ctx.questionTypes);

  // Slots technos entrelacés (round-robin entre technos).
  const techBuckets = allocations.map((a) => ({ slug: a.slug, remaining: a.count }));
  const techSlots: string[] = [];
  let remainingTech = ctx.questionCount;
  while (remainingTech > 0) {
    for (const bucket of techBuckets) {
      if (bucket.remaining > 0 && remainingTech > 0) {
        techSlots.push(bucket.slug);
        bucket.remaining -= 1;
        remainingTech -= 1;
      }
    }
  }

  // Slots types entrelacés.
  const typeBuckets = [
    { type: QuestionType.MCQ_SINGLE, remaining: typeCounts.single },
    { type: QuestionType.MCQ_MULTI, remaining: typeCounts.multi },
    { type: QuestionType.OPEN, remaining: typeCounts.open },
  ];
  const typeSlots: QuestionSpec["type"][] = [];
  let remainingTypes = ctx.questionCount;
  while (remainingTypes > 0) {
    for (const bucket of typeBuckets) {
      if (bucket.remaining > 0 && remainingTypes > 0) {
        typeSlots.push(bucket.type);
        bucket.remaining -= 1;
        remainingTypes -= 1;
      }
    }
  }

  const range = LEVEL_DIFFICULTY_RANGE[ctx.level] ?? { min: 1, max: 5 };
  const span = Math.max(1, range.max - range.min);

  const specs: QuestionSpec[] = techSlots.map((slug, i) => ({
    technoSlug: slug,
    type: typeSlots[i] ?? QuestionType.MCQ_SINGLE,
    targetDifficulty:
      ctx.questionCount <= 1
        ? range.min
        : range.min + Math.round((span * i) / (ctx.questionCount - 1)),
  }));

  return { specs, allocations };
}
