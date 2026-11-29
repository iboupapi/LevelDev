/**
 * eval:prompts — génère 20 tests variés via le VRAI LLM (Anthropic) et les
 * écrit en markdown pour relecture humaine. Seul endroit où le vrai appel
 * LLM est utilisé. Usage : pnpm --filter @leveldev/api eval:prompts
 * Requiert ANTHROPIC_API_KEY dans .env.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Language, type QuestionTypesConfig, type TestLevel } from "@leveldev/shared";
import { getRealLlmClient } from "../modules/llm/llm.factory.js";
import { buildQuestionSpecs } from "../modules/tests/generation-plan.js";
import { generateQuestions } from "../modules/tests/question-generator.js";
import { estimateCostUsd } from "../config/constants.js";
import { getEnv } from "../config/env.js";
import type { GeneratedQuestion } from "@leveldev/shared";

const OUTPUT_DIR = join(import.meta.dirname, "..", "..", "eval-output");

interface EvalCase {
  name: string;
  technologies: { slug: string; label: string; weight: number }[];
  level: TestLevel;
  language: Language;
  questionCount: number;
  questionTypes?: QuestionTypesConfig;
  extraInstructions?: string;
}

const CASES: EvalCase[] = [
  {
    name: "go-docker-git-mid-fr",
    technologies: [
      { slug: "go", label: "Go", weight: 3 },
      { slug: "docker", label: "Docker", weight: 2 },
      { slug: "git", label: "Git", weight: 1 },
    ],
    level: "MID",
    language: "fr",
    questionCount: 10,
  },
  {
    name: "react-typescript-junior-fr",
    technologies: [
      { slug: "react", label: "React", weight: 2 },
      { slug: "typescript", label: "TypeScript", weight: 3 },
    ],
    level: "JUNIOR",
    language: "fr",
    questionCount: 8,
  },
  {
    name: "postgresql-sql-senior-en",
    technologies: [
      { slug: "postgresql", label: "PostgreSQL", weight: 3 },
      { slug: "sql", label: "SQL", weight: 2 },
    ],
    level: "SENIOR",
    language: "en",
    questionCount: 10,
  },
  {
    name: "kubernetes-devops-lead-fr",
    technologies: [
      { slug: "kubernetes", label: "Kubernetes", weight: 3 },
      { slug: "docker", label: "Docker", weight: 2 },
      { slug: "cicd", label: "CI/CD", weight: 1 },
    ],
    level: "LEAD",
    language: "fr",
    questionCount: 12,
  },
  {
    name: "python-fastapi-mid-en",
    technologies: [
      { slug: "python", label: "Python", weight: 2 },
      { slug: "fastapi", label: "FastAPI", weight: 2 },
      { slug: "postgresql", label: "PostgreSQL", weight: 1 },
    ],
    level: "MID",
    language: "en",
    questionCount: 10,
  },
  {
    name: "javascript-nodejs-beginner-fr",
    technologies: [
      { slug: "javascript", label: "JavaScript", weight: 3 },
      { slug: "nodejs", label: "Node.js", weight: 2 },
    ],
    level: "BEGINNER",
    language: "fr",
    questionCount: 8,
  },
  {
    name: "microservices-systemdesign-senior-fr",
    technologies: [
      { slug: "microservices", label: "Microservices", weight: 2 },
      { slug: "system-design", label: "System Design", weight: 3 },
      { slug: "rest", label: "REST", weight: 1 },
    ],
    level: "SENIOR",
    language: "fr",
    questionCount: 10,
    extraInstructions: "Insister sur les compromis de cohérence et la tolérance aux pannes.",
  },
  {
    name: "mysql-indexation-mid-fr",
    technologies: [
      { slug: "mysql", label: "MySQL", weight: 3 },
      { slug: "sql", label: "SQL", weight: 2 },
    ],
    level: "MID",
    language: "fr",
    questionCount: 8,
  },
  {
    name: "rust-concurrency-senior-en",
    technologies: [
      { slug: "rust", label: "Rust", weight: 2 },
      { slug: "concurrency", label: "Concurrency", weight: 2 },
    ],
    level: "SENIOR",
    language: "en",
    questionCount: 10,
  },
  {
    name: "git-githubactions-junior-fr",
    technologies: [
      { slug: "git", label: "Git", weight: 3 },
      { slug: "github-actions", label: "GitHub Actions", weight: 2 },
    ],
    level: "JUNIOR",
    language: "fr",
    questionCount: 8,
  },
  {
    name: "nestjs-typescript-mid-en",
    technologies: [
      { slug: "nestjs", label: "NestJS", weight: 2 },
      { slug: "typescript", label: "TypeScript", weight: 2 },
      { slug: "unit-testing", label: "Unit Testing", weight: 1 },
    ],
    level: "MID",
    language: "en",
    questionCount: 10,
  },
  {
    name: "redis-caching-senior-fr",
    technologies: [
      { slug: "redis", label: "Redis", weight: 2 },
      { slug: "caching", label: "Caching", weight: 2 },
      { slug: "postgresql", label: "PostgreSQL", weight: 1 },
    ],
    level: "SENIOR",
    language: "fr",
    questionCount: 10,
  },
  {
    name: "aws-senior-en",
    technologies: [
      { slug: "aws", label: "AWS", weight: 3 },
      { slug: "terraform", label: "Terraform", weight: 1 },
      { slug: "linux", label: "Linux", weight: 1 },
    ],
    level: "SENIOR",
    language: "en",
    questionCount: 10,
  },
  {
    name: "graphql-api-design-mid-fr",
    technologies: [
      { slug: "graphql", label: "GraphQL", weight: 2 },
      { slug: "api-design", label: "API Design", weight: 2 },
      { slug: "rest", label: "REST", weight: 1 },
    ],
    level: "MID",
    language: "fr",
    questionCount: 10,
  },
  {
    name: "security-owasp-mid-fr",
    technologies: [
      { slug: "security", label: "Security", weight: 2 },
      { slug: "owasp", label: "OWASP", weight: 2 },
      { slug: "jwt", label: "JWT", weight: 1 },
    ],
    level: "MID",
    language: "fr",
    questionCount: 8,
  },
  {
    name: "go-concurrency-senior-fr",
    technologies: [
      { slug: "go", label: "Go", weight: 2 },
      { slug: "concurrency", label: "Concurrency", weight: 2 },
      { slug: "microservices", label: "Microservices", weight: 1 },
    ],
    level: "SENIOR",
    language: "fr",
    questionCount: 10,
  },
  {
    name: "react-native-junior-en",
    technologies: [
      { slug: "react-native", label: "React Native", weight: 2 },
      { slug: "javascript", label: "JavaScript", weight: 2 },
    ],
    level: "JUNIOR",
    language: "en",
    questionCount: 8,
  },
  {
    name: "observability-lead-fr",
    technologies: [
      { slug: "observability", label: "Observability", weight: 2 },
      { slug: "prometheus", label: "Prometheus", weight: 1 },
      { slug: "grafana", label: "Grafana", weight: 1 },
      { slug: "reliability", label: "Reliability & SRE", weight: 1 },
    ],
    level: "LEAD",
    language: "fr",
    questionCount: 10,
  },
  {
    name: "django-python-junior-fr",
    technologies: [
      { slug: "python", label: "Python", weight: 2 },
      { slug: "django", label: "Django", weight: 2 },
      { slug: "postgresql", label: "PostgreSQL", weight: 1 },
    ],
    level: "JUNIOR",
    language: "fr",
    questionCount: 8,
  },
];

// Complète à 20 cas si nécessaire.
while (CASES.length < 20) {
  const base = CASES.at(CASES.length % 10);
  if (!base) break;
  CASES.push({ ...base, name: `${base.name}-variante-${String(CASES.length)}` });
}
CASES.length = 20;

function renderQuestion(q: GeneratedQuestion, index: number): string {
  const lines: string[] = [
    `### ${String(index)}. [${q.type}] ${q.technoSlug} (d${String(q.difficulty)})`,
    "",
    q.prompt,
    "",
  ];
  if (q.codeSnippet) {
    lines.push("```" + (q.codeLanguage ?? ""), q.codeSnippet, "```", "");
  }
  if (q.options && q.options.length > 0) {
    lines.push("**Options :**", "");
    for (const o of q.options) {
      const correct = q.correctOptionIds?.includes(o.id) ? " ✅" : "";
      lines.push(`- ${o.id}. ${o.text}${correct}`);
    }
    lines.push("");
  }
  if (q.rubric) {
    lines.push("**Rubrique :**", "");
    for (const r of q.rubric) lines.push(`- (${String(r.weight)} pts) ${r.point}`);
    lines.push("");
    if (q.referenceAnswer) lines.push(`**Réponse de référence :** ${q.referenceAnswer}`, "");
  }
  lines.push(`**Explication :** ${q.explanation}`, "");
  return lines.join("\n");
}

function renderMarkdown(c: EvalCase, questions: GeneratedQuestion[]): string {
  const techList = c.technologies.map((t) => `${t.label} (x${String(t.weight)})`).join(", ");
  const parts = [
    `# Test eval — ${c.name}`,
    "",
    `- Technos : ${techList}`,
    `- Niveau : ${c.level}`,
    `- Langue : ${c.language}`,
    `- Questions : ${String(questions.length)}`,
    c.extraInstructions ? `- Instructions : ${c.extraInstructions}` : "",
    "",
    "---",
    "",
    ...questions.flatMap((q, i) => [renderQuestion(q, i + 1)]),
  ];
  return parts.join("\n");
}

async function main() {
  const env = getEnv();
  const hasCredentials =
    env.LLM_PROVIDER === "openai-compatible"
      ? Boolean(env.LLM_BASE_URL && env.LLM_API_KEY)
      : Boolean(env.ANTHROPIC_API_KEY);
  if (!hasCredentials) {
    console.error(
      `Credentials LLM manquantes pour LLM_PROVIDER=${env.LLM_PROVIDER} — impossible de lancer eval:prompts.`,
    );
    process.exit(1);
  }
  const llm = getRealLlmClient();
  mkdirSync(OUTPUT_DIR, { recursive: true });

  let totalInput = 0;
  let totalOutput = 0;
  let totalCalls = 0;
  let failures = 0;

  for (const [i, c] of CASES.entries()) {
    const label = `[${String(i + 1)}/${String(CASES.length)}] ${c.name}`;
    try {
      const { specs, allocations } = buildQuestionSpecs({
        technologies: c.technologies,
        questionCount: c.questionCount,
        questionTypes: c.questionTypes ?? { mcqSingle: 60, mcqMulti: 15, open: 25 },
        level: c.level,
        language: c.language,
      });
      const { questions, usage } = await generateQuestions({
        llm,
        specs,
        technologies: allocations,
        language: c.language,
        level: c.level,
        extraInstructions: c.extraInstructions,
      });
      totalInput += usage.inputTokens;
      totalOutput += usage.outputTokens;
      totalCalls += usage.calls;
      writeFileSync(
        join(OUTPUT_DIR, `${String(i + 1).padStart(2, "0")}-${c.name}.md`),
        renderMarkdown(c, questions),
      );
      console.log(
        `${label} : ${String(questions.length)} questions (${String(usage.calls)} appels)`,
      );
      // Espacement pour rester sous les quotas RPM des free tiers.
      await new Promise((r) => setTimeout(r, 1500));
    } catch (err) {
      failures += 1;
      console.error(`${label} : ÉCHEC — ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  const model = env.LLM_MODEL_GENERATION;
  const cost = estimateCostUsd(model, totalInput, totalOutput);
  console.log("\n===== BILAN eval:prompts =====");
  console.log(`Tests générés : ${String(CASES.length - failures)}/${String(CASES.length)}`);
  console.log(`Appels LLM : ${String(totalCalls)}`);
  console.log(`Tokens : ${String(totalInput)} entrée / ${String(totalOutput)} sortie`);
  console.log(`Coût estimé (${model}) : $${cost.toFixed(4)}`);
  console.log(`Fichiers : ${OUTPUT_DIR}`);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
