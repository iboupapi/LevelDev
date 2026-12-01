import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "../lib/api.js";
import { Alert } from "../components/ui.js";

interface AttemptDetail {
  id: string;
  candidateName: string;
  candidateEmail: string;
  status: string;
  scorePercent: number | null;
  scoreBreakdown: { technoSlug: string; score: number }[] | null;
  aiSummary: string | null;
  answers: {
    questionId: string;
    prompt: string;
    type: string;
    technoSlug: string;
    options: { id: string; text: string }[] | null;
    correctOptionIds: string[] | null;
    referenceAnswer: string | null;
    selectedOptionIds: string[] | null;
    textAnswer: string | null;
    scoreRatio: number | null;
    feedback: string | null;
  }[];
}

export function CompanyAttemptPage() {
  const { t } = useTranslation();
  const { attemptId = "" } = useParams<{ attemptId: string }>();
  const { data, error } = useQuery({
    queryKey: ["company-attempt", attemptId],
    queryFn: () => apiFetch<AttemptDetail>(`/company/attempts/${attemptId}`),
  });

  if (error) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <Alert kind="error">{t("common.error")}</Alert>
      </main>
    );
  }
  if (!data) return <main className="p-8 text-center">{t("common.loading")}</main>;

  const optionText = (a: AttemptDetail["answers"][number], id: string) =>
    a.options?.find((o) => o.id === id)?.text ?? id;

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <Link to="/dashboard" className="text-sm text-primary hover:underline">
        ← {t("company.backToResults")}
      </Link>
      <h1 className="mt-2 text-2xl font-bold">{data.candidateName}</h1>
      <p className="text-sm text-muted-foreground">{data.candidateEmail}</p>
      <div className="mt-4 flex gap-6 text-sm">
        <span>
          {t("company.score")} :{" "}
          <strong className="font-mono">
            {data.scorePercent === null ? "—" : `${String(data.scorePercent)} %`}
          </strong>
        </span>
        <span>{data.status}</span>
      </div>
      {data.aiSummary ? (
        <div className="mt-4 rounded-lg border border-border bg-card p-4">
          <h2 className="font-semibold">{t("company.aiSummary")}</h2>
          <p className="mt-1 whitespace-pre-wrap text-sm">{data.aiSummary}</p>
        </div>
      ) : null}

      <div className="mt-6 space-y-4">
        {data.answers.map((a, i) => (
          <div key={a.questionId} className="rounded-lg border border-border bg-card p-4">
            <div className="font-mono text-xs text-muted-foreground">
              #{i + 1} · {a.type} · {a.technoSlug}
              {a.scoreRatio !== null ? ` · ${String(Math.round(a.scoreRatio * 100))} %` : ""}
            </div>
            <p className="mt-1 whitespace-pre-wrap text-sm">{a.prompt}</p>
            <div className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
              <div>
                <div className="text-xs font-medium text-muted-foreground">
                  {t("company.yourAnswer")}
                </div>
                <div>
                  {a.type === "OPEN"
                    ? (a.textAnswer ?? "—")
                    : (a.selectedOptionIds ?? []).map(optionText.bind(null, a)).join(", ") || "—"}
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-muted-foreground">
                  {t("company.correctAnswer")}
                </div>
                <div>
                  {a.correctOptionIds?.length
                    ? a.correctOptionIds.map(optionText.bind(null, a)).join(", ")
                    : (a.referenceAnswer ?? "—")}
                </div>
              </div>
            </div>
            {a.feedback ? (
              <p className="mt-2 text-xs text-muted-foreground">
                {t("company.feedback")} : {a.feedback}
              </p>
            ) : null}
          </div>
        ))}
      </div>
    </main>
  );
}
