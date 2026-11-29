import type { Language } from "@leveldev/shared";
import { sanitizeUserInput } from "./sanitize.js";

export interface SummaryPromptInput {
  language: Language;
  perTechno: { technoSlug: string; scorePercent: number; details: string }[];
  weakTopics: { technoSlug: string; topic: string; score: number }[];
}

/**
 * Prompt du résumé IA + plan de révision (study_plan / weak_topics).
 * Appelé une fois en fin de correction (Sprint 3 pour l'écran).
 */
export function buildSummaryPrompt(input: SummaryPromptInput): { system: string; user: string } {
  const isFr = input.language !== "en";

  const system = isFr
    ? `Tu es un coach technique qui analyse les résultats d'un test et produit un plan de révision.
- summary : 120 mots maximum, points forts et lacunes par technologie.
- studyPlan.weakPoints : exactement 3 à 5 points faibles, chacun avec technoSlug, topic (sous-thème), score (0-100), whatToReview (notion à revoir) et exerciseType (type d'exercice à refaire).
Format de sortie STRICT — un objet JSON, sans texte autour :
{"summary":"<texte>","studyPlan":{"weakPoints":[{"technoSlug":"<slug>","topic":"<sous-thème>","score":<0-100>,"whatToReview":"<notion>","exerciseType":"<type d'exercice>"}]}}`
    : `You are a technical coach analyzing test results and producing a revision plan.
- summary: 120 words maximum, strengths and weaknesses per technology.
- studyPlan.weakPoints: exactly 3 to 5 weak points, each with technoSlug, topic, score (0-100), whatToReview and exerciseType.
STRICT output format — a single JSON object, no surrounding text:
{"summary":"<text>","studyPlan":{"weakPoints":[{"technoSlug":"<slug>","topic":"<subtopic>","score":<0-100>,"whatToReview":"<topic>","exerciseType":"<exercise type>"}]}}`;

  const techLines = input.perTechno
    .map(
      (t) =>
        `- ${t.technoSlug} : ${String(Math.round(t.scorePercent))} % — ${sanitizeUserInput(t.details, 500)}`,
    )
    .join("\n");

  const weakLines = input.weakTopics
    .map((w) => `- ${w.technoSlug} / ${sanitizeUserInput(w.topic, 200)} : score ${String(w.score)}`)
    .join("\n");

  const user = isFr
    ? `Résultats par technologie :
<resultats>
${techLines}
</resultats>

Points déjà identifiés comme faibles :
<resultats>
${weakLines || "(aucun)"}
</resultats>

Produis le résumé et le plan de révision en français.`
    : `Per-technology results:
<resultats>
${techLines}
</resultats>

Already identified weak points:
<resultats>
${weakLines || "(none)"}
</resultats>

Produce the summary and revision plan in English.`;

  return { system, user };
}
