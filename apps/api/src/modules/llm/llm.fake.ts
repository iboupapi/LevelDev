import {
  QuestionType,
  type GeneratedQuestion,
  type GradingOutput,
  type SummaryOutput,
} from "@leveldev/shared";
import type { GenerateJsonOptions, LlmClient, LlmResult, Usage } from "./llm.client.js";

interface BatchSpecEntry {
  technoSlug: string;
  type: string;
  targetDifficulty: number;
}

const FIXED_USAGE: Usage = { inputTokens: 1200, outputTokens: 800 };

// Sous-thèmes variés pour que les prompts factices ne soient pas dédupliqués.
const FAKE_TOPICS = [
  "closures",
  "promesses",
  "événements",
  "prototype",
  "asynchrone",
  "mémoïsation",
  "debounce",
  "immutabilité",
  "générateurs",
  "modules",
  "typage",
  "tests",
  "erreurs",
  "cache",
  "files d'attente",
  "rendu",
  "état",
  "routing",
  "hooks",
  "sécurité",
];

function topicFor(id: number): string {
  return FAKE_TOPICS[id % FAKE_TOPICS.length] ?? "generic";
}

const MCQ_SINGLE_TEMPLATES = [
  "quelle est la bonne pratique principale ?",
  "que doit-on privilégier dans ce contexte ?",
  "laquelle de ces affirmations est correcte ?",
  "quel comportement est attendu ?",
];
const MCQ_MULTI_TEMPLATES = [
  "sélectionnez les deux bonnes réponses.",
  "cochez les deux affirmations exactes.",
  "identifiez les deux options valides.",
];
const OPEN_TEMPLATES = [
  "expliquez le concept et donnez un exemple.",
  "décrivez le fonctionnement et ses limites.",
  "comparez les approches possibles et justifiez.",
];

let counter = 0;

function nextId(): number {
  counter += 1;
  return counter;
}

function buildMcqSingle(spec: BatchSpecEntry): GeneratedQuestion {
  const id = nextId();
  return {
    type: QuestionType.MCQ_SINGLE,
    technoSlug: spec.technoSlug,
    difficulty: spec.targetDifficulty as 1 | 2 | 3 | 4 | 5,
    prompt: `Question factice ${String(id)} sur ${spec.technoSlug}/${topicFor(id)} : ${MCQ_SINGLE_TEMPLATES[id % MCQ_SINGLE_TEMPLATES.length] ?? ""}`,
    options: [
      { id: "a", text: "Option correcte A" },
      { id: "b", text: "Option plausible B" },
      { id: "c", text: "Option plausible C" },
      { id: "d", text: "Option plausible D" },
    ],
    correctOptionIds: ["a"],
    explanation: "L'option A est la bonne réponse dans cette fixture.",
  };
}

function buildMcqMulti(spec: BatchSpecEntry): GeneratedQuestion {
  const id = nextId();
  return {
    type: QuestionType.MCQ_MULTI,
    technoSlug: spec.technoSlug,
    difficulty: spec.targetDifficulty as 1 | 2 | 3 | 4 | 5,
    prompt: `Question multiple factice ${String(id)} sur ${spec.technoSlug}/${topicFor(id)} : ${MCQ_MULTI_TEMPLATES[id % MCQ_MULTI_TEMPLATES.length] ?? ""}`,
    options: [
      { id: "a", text: "Bonne réponse 1" },
      { id: "b", text: "Bonne réponse 2" },
      { id: "c", text: "Mauvaise réponse plausible" },
      { id: "d", text: "Mauvaise réponse plausible" },
      { id: "e", text: "Mauvaise réponse plausible" },
    ],
    correctOptionIds: ["a", "b"],
    explanation: "Les options A et B sont correctes.",
  };
}

function buildOpen(spec: BatchSpecEntry): GeneratedQuestion {
  const id = nextId();
  return {
    type: QuestionType.OPEN,
    technoSlug: spec.technoSlug,
    difficulty: spec.targetDifficulty as 1 | 2 | 3 | 4 | 5,
    prompt: `Question ouverte factice ${String(id)} sur ${spec.technoSlug}/${topicFor(id)} : ${OPEN_TEMPLATES[id % OPEN_TEMPLATES.length] ?? ""}`,
    codeSnippet: "// exemple de code\nfunction example() { return 42; }",
    codeLanguage: "typescript",
    rubric: [
      { point: "Définition correcte du concept", weight: 40 },
      { point: "Exemple pertinent", weight: 30 },
      { point: "Limites et cas limites mentionnés", weight: 30 },
    ],
    referenceAnswer: "Réponse de référence factice pour les tests.",
    explanation: "Réponse attendue : définition + exemple + limites.",
  };
}

function buildFakeQuestions(user: string): GeneratedQuestion[] {
  const match = /<batch>([\s\S]*?)<\/batch>/.exec(user);
  let specs: BatchSpecEntry[] = [];
  if (match?.[1]) {
    try {
      specs = JSON.parse(match[1]) as BatchSpecEntry[];
    } catch {
      specs = [];
    }
  }
  if (specs.length === 0) {
    specs = [{ technoSlug: "generic", type: QuestionType.MCQ_SINGLE, targetDifficulty: 3 }];
  }
  return specs.map((spec) => {
    switch (spec.type) {
      case QuestionType.MCQ_MULTI:
        return buildMcqMulti(spec);
      case QuestionType.OPEN:
        return buildOpen(spec);
      default:
        return buildMcqSingle(spec);
    }
  });
}

function buildFakeGrade(): GradingOutput {
  return {
    scoreRatio: 0.7,
    matchedPoints: ["Point attendu couvert"],
    missingPoints: ["Point manquant"],
    feedback: "Réponse globalement correcte avec des manques sur les limites.",
  };
}

function buildFakeSummary(): SummaryOutput {
  return {
    summary: "Bon niveau général avec des lacunes sur les bonnes pratiques.",
    studyPlan: {
      weakPoints: [
        {
          technoSlug: "generic",
          topic: "gestion d'erreurs",
          score: 40,
          whatToReview: "Relire la gestion d'erreurs et les patterns de retry.",
          exerciseType: "QCM et questions ouvertes",
        },
        {
          technoSlug: "generic",
          topic: "tests unitaires",
          score: 55,
          whatToReview: "Revoir les types de tests et leur portée.",
          exerciseType: "QCM",
        },
        {
          technoSlug: "generic",
          topic: "performance",
          score: 60,
          whatToReview: "Revoir les bases de profiling et d'indexation.",
          exerciseType: "questions ouvertes",
        },
      ],
    },
  };
}

/**
 * Client LLM factice pour les tests automatisés : retourne des fixtures
 * déterministes conformes aux schémas, sans aucun appel réseau.
 */
export class FakeLlmClient implements LlmClient {
  async generateJson<T>(opts: GenerateJsonOptions<T>): Promise<LlmResult<T>> {
    let data: unknown;
    switch (opts.purpose) {
      case "GENERATE":
        data = { questions: buildFakeQuestions(opts.user) };
        break;
      case "GRADE":
        data = buildFakeGrade();
        break;
      case "SUMMARY":
        data = buildFakeSummary();
        break;
    }
    const parsed = opts.schema.parse(data);
    return { data: parsed, usage: FIXED_USAGE };
  }
}
