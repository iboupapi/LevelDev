import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronLeft, ChevronRight, Flag, Timer } from "lucide-react";
import type { AttemptDto, AttemptQuestionDto } from "@leveldev/shared";
import { apiFetch } from "../lib/api.js";
import { Alert, Button, CodeBlock, technoStyle } from "../components/ui.js";

function formatTime(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

interface Answer {
  selectedOptionIds: string[];
  textAnswer: string;
}

export function AttemptPage() {
  const { t } = useTranslation();
  const { attemptId = "" } = useParams<{ attemptId: string }>();
  const navigate = useNavigate();
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [reviewFlags, setReviewFlags] = useState<Set<string>>(new Set());
  const [currentIndex, setCurrentIndex] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [savedAt, setSavedAt] = useState<number | null>(null);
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
  // Durée totale ≈ temps restant au premier affichage (pas de createdAt dans le DTO).
  const initialRemaining = useRef<number | null>(null);
  const remaining = deadlineMs - now;
  if (attempt && initialRemaining.current === null) {
    initialRemaining.current = deadlineMs - Date.now();
  }
  const totalMs = initialRemaining.current ?? 0;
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

  // Perte de concentration : onglet caché ou fenêtre qui perd le focus.
  // Chaque événement est signalé à l'API (pénalité XP à la correction).
  useEffect(() => {
    if (attempt?.status !== "IN_PROGRESS") return;
    let lastReport = 0;
    const report = () => {
      const nowMs = Date.now();
      if (nowMs - lastReport < 5000) return;
      lastReport = nowMs;
      void apiFetch(`/attempts/${attemptId}/focus-loss`, { method: "POST" }).catch(() => undefined);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") report();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", report);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", report);
    };
  }, [attempt?.status, attemptId]);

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
      })
        .then(() => {
          setSavedAt(Date.now());
        })
        .catch(() => undefined);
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

  const toggleReview = (questionId: string) => {
    setReviewFlags((prev) => {
      const next = new Set(prev);
      if (next.has(questionId)) {
        next.delete(questionId);
      } else {
        next.add(questionId);
      }
      return next;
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
      <main className="flex min-h-screen items-center justify-center bg-background px-4">
        <Alert kind="error">{t("common.error")}</Alert>
      </main>
    );
  }
  if (!attempt) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background">
        <p className="text-muted-foreground">{t("common.loading")}</p>
      </main>
    );
  }
  if (attempt.status !== "IN_PROGRESS") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4">
        <Alert kind="info">
          {attempt.status === "EXPIRED" ? t("attempt.expired") : t("attempt.grading")}
        </Alert>
        <Button
          onClick={() => {
            navigate(`/attempts/${attemptId}/result`, { replace: true });
          }}
        >
          {t("tests.viewResult")}
        </Button>
      </main>
    );
  }

  const questions = attempt.questions;
  const q = questions[Math.min(currentIndex, questions.length - 1)];
  const answer = q ? (answers[q.id] ?? { selectedOptionIds: [], textAnswer: "" }) : null;

  const isAnswered = (question: AttemptQuestionDto) => {
    const a = answers[question.id];
    return a !== undefined && (a.selectedOptionIds.length > 0 || a.textAnswer.trim().length > 0);
  };
  const answeredCount = questions.filter(isAnswered).length;

  // Minuteur : orange sous 20 % du temps total, rouge sous 2 minutes.
  const timeRatio = totalMs > 0 ? Math.max(0, remaining / totalMs) : 0;
  const timerTone =
    remaining <= 120_000
      ? "text-destructive"
      : timeRatio < 0.2
        ? "text-warning"
        : "text-foreground";
  const progressPct = questions.length > 0 ? (answeredCount / questions.length) * 100 : 0;

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* Barre du haut : titre, progression, minuteur */}
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-3xl items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-sm font-semibold sm:text-base">{attempt.test.title}</h1>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${String(progressPct)}%` }}
              />
            </div>
          </div>
          <div
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-mono text-sm font-semibold tabular-nums ${timerTone}`}
          >
            <Timer className="h-4 w-4" aria-hidden="true" />
            {formatTime(remaining)}
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-6">
        {error ? <Alert kind="error">{error}</Alert> : null}

        {/* Navigateur de questions */}
        <nav aria-label={t("attempt.question")} className="mb-4">
          <div className="flex flex-wrap gap-1.5">
            {questions.map((question, i) => {
              const answered = isAnswered(question);
              const flagged = reviewFlags.has(question.id);
              const active = i === currentIndex;
              return (
                <button
                  key={question.id}
                  type="button"
                  onClick={() => {
                    setCurrentIndex(i);
                  }}
                  aria-label={`${t("attempt.question")} ${String(i + 1)}`}
                  aria-current={active ? "true" : undefined}
                  className={`relative flex h-9 w-9 items-center justify-center rounded-lg border font-mono text-sm font-medium transition ${
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : answered
                        ? "border-primary/40 bg-primary/10 text-primary"
                        : "border-border bg-card text-muted-foreground hover:border-primary/50"
                  }`}
                >
                  {i + 1}
                  {flagged ? (
                    <Flag
                      className={`absolute -right-1 -top-1 h-3 w-3 ${active ? "text-primary-foreground" : "text-warning"}`}
                      fill="currentColor"
                      aria-hidden="true"
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Question courante */}
        {q && answer ? (
          <section className="flex-1 rounded-2xl border border-border bg-card p-5 sm:p-6">
            <div className="mb-3 flex flex-wrap items-center gap-2 font-mono text-xs text-muted-foreground">
              <span
                className="rounded-full border px-2 py-0.5 text-[11px] font-medium"
                style={technoStyle(q.technoSlug)}
              >
                {q.technoSlug}
              </span>
              <span>
                {t("attempt.question")} {currentIndex + 1} {t("attempt.of")} {questions.length}
              </span>
              <span>·</span>
              <span>
                {q.points} {t("result.points")}
              </span>
            </div>

            <p className="whitespace-pre-wrap text-base leading-relaxed">{q.prompt}</p>
            {q.codeSnippet ? (
              <CodeBlock
                code={q.codeSnippet}
                label={q.codeLanguage ?? undefined}
                className="mt-4"
              />
            ) : null}

            {q.type === "OPEN" ? (
              <div className="mt-5">
                <label className="mb-1.5 block text-sm font-medium">
                  {t("attempt.writeAnswer")}
                </label>
                <textarea
                  className="min-h-40 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                  value={answer.textAnswer}
                  disabled={expired}
                  onChange={(e) => {
                    onAnswer(q, { textAnswer: e.target.value });
                  }}
                />
              </div>
            ) : (
              <div
                className="mt-5 space-y-2.5"
                role="group"
                aria-label={t("attempt.selectOptions")}
              >
                <div className="text-sm font-medium">{t("attempt.selectOptions")}</div>
                {q.options.map((opt) => {
                  const checked = answer.selectedOptionIds.includes(opt.id);
                  return (
                    <label
                      key={opt.id}
                      className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 text-sm transition ${
                        checked
                          ? "border-primary bg-primary/10"
                          : "border-border bg-background hover:border-primary/50"
                      } ${expired ? "pointer-events-none opacity-60" : ""}`}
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
                        className="sr-only"
                      />
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                          checked
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-card"
                        }`}
                        aria-hidden="true"
                      >
                        {checked ? <Check className="h-3.5 w-3.5" /> : null}
                      </span>
                      <span className="whitespace-pre-wrap">{opt.text}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </section>
        ) : null}

        {/* Navigation + actions */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setCurrentIndex((i) => Math.max(0, i - 1));
              }}
              disabled={currentIndex === 0}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              {t("common.previous")}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setCurrentIndex((i) => Math.min(questions.length - 1, i + 1));
              }}
              disabled={currentIndex >= questions.length - 1}
            >
              {t("common.next")}
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
            {q ? (
              <Button
                variant={reviewFlags.has(q.id) ? "warning" : "ghost"}
                onClick={() => {
                  toggleReview(q.id);
                }}
                aria-pressed={reviewFlags.has(q.id)}
              >
                <Flag className="h-4 w-4" aria-hidden="true" />
                {t("attempt.reviewLater")}
              </Button>
            ) : null}
          </div>

          <div className="flex items-center gap-3">
            {savedAt !== null ? (
              <span className="flex items-center gap-1 text-xs text-success">
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                {t("attempt.saved")}
              </span>
            ) : null}
            <span className="font-mono text-xs text-muted-foreground">
              {answeredCount}/{questions.length} {t("attempt.answered")}
            </span>
            {confirming ? (
              <div className="flex items-center gap-2">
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
        </div>
      </main>
    </div>
  );
}
