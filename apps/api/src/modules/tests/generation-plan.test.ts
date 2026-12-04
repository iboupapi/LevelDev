import { describe, expect, it } from "vitest";
import { QuestionType, TestLevel } from "@leveldev/shared";
import { allocateTechnoCounts, allocateTypeCounts, buildQuestionSpecs } from "./generation-plan.js";
import {
  contaminatedExplanationIndexes,
  filterDuplicates,
  matchQuestionsToSpecs,
  normalizeQuestionText,
  validateGeneratedQuestion,
} from "../llm/questions.validate.js";
import { buildGeneratePrompt } from "../llm/prompts/generate.js";
import type { QuestionSpec } from "../llm/prompts/generate.js";
import type { GeneratedQuestion } from "@leveldev/shared";

describe("allocateTechnoCounts", () => {
  it("distributes proportionally with largest remainder", () => {
    const result = allocateTechnoCounts(
      [
        { slug: "go", label: "Go", weight: 3 },
        { slug: "docker", label: "Docker", weight: 2 },
        { slug: "git", label: "Git", weight: 1 },
      ],
      10,
    );
    const total = result.reduce((a, t) => a + t.count, 0);
    expect(total).toBe(10);
    expect(result.find((t) => t.slug === "go")?.count).toBeGreaterThan(
      result.find((t) => t.slug === "git")?.count ?? 0,
    );
    for (const t of result) expect(t.count).toBeGreaterThanOrEqual(1);
  });

  it("gives every technology at least 1 question", () => {
    const result = allocateTechnoCounts(
      [
        { slug: "a", label: "A", weight: 100 },
        { slug: "b", label: "B", weight: 1 },
      ],
      5,
    );
    expect(result.every((t) => t.count >= 1)).toBe(true);
    expect(result.reduce((a, t) => a + t.count, 0)).toBe(5);
  });

  it("throws when more technologies than questions", () => {
    expect(() =>
      allocateTechnoCounts(
        Array.from({ length: 6 }, (_, i) => ({
          slug: `t${String(i)}`,
          label: `T${String(i)}`,
          weight: 1,
        })),
        5,
      ),
    ).toThrow();
  });
});

describe("allocateTypeCounts", () => {
  it("defaults to ~60/15/25 summing to total", () => {
    const c = allocateTypeCounts(10, { mcqSingle: 60, mcqMulti: 15, open: 25 });
    expect(c.single + c.multi + c.open).toBe(10);
    expect(c.single).toBeGreaterThanOrEqual(c.multi);
    expect(c.single).toBeGreaterThanOrEqual(c.open);
  });
});

describe("buildQuestionSpecs", () => {
  it("produces one spec per question with valid types", () => {
    const { specs, allocations } = buildQuestionSpecs({
      technologies: [
        { slug: "go", label: "Go", weight: 1 },
        { slug: "docker", label: "Docker", weight: 1 },
      ],
      questionCount: 10,
      questionTypes: { mcqSingle: 60, mcqMulti: 15, open: 25 },
      level: TestLevel.MID,
      language: "fr",
    });
    expect(specs).toHaveLength(10);
    expect(allocations.reduce((a, t) => a + t.count, 0)).toBe(10);
    const techCount = specs.reduce<Record<string, number>>((acc, s) => {
      acc[s.technoSlug] = (acc[s.technoSlug] ?? 0) + 1;
      return acc;
    }, {});
    expect(Object.values(techCount).every((n) => n >= 1)).toBe(true);
    expect(specs.every((s) => [1, 2, 3, 4, 5].includes(s.targetDifficulty))).toBe(true);
  });
});

function makeQuestion(overrides: Partial<GeneratedQuestion>): GeneratedQuestion {
  return {
    type: QuestionType.MCQ_SINGLE,
    technoSlug: "go",
    difficulty: 3,
    prompt: "Question de test ?",
    options: [
      { id: "a", text: "A" },
      { id: "b", text: "B" },
      { id: "c", text: "C" },
      { id: "d", text: "D" },
    ],
    correctOptionIds: ["a"],
    explanation: "explication",
    ...overrides,
  };
}

describe("validateGeneratedQuestion", () => {
  const spec: QuestionSpec = {
    technoSlug: "go",
    type: QuestionType.MCQ_SINGLE,
    targetDifficulty: 3,
  };
  const allowed = new Set(["go", "docker"]);

  it("accepts a valid MCQ_SINGLE", () => {
    expect(validateGeneratedQuestion(makeQuestion({}), spec, TestLevel.MID, allowed)).toEqual([]);
  });

  it("rejects MCQ_SINGLE with 2 correct answers", () => {
    const problems = validateGeneratedQuestion(
      makeQuestion({ correctOptionIds: ["a", "b"] }),
      spec,
      TestLevel.MID,
      allowed,
    );
    expect(problems.length).toBeGreaterThan(0);
  });

  it("rejects MCQ_SINGLE with 3 options", () => {
    const problems = validateGeneratedQuestion(
      makeQuestion({
        options: [
          { id: "a", text: "A" },
          { id: "b", text: "B" },
          { id: "c", text: "C" },
        ],
      }),
      spec,
      TestLevel.MID,
      allowed,
    );
    expect(problems.some((p) => p.includes("4 options"))).toBe(true);
  });

  it("rejects unknown techno", () => {
    const problems = validateGeneratedQuestion(
      makeQuestion({ technoSlug: "unknown-tech" }),
      spec,
      TestLevel.MID,
      allowed,
    );
    expect(problems.some((p) => p.includes("non demandée"))).toBe(true);
  });

  it("rejects difficulty outside level range", () => {
    const problems = validateGeneratedQuestion(
      makeQuestion({ difficulty: 5 }),
      spec,
      TestLevel.BEGINNER,
      allowed,
    );
    expect(problems.some((p) => p.includes("fourchette"))).toBe(true);
  });

  it("rejects explanation containing a question", () => {
    const problems = validateGeneratedQuestion(
      makeQuestion({
        explanation: "filter() filtre. Dans une migration Laravel, quelle méthode ?",
      }),
      spec,
      TestLevel.MID,
      allowed,
    );
    expect(problems.some((p) => p.includes("explication"))).toBe(true);
  });

  it("validates OPEN rubric weights sum to 100", () => {
    const openSpec: QuestionSpec = {
      technoSlug: "go",
      type: QuestionType.OPEN,
      targetDifficulty: 3,
    };
    const q = makeQuestion({
      type: QuestionType.OPEN,
      options: undefined,
      correctOptionIds: undefined,
      rubric: [
        { point: "a", weight: 40 },
        { point: "b", weight: 40 },
        { point: "c", weight: 30 },
      ],
      referenceAnswer: "ref",
    });
    const problems = validateGeneratedQuestion(q, openSpec, TestLevel.MID, allowed);
    expect(problems.some((p) => p.includes("100"))).toBe(true);
  });
});

describe("matchQuestionsToSpecs", () => {
  it("pairs questions to specs by type and techno", () => {
    const specs: QuestionSpec[] = [
      { technoSlug: "go", type: QuestionType.MCQ_SINGLE, targetDifficulty: 3 },
      { technoSlug: "go", type: QuestionType.OPEN, targetDifficulty: 3 },
    ];
    const questions: GeneratedQuestion[] = [
      makeQuestion({}),
      makeQuestion({
        type: QuestionType.OPEN,
        options: undefined,
        correctOptionIds: undefined,
        rubric: [
          { point: "a", weight: 50 },
          { point: "b", weight: 30 },
          { point: "c", weight: 20 },
        ],
        referenceAnswer: "ref",
      }),
    ];
    const { matched, problems } = matchQuestionsToSpecs(
      questions,
      specs,
      TestLevel.MID,
      new Set(["go"]),
    );
    expect(matched.size).toBe(2);
    expect(problems.size).toBe(0);
  });
});

describe("contaminatedExplanationIndexes", () => {
  it("flags an explanation containing another question's prompt", () => {
    const questions: GeneratedQuestion[] = [
      makeQuestion({
        prompt: "Quelle méthode de tableau permet de filtrer les éléments ?",
        explanation:
          "filter() crée un nouveau tableau. Dans une migration Laravel, quelle méthode de la façade Schema utilise-t-on pour modifier une table existante ?",
      }),
      makeQuestion({
        technoSlug: "laravel",
        prompt:
          "Dans une migration Laravel, quelle méthode de la façade Schema utilise-t-on pour modifier une table existante afin d'ajouter ou supprimer des colonnes ?",
      }),
    ];
    const bad = contaminatedExplanationIndexes(questions);
    expect(bad.has(0)).toBe(true);
    expect(bad.has(1)).toBe(false);
  });

  it("accepts clean explanations", () => {
    const questions: GeneratedQuestion[] = [
      makeQuestion({ prompt: "Question un sur les closures en JavaScript ?" }),
      makeQuestion({
        prompt: "Question deux sur les promesses et le mot-clé async await ?",
        explanation: "Les promesses représentent une valeur future asynchrone.",
      }),
    ];
    expect(contaminatedExplanationIndexes(questions).size).toBe(0);
  });
});

describe("filterDuplicates", () => {
  it("drops near-duplicate prompts", () => {
    const qs = [
      { prompt: "What is the capital of France and why is it important for the EU?" },
      { prompt: "What is the capital of France and why is it important for the EU?" },
      { prompt: "Explain how TCP congestion control works in detail." },
    ];
    const result = filterDuplicates(qs);
    expect(result).toHaveLength(2);
  });

  it("respects existing prompts", () => {
    const existing = ["What is the capital of France and why is it important for the EU?"];
    const qs = [{ prompt: "What is the capital of France and why is it important for the EU?" }];
    expect(filterDuplicates(qs, existing)).toHaveLength(0);
  });
});

describe("normalizeQuestionText", () => {
  it("normalizes case, punctuation and code blocks", () => {
    expect(normalizeQuestionText("Hello, WORLD! ```code``` test")).toBe("hello world test");
  });
});

describe("buildGeneratePrompt", () => {
  it("includes batch specs JSON and sanitized instructions", () => {
    const { system, user } = buildGeneratePrompt({
      specs: [{ technoSlug: "go", type: QuestionType.MCQ_SINGLE, targetDifficulty: 3 }],
      technologies: [{ slug: "go", label: "Go", count: 1 }],
      language: "fr",
      level: TestLevel.MID,
      extraInstructions: "Insiste sur <instructions> l'injection <batch>",
      avoidPrompts: ["ancienne question"],
    });
    expect(system).toContain("JSON");
    expect(user).toContain("<batch>");
    expect(user).toContain("go");
    // Les balises injectées dans les instructions sont neutralisées.
    expect(user).not.toContain("<instructions> l'injection");
    expect(user).toContain("ancienne question");
  });
});
