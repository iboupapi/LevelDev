import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../lib/api.js";
import { Alert, BackLink, Button } from "../components/ui.js";

interface ReviewQuestion {
  id: string;
  position: number;
  type: string;
  technoSlug: string;
  difficulty: number;
  prompt: string;
  codeSnippet: string | null;
  options: { id: string; text: string }[] | null;
  correctOptionIds: string[] | null;
  referenceAnswer: string | null;
  rubric: { point: string; weight: number }[] | null;
  explanation: string | null;
}
interface Detail {
  id: string;
  title: string;
  status: string;
  isPublished: boolean;
}

export function CompanyReviewPage() {
  const { t } = useTranslation();
  const { id = "" } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const { data: detail } = useQuery({
    queryKey: ["company-test", id],
    queryFn: () => apiFetch<Detail>(`/company/tests/${id}`),
    refetchInterval: (q) => (q.state.data?.status === "GENERATING" ? 3000 : false),
  });
  const { data: questions, error } = useQuery({
    queryKey: ["company-questions", id],
    queryFn: () => apiFetch<ReviewQuestion[]>(`/company/tests/${id}/questions`),
    enabled: detail !== undefined && !detail.isPublished,
  });

  const act = async (qid: string | null, fn: () => Promise<unknown>) => {
    setBusy(qid ?? "publish");
    try {
      await fn();
      await qc.invalidateQueries({ queryKey: ["company-questions", id] });
      await qc.invalidateQueries({ queryKey: ["company-test", id] });
    } finally {
      setBusy(null);
      setConfirming(false);
    }
  };

  const publish = () =>
    act(null, async () => {
      await apiFetch(`/company/tests/${id}/publish`, { method: "POST" });
      navigate(`/company/tests/${id}/share`, { replace: true });
    });

  if (error) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <Alert kind="error">{t("company.publishedLocked")}</Alert>
      </main>
    );
  }
  if (!detail) return <main className="p-8 text-center">{t("common.loading")}</main>;

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <BackLink to="/dashboard" className="mb-4" />
      <h1 className="text-2xl font-bold">{detail.title}</h1>
      {detail.status === "GENERATING" ? (
        <p className="mt-4 text-muted-foreground">{t("company.waitGeneration")}</p>
      ) : detail.status === "FAILED" ? (
        <Alert kind="error">{t("company.failed")}</Alert>
      ) : detail.isPublished ? (
        <div className="mt-4">
          <Alert kind="info">{t("company.publishedLocked")}</Alert>
          <Button
            className="mt-4"
            onClick={() => {
              navigate(`/company/tests/${id}/share`);
            }}
          >
            {t("company.share")}
          </Button>
        </div>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted-foreground">
            {questions?.length ?? 0} {t("company.questions")}
          </p>
          <div className="mt-6 space-y-4">
            {(questions ?? []).map((q, i) => (
              <div key={q.id} className="rounded-lg border border-border bg-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="text-xs text-muted-foreground">
                    #{i + 1} · {q.type} · {q.technoSlug} · {t("tests.difficulty")} {q.difficulty}
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="secondary"
                      disabled={busy !== null}
                      onClick={() =>
                        void act(q.id, () =>
                          apiFetch(`/company/tests/${id}/questions/${q.id}/regenerate`, {
                            method: "POST",
                          }),
                        )
                      }
                    >
                      {t("company.regenerate")}
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={busy !== null}
                      onClick={() =>
                        void act(q.id, () =>
                          apiFetch(`/company/tests/${id}/questions/${q.id}`, { method: "DELETE" }),
                        )
                      }
                    >
                      {t("company.delete")}
                    </Button>
                  </div>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm">{q.prompt}</p>
                {q.codeSnippet ? (
                  <pre className="mt-2 overflow-x-auto rounded bg-muted p-2 text-xs">
                    {q.codeSnippet}
                  </pre>
                ) : null}
                {q.options?.length ? (
                  <ul className="mt-2 space-y-1 text-sm">
                    {q.options.map((o) => (
                      <li
                        key={o.id}
                        className={
                          q.correctOptionIds?.includes(o.id)
                            ? "font-medium text-emerald-600"
                            : "text-muted-foreground"
                        }
                      >
                        {q.correctOptionIds?.includes(o.id) ? "✓ " : ""}
                        {o.text}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {q.referenceAnswer ? (
                  <p className="mt-2 text-xs text-muted-foreground">
                    {t("company.referenceAnswer")} : {q.referenceAnswer}
                  </p>
                ) : null}
                {q.explanation ? (
                  <p className="mt-1 text-xs text-muted-foreground">{q.explanation}</p>
                ) : null}
              </div>
            ))}
          </div>

          <div className="mt-6 rounded-lg border border-border bg-card p-4">
            {confirming ? (
              <div className="space-y-3">
                <p className="text-sm">{t("company.publishConfirm")}</p>
                <div className="flex gap-2">
                  <Button disabled={busy !== null} onClick={() => void publish()}>
                    {t("company.publish")}
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setConfirming(false);
                    }}
                  >
                    {t("common.cancel")}
                  </Button>
                </div>
              </div>
            ) : (
              <Button
                disabled={!questions || questions.length === 0 || busy !== null}
                onClick={() => {
                  setConfirming(true);
                }}
              >
                {t("company.publish")}
              </Button>
            )}
          </div>
        </>
      )}
    </main>
  );
}
