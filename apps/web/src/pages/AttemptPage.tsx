import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import type { AttemptDto, AttemptQuestionDto } from "@leveldev/shared";
import { apiFetch } from "../lib/api.js";
import { Alert, BackLink, Button } from "../components/ui.js";

function formatTime(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function AttemptPage() {
  const { t } = useTranslation();
  const { attemptId = "" } = useParams<{ attemptId: string }>();
  const navigate = useNavigate();
  const [answers, setAnswers] = useState<
    Record<string, { selectedOptionIds: string[]; textAnswer: string }>
  >({});
  const [now, setNow] = useState(Date.now());
  const [submitting, setSubmitting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saveTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const { data: attempt, error: loadError } = useQuery({
    queryKey: ["attempt", attemptId],
    queryFn: () => apiFetch<AttemptDto>(`/attempts/${attemptId}`),
    refetchInterval: (query) => (query.state.data?.status === "IN_PROGRESS" ? 30_000 : false),
  });

  useEffect(() => {
    if (!attempt?.answers) return;
    setAnswers((prev) => {
      if (Object.keys(prev).length > 0) return prev;
      const next: typeof prev = {};
      for (const [qid, a] of Object.entries(attempt.answers)) {
        next[qid] = {
          selectedOptionIds: a.selectedOptionIds,
          textAnswer: a.textAnswer ?? "",
        };
      }
      return next;
    });
  }, [attempt?.answers]);

  const deadlineMs = useMemo(
    () => (attempt ? new Date(attempt.deadlineAt).getTime() : 0),
    [attempt],
  );
  const remaining = deadlineMs - now;
  const expired = attempt?.status === "EXPIRED" || remaining <= 0;

  useEffect(() => {
    if (attempt?.status !== "IN_PROGRESS") return;
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, [attempt?.status]);

  const persist = (
    questionId: string,
    value: { selectedOptionIds: string[]; textAnswer: string },
  ) => {
    const existing = saveTimers.current[questionId];
    if (existing) clearTimeout(existing);
    saveTimers.current[questionId] = setTimeout(() => {
      void apiFetch(`/attempts/${attemptId}/questions/${questionId}/answer`, {
        method: "PUT",
        body: {
          selectedOptionIds: value.selectedOptionIds,
          textAnswer: value.textAnswer || undefined,
        },
      }).catch(() => undefined);
    }, 600);
  };

  const onAnswer = (
    q: AttemptQuestionDto,
    value: { selectedOptionIds?: string[]; textAnswer?: string },
  ) => {
    setAnswers((prev) => {
      const current = prev[q.id] ?? { selectedOptionIds: [], textAnswer: "" };
      const next = {
        selectedOptionIds: value.selectedOptionIds ?? current.selectedOptionIds,
        textAnswer: value.textAnswer ?? current.textAnswer,
      };
      persist(q.id, next);
      return { ...prev, [q.id]: next };
    });
  };

  const onSubmit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch(`/attempts/${attemptId}/submit`, { method: "POST" });
      navigate(`/attempts/${attemptId}/result`, { replace: true });
    } catch {
      setError(t("common.error"));
      setSubmitting(false);
      setConfirming(false);
    }
  };

  if (loadError) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <Alert kind="error">{t("common.error")}</Alert>
      </main>
    );
  }
  if (!attempt) {
    return <main className="p-8 text-center">{t("common.loading")}</main>;
  }
  if (attempt.status !== "IN_PROGRESS") {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <Alert kind="info">
          {attempt.status === "EXPIRED" ? t("attempt.expired") : t("attempt.grading")}
        </Alert>
        {attempt.status !== "IN_PROGRESS" ? (
          <Button
            className="mt-4"
            onClick={() => {
              navigate(`/attempts/${attemptId}/result`, { replace: true });
            }}
          >
            {t("tests.viewResult")}
          </Button>
        ) : null}
      </main>
    );
  }

  const answeredCount = attempt.questions.filter((q) => {
    const a = answers[q.id];
    return a && (a.selectedOptionIds.length > 0 || a.textAnswer.trim().length > 0);
  }).length;

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <BackLink to="/dashboard" className="mb-4" />
      <header className="flex items-center justify-between border-b border-border pb-4">
        <div>
          <h1 className="text-xl font-bold">{attempt.test.title}</h1>
          <p className="text-sm text-muted-foreground">
            {answeredCount}/{attempt.questions.length} {t("attempt.answered")}
          </p>
        </div>
        <div
          className={`rounded-md px-3 py-1 font-mono text-lg font-semibold ${
            remaining < 60_000 ? "bg-destructive/10 text-destructive" : "bg-muted"
          }`}
        >
          {formatTime(remaining)}
        </div>
      </header>

      <div className="mt-6 space-y-8">
        {attempt.questions.map((q, i) => {
          const answer = answers[q.id] ?? { selectedOptionIds: [], textAnswer: "" };
          return (
            <section key={q.id} className="rounded-lg border border-border bg-card p-5">
              <div className="mb-3 flex items-center gap-2 text-xs text-muted-foreground">
                <span className="font-semibold">
                  {t("attempt.question")} {i + 1} {t("attempt.of")} {attempt.questions.length}
                </span>
                <span>·</span>
                <span>{q.technoSlug}</span>
                <span>·</span>
                <span>
                  {q.points} {t("result.points")}
                </span>
              </div>
              <p className="whitespace-pre-wrap text-base">{q.prompt}</p>
              {q.codeSnippet ? (
                <pre className="mt-3 overflow-x-auto rounded-md bg-muted p-3 text-sm">
                  <code className={q.codeLanguage ?? ""}>{q.codeSnippet}</code>
                </pre>
              ) : null}

              {q.type === "OPEN" ? (
                <div className="mt-4">
                  <label className="mb-1 block text-sm font-medium">
                    {t("attempt.writeAnswer")}
                  </label>
                  <textarea
                    className="min-h-32 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={answer.textAnswer}
                    disabled={expired}
                    onChange={(e) => {
                      onAnswer(q, { textAnswer: e.target.value });
                    }}
                  />
                </div>
              ) : (
                <fieldset className="mt-4 space-y-2">
                  <legend className="text-sm font-medium">{t("attempt.selectOptions")}</legend>
                  {q.options.map((opt) => {
                    const checked = answer.selectedOptionIds.includes(opt.id);
                    return (
                      <label
                        key={opt.id}
                        className="flex cursor-pointer items-start gap-2 rounded-md border border-border px-3 py-2 text-sm hover:bg-muted"
                      >
                        <input
                          type={q.type === "MCQ_SINGLE" ? "radio" : "checkbox"}
                          name={`q-${q.id}`}
                          checked={checked}
                          disabled={expired}
                          onChange={(e) => {
                            if (q.type === "MCQ_SINGLE") {
                              onAnswer(q, { selectedOptionIds: [opt.id] });
                            } else {
                              const next = e.target.checked
                                ? [...answer.selectedOptionIds, opt.id]
                                : answer.selectedOptionIds.filter((x) => x !== opt.id);
                              onAnswer(q, { selectedOptionIds: next });
                            }
                          }}
                          className="mt-0.5"
                        />
                        <span className="whitespace-pre-wrap">{opt.text}</span>
                      </label>
                    );
                  })}
                </fieldset>
              )}
            </section>
          );
        })}
      </div>

      <div className="sticky bottom-0 mt-8 border-t border-border bg-background py-4">
        {error ? <Alert kind="error">{error}</Alert> : null}
        {confirming ? (
          <div className="flex items-center gap-3">
            <span className="text-sm">{t("attempt.confirmSubmit")}</span>
            <Button onClick={() => void onSubmit()} disabled={submitting}>
              {submitting ? t("common.loading") : t("attempt.submit")}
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
        ) : (
          <Button
            onClick={() => {
              setConfirming(true);
            }}
            disabled={expired || submitting}
          >
            {t("attempt.submit")}
          </Button>
        )}
      </div>
    </main>
  );
}
