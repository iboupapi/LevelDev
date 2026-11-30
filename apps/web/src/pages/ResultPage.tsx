import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { AttemptResultDto, AttemptResultQuestionDto } from "@leveldev/shared";
import { apiFetch, ApiError } from "../lib/api.js";
import { Alert, BackLink, Button } from "../components/ui.js";

const REPORT_REASONS = [
  "WRONG_ANSWER",
  "AMBIGUOUS",
  "TOO_EASY",
  "TOO_HARD",
  "BADLY_WRITTEN",
] as const;

interface StudyPlan {
  weakPoints?: {
    technoSlug: string;
    topic: string;
    score: number;
    whatToReview: string;
    exerciseType: string;
  }[];
}

function ReportButton({ questionId, reported }: { questionId: string; reported: boolean }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>("AMBIGUOUS");
  const [comment, setComment] = useState("");
  const [sent, setSent] = useState(reported);
  const [busy, setBusy] = useState(false);

  if (sent) {
    return <span className="text-xs text-muted-foreground">{t("result.reported")}</span>;
  }
  if (!open) {
    return (
      <button
        type="button"
        className="text-xs text-muted-foreground underline hover:text-foreground"
        onClick={() => {
          setOpen(true);
        }}
      >
        {t("result.report")}
      </button>
    );
  }

  const submit = async () => {
    setBusy(true);
    try {
      await apiFetch(`/questions/${questionId}`, {
        method: "POST",
        body: { reason, comment: comment.trim() || undefined },
      });
      setSent(true);
      setOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["attempt-result"] });
    } catch (err) {
      if (err instanceof ApiError) {
        // ignore — button stays usable
      }
      setBusy(false);
    }
  };

  return (
    <div className="mt-2 space-y-2 rounded-md border border-border p-3">
      <label className="block text-xs font-medium">{t("result.reportReason")}</label>
      <select
        className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
        value={reason}
        onChange={(e) => {
          setReason(e.target.value);
        }}
      >
        {REPORT_REASONS.map((r) => (
          <option key={r} value={r}>
            {t(`result.reasons.${r}`)}
          </option>
        ))}
      </select>
      <textarea
        className="min-h-16 w-full rounded-md border border-input bg-background px-2 py-1 text-sm"
        placeholder={t("result.reportComment")}
        value={comment}
        maxLength={1000}
        onChange={(e) => {
          setComment(e.target.value);
        }}
      />
      <div className="flex gap-2">
        <Button type="button" onClick={() => void submit()} disabled={busy}>
          {t("result.reportSubmit")}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setOpen(false);
          }}
        >
          {t("common.cancel")}
        </Button>
      </div>
    </div>
  );
}

function QuestionReview({ q, index }: { q: AttemptResultQuestionDto; index: number }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const score = q.scoreRatio === null ? null : Math.round(q.scoreRatio * 100);
  const optionText = (ids: string[] | null) =>
    (ids ?? []).map((id) => q.options.find((o) => o.id === id)?.text ?? id).join(" ; ");

  return (
    <section className="rounded-lg border border-border bg-card p-4">
      <button
        type="button"
        className="w-full text-left"
        onClick={() => {
          setOpen(!open);
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm">
            <span className="font-semibold">
              {index + 1}. {q.technoSlug}
            </span>
            <span className="text-xs text-muted-foreground">{q.type}</span>
          </div>
          <span
            className={`rounded px-2 py-0.5 text-sm font-semibold ${
              score === null
                ? "bg-muted text-muted-foreground"
                : score >= 60
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                  : "bg-destructive/10 text-destructive"
            }`}
          >
            {score === null ? "—" : `${String(score)} %`}
          </span>
        </div>
        {!open ? <p className="mt-1 line-clamp-2 text-sm">{q.prompt}</p> : null}
      </button>

      {open ? (
        <div className="mt-3 space-y-3 border-t border-border pt-3 text-sm">
          <p className="whitespace-pre-wrap">{q.prompt}</p>
          {q.codeSnippet ? (
            <pre className="overflow-x-auto rounded-md bg-muted p-3 text-xs">
              <code>{q.codeSnippet}</code>
            </pre>
          ) : null}

          <div>
            <div className="font-medium">{t("result.yourAnswer")}</div>
            <div className="mt-1 whitespace-pre-wrap text-muted-foreground">
              {q.yourAnswer?.textAnswer ??
                (q.yourAnswer?.selectedOptionIds.length
                  ? optionText(q.yourAnswer.selectedOptionIds)
                  : "—")}
            </div>
          </div>

          {q.type !== "OPEN" && q.correctOptionIds ? (
            <div>
              <div className="font-medium">{t("result.correctAnswer")}</div>
              <div className="mt-1 whitespace-pre-wrap">{optionText(q.correctOptionIds)}</div>
            </div>
          ) : null}
          {q.type === "OPEN" && q.referenceAnswer ? (
            <div>
              <div className="font-medium">{t("result.correctAnswer")}</div>
              <div className="mt-1 whitespace-pre-wrap text-muted-foreground">
                {q.referenceAnswer}
              </div>
            </div>
          ) : null}

          {q.rubric && q.rubric.length > 0 ? (
            <div>
              <div className="font-medium">Rubric</div>
              <ul className="mt-1 list-inside list-disc text-muted-foreground">
                {q.rubric.map((r, i) => (
                  <li key={i}>
                    {r.point} ({r.weight})
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {q.feedback ? (
            <div>
              <div className="font-medium">{t("result.feedback")}</div>
              <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{q.feedback}</p>
            </div>
          ) : null}

          <ReportButton questionId={q.id} reported={q.myReport !== null} />
        </div>
      ) : null}
    </section>
  );
}

export function ResultPage() {
  const { t } = useTranslation();
  const { attemptId = "" } = useParams<{ attemptId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [retesting, setRetesting] = useState(false);

  const { data, error } = useQuery({
    queryKey: ["attempt-result", attemptId],
    queryFn: () => apiFetch<AttemptResultDto | { status: string }>(`/attempts/${attemptId}/result`),
    refetchInterval: (query) => {
      const d = query.state.data as { status?: string } | undefined;
      return d?.status === "SUBMITTED" || d?.status === "GRADING" ? 2000 : false;
    },
  });

  if (error) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <Alert kind="error">{t("common.error")}</Alert>
      </main>
    );
  }
  if (!data) {
    return <main className="p-8 text-center">{t("common.loading")}</main>;
  }

  const statusOnly = "status" in data && !("questions" in data);
  if (statusOnly) {
    const status = data.status;
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <Alert kind="info">
          {status === "EXPIRED" ? t("attempt.expired") : t("attempt.grading")}
        </Alert>
      </main>
    );
  }

  const result = data;
  const studyPlan = result.studyPlan as StudyPlan | null;
  const weakPoints = studyPlan?.weakPoints ?? [];
  const hasWeakTopics = Array.isArray(result.weakTopics) && result.weakTopics.length > 0;

  const onRetest = async () => {
    setRetesting(true);
    try {
      const res = await apiFetch<{ testId: string }>(`/attempts/${attemptId}/retest`, {
        method: "POST",
      });
      navigate(`/tests/${res.testId}`, { replace: true });
    } catch {
      setRetesting(false);
    }
  };

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <BackLink to="/dashboard" className="mb-4" />
      <h1 className="text-2xl font-bold">
        {t("result.title")} — {result.test.title}
      </h1>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="rounded-lg border border-border bg-card p-5">
          <div className="text-sm text-muted-foreground">{t("result.score")}</div>
          <div className="text-4xl font-bold">{result.scorePercent ?? 0} %</div>
        </div>
        <div className="rounded-lg border border-border bg-card p-5">
          <div className="text-sm text-muted-foreground">{t("tests.level")}</div>
          <div className="text-lg font-semibold">{t(`levels.${result.test.level}`)}</div>
          <div className="text-xs text-muted-foreground">{result.test.language.toUpperCase()}</div>
        </div>
      </div>

      {result.xpEarned !== null || result.newBadges.length > 0 ? (
        <div className="mt-4 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-4">
          {result.xpEarned !== null ? (
            <div className="font-semibold text-emerald-700 dark:text-emerald-400">
              {t("result.xpEarned", { xp: result.xpEarned })}
            </div>
          ) : null}
          {result.newBadges.length > 0 ? (
            <div className="mt-1 text-sm">
              {t("result.badgeUnlocked")} :{" "}
              {result.newBadges.map((b) => t(`badgeNames.${b}`)).join(", ")}
            </div>
          ) : null}
        </div>
      ) : null}

      {result.status === "GRADED" && hasWeakTopics ? (
        <div className="mt-4">
          <Button variant="secondary" onClick={() => void onRetest()} disabled={retesting}>
            {retesting ? t("result.retestCreating") : t("result.retest")}
          </Button>
        </div>
      ) : null}

      {result.scoreBreakdown && result.scoreBreakdown.length > 0 ? (
        <div className="mt-4 rounded-lg border border-border bg-card p-5">
          <h2 className="font-semibold">{t("tests.technologies")}</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {result.scoreBreakdown.map((b) => (
              <li key={b.technoSlug} className="flex items-center gap-3">
                <span className="w-32 truncate">{b.technoSlug}</span>
                <div className="h-2 flex-1 rounded bg-muted">
                  <div
                    className="h-2 rounded bg-primary"
                    style={{ width: `${String(Math.min(100, b.score))}%` }}
                  />
                </div>
                <span className="w-10 text-right font-medium">{b.score} %</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {result.aiSummary ? (
        <div className="mt-4 rounded-lg border border-border bg-card p-5">
          <h2 className="font-semibold">{t("result.summary")}</h2>
          <p className="mt-2 whitespace-pre-wrap text-sm">{result.aiSummary}</p>
        </div>
      ) : null}

      {weakPoints.length > 0 ? (
        <div className="mt-4 rounded-lg border border-border bg-card p-5">
          <h2 className="font-semibold">{t("result.studyPlan")}</h2>
          <ul className="mt-2 space-y-3 text-sm">
            {weakPoints.map((w, i) => (
              <li key={i} className="rounded-md bg-muted p-3">
                <div className="flex items-center justify-between">
                  <span className="font-medium">
                    {w.technoSlug} — {w.topic}
                  </span>
                  <span className="text-xs text-muted-foreground">{w.score} %</span>
                </div>
                <p className="mt-1 text-muted-foreground">{w.whatToReview}</p>
                <p className="text-xs text-muted-foreground">{w.exerciseType}</p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <h2 className="mt-8 font-semibold">{t("result.review")}</h2>
      <div className="mt-3 space-y-3">
        {result.questions.map((q, i) => (
          <QuestionReview key={q.id} q={q} index={i} />
        ))}
      </div>

      <div className="mt-8">
        <Button
          variant="secondary"
          onClick={() => {
            void queryClient.invalidateQueries({ queryKey: ["attempt-result"] });
          }}
        >
          {t("common.retry")}
        </Button>
      </div>
    </main>
  );
}
