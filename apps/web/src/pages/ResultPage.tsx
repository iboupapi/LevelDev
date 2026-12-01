import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Award, ChevronDown, RotateCcw, ThumbsDown, ThumbsUp, TrendingUp } from "lucide-react";
import type { AttemptResultDto, AttemptResultQuestionDto, ProgressDto } from "@leveldev/shared";
import { XP_RULES } from "@leveldev/shared";
import { apiFetch, ApiError } from "../lib/api.js";
import { useAuth } from "../lib/auth.js";
import {
  Alert,
  BackLink,
  Badge,
  Button,
  Card,
  CodeBlock,
  StatusPill,
  technoStyle,
} from "../components/ui.js";
import type { StatusTone } from "../components/ui.js";
import { levelForXp } from "../components/LevelLadder.js";

const REPORT_REASONS = [
  "WRONG_ANSWER",
  "AMBIGUOUS",
  "TOO_EASY",
  "TOO_HARD",
  "BADLY_WRITTEN",
] as const;

/** Compteur animé 0 → target (ease-out), instantané si reduced-motion. */
function useCountUp(target: number, duration = 900): number {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setValue(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (ts: number) => {
      const p = Math.min(1, (ts - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setValue(Math.round(target * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
    };
  }, [target, duration]);
  return value;
}

function scoreTone(score: number): StatusTone {
  if (score >= 70) return "success";
  if (score >= 40) return "warning";
  return "danger";
}

const RING_TONE: Record<StatusTone, string> = {
  success: "stroke-success",
  warning: "stroke-warning",
  danger: "stroke-destructive",
  muted: "stroke-muted",
  primary: "stroke-primary",
};

function ScoreRing({ score, size = 148 }: { score: number; size?: number }) {
  const stroke = 12;
  const r = (size - stroke) / 2 - 4;
  const c = 2 * Math.PI * r;
  const pct = Math.min(100, Math.max(0, score));
  const tone = scoreTone(pct);
  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${String(pct)} %`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${String(size)} ${String(size)}`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          className="stroke-muted"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          className={`${RING_TONE[tone]} transition-[stroke-dashoffset] duration-1000`}
          strokeDasharray={c}
          strokeDashoffset={c - (pct / 100) * c}
          transform={`rotate(-90 ${String(size / 2)} ${String(size / 2)})`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-bold font-mono leading-none">{pct} %</span>
        <span className="mt-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          score
        </span>
      </div>
    </div>
  );
}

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
    <section className="rounded-xl border border-border bg-card">
      <button
        type="button"
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
        onClick={() => {
          setOpen(!open);
        }}
        aria-expanded={open}
      >
        <div className="flex min-w-0 items-center gap-2 text-sm">
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
            aria-hidden="true"
          />
          <span className="truncate font-semibold">
            {index + 1}. {q.technoSlug}
          </span>
          <span className="hidden font-mono text-xs text-muted-foreground sm:inline">{q.type}</span>
        </div>
        <StatusPill
          tone={score === null ? "muted" : score >= 60 ? "success" : "danger"}
          className="font-mono"
        >
          {score === null ? "—" : `${String(score)} %`}
        </StatusPill>
      </button>

      {open ? (
        <div className="space-y-3 border-t border-border px-4 py-4 text-sm">
          <p className="whitespace-pre-wrap">{q.prompt}</p>
          {q.codeSnippet ? <CodeBlock code={q.codeSnippet} /> : null}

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
  const { t, i18n } = useTranslation();
  const { attemptId = "" } = useParams<{ attemptId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const isCandidate = user?.role === "CANDIDATE";
  const [retesting, setRetesting] = useState(false);

  const { data, error } = useQuery({
    queryKey: ["attempt-result", attemptId],
    queryFn: () => apiFetch<AttemptResultDto | { status: string }>(`/attempts/${attemptId}/result`),
    refetchInterval: (query) => {
      const d = query.state.data as { status?: string } | undefined;
      return d?.status === "SUBMITTED" || d?.status === "GRADING" ? 2000 : false;
    },
  });

  // Progression pour détecter un level-up (candidats uniquement).
  const { data: progress } = useQuery({
    queryKey: ["progress"],
    queryFn: () => apiFetch<ProgressDto>("/progress"),
    enabled: isCandidate,
  });

  // Hook appelé avant les early returns : target = 0 tant que le résultat
  // n'est pas chargé ou est encore en cours de correction.
  const xpTarget = data && "questions" in data ? (data.xpEarned ?? 0) : 0;
  const xpDisplay = useCountUp(xpTarget);

  if (error) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-4">
        <Alert kind="error">{t("common.error")}</Alert>
      </main>
    );
  }
  if (!data) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background">
        <p className="text-muted-foreground">{t("common.loading")}</p>
      </main>
    );
  }

  const statusOnly = "status" in data && !("questions" in data);
  if (statusOnly) {
    const status = data.status;
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4">
        <Alert kind="info">
          {status === "EXPIRED" ? t("attempt.expired") : t("attempt.grading")}
        </Alert>
        {status !== "EXPIRED" ? (
          <p className="font-mono text-sm text-muted-foreground">{t("result.xpCalculating")}</p>
        ) : null}
      </main>
    );
  }

  const result = data;
  const studyPlan = result.studyPlan as StudyPlan | null;
  const weakPoints = studyPlan?.weakPoints ?? [];
  const hasWeakTopics = Array.isArray(result.weakTopics) && result.weakTopics.length > 0;
  const score = result.scorePercent ?? 0;

  // Level-up : XP avant = total actuel - xpEarned de cette tentative.
  const xpEarned = result.xpEarned ?? 0;
  const levelUp =
    progress && xpEarned > 0
      ? (() => {
          const before = levelForXp(progress.gamification.totalXp - xpEarned);
          return progress.gamification.level > before ? progress.gamification.level : null;
        })()
      : null;

  // Détail du calcul d'XP : toujours affiché une fois la correction terminée.
  const xpDetail = result.xpDetail;
  const showXp = xpDetail !== null || result.xpEarned !== null;
  const fmtFactor = (f: number): string =>
    new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2 }).format(f);

  // Bonnes réponses manquantes pour atteindre le score minimum d'XP.
  const totalPoints = result.questions.reduce((s, q) => s + q.points, 0);
  const earnedPoints = result.questions.reduce((s, q) => s + (q.scoreRatio ?? 0) * q.points, 0);
  let missingCorrect = 0;
  {
    let remaining = Math.max(0, XP_RULES.QUALITY_MIN_SCORE * totalPoints - earnedPoints);
    const imperfect = result.questions
      .filter((q) => (q.scoreRatio ?? 0) < 1)
      .map((q) => q.points)
      .sort((a, b) => b - a);
    for (const p of imperfect) {
      if (remaining <= 0) break;
      remaining -= p;
      missingCorrect += 1;
    }
  }

  const xpReasonText = (reason: string): string => {
    if (reason === "below_min_score" && xpDetail) {
      return t("result.xpReasonBelowMinScore", {
        min: Math.round(XP_RULES.QUALITY_MIN_SCORE * 100),
        count: missingCorrect,
      });
    }
    if (reason === "diminishing_returns" && xpDetail) {
      return t("result.xpReasons.diminishing_returns", {
        factor: fmtFactor(xpDetail.diminishingFactor),
      });
    }
    if (reason === "below_min_level" && xpDetail) {
      return t("result.xpReasons.below_min_level", {
        factor: fmtFactor(xpDetail.minLevelFactor),
      });
    }
    return t(`result.xpReasons.${reason}`, reason);
  };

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
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <BackLink to="/dashboard" className="mb-4" />
      <h1 className="text-2xl font-bold">
        {t("result.title")} — {result.test.title}
      </h1>

      {/* 1. Score */}
      <Card className="mt-6">
        <div className="flex flex-wrap items-center gap-6">
          <ScoreRing score={score} />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap gap-2 text-sm">
              <StatusPill tone="primary">{t(`levels.${result.test.level}`)}</StatusPill>
              <StatusPill tone="muted">{result.test.language.toUpperCase()}</StatusPill>
            </div>
            {result.scoreBreakdown && result.scoreBreakdown.length > 0 ? (
              <ul className="space-y-1.5 pt-1">
                {result.scoreBreakdown.map((b) => (
                  <li key={b.technoSlug} className="flex items-center gap-2 text-xs">
                    <span
                      className="w-24 truncate rounded-full border px-2 py-0.5 text-center font-medium"
                      style={technoStyle(b.technoSlug)}
                    >
                      {b.technoSlug}
                    </span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${String(Math.min(100, b.score))}%` }}
                      />
                    </div>
                    <span className="w-9 text-right font-mono font-medium">{b.score} %</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </div>
      </Card>

      {/* 2. XP + badges + level-up */}
      {showXp || result.newBadges.length > 0 || levelUp !== null ? (
        <Card className="animate-xp-pop mt-4 border-primary/25 bg-primary/5">
          <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
            {showXp ? (
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 font-mono text-3xl font-bold text-primary">
                  <TrendingUp className="h-6 w-6" aria-hidden="true" />+{xpDisplay} XP
                </div>
                {xpDetail ? (
                  <>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {t("result.xpDetail", {
                        score: Math.round(score),
                        level: t(`levels.${result.test.level}`),
                        mult: fmtFactor(xpDetail.levelMultiplier),
                        diminishing: fmtFactor(xpDetail.diminishingFactor),
                        xp: xpDetail.xpEarned,
                      })}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {progress
                        ? t("result.xpDailyCap", {
                            xp: progress.gamification.dailyXp,
                            cap: progress.gamification.dailyXpCap,
                          })
                        : t("gamif.totalXp")}
                    </div>
                  </>
                ) : (
                  <div className="mt-1 text-xs text-muted-foreground">{t("gamif.totalXp")}</div>
                )}
                {xpDetail && xpDetail.reasons.length > 0 ? (
                  <ul className="mt-1 space-y-0.5 text-xs text-warning">
                    {xpDetail.reasons.map((r) => (
                      <li key={r}>{xpReasonText(r)}</li>
                    ))}
                  </ul>
                ) : null}
                {result.focusLossCount > 0 ? (
                  <div className="mt-1 text-xs text-warning">
                    {t("result.focusPenalty", { xp: result.focusLossCount * 3 })}
                  </div>
                ) : null}
              </div>
            ) : null}
            {result.newBadges.length > 0 ? (
              <div>
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <Award className="h-3.5 w-3.5 text-warning" aria-hidden="true" />
                  {t("result.badgeUnlocked")}
                </div>
                <div className="flex flex-wrap gap-2">
                  {result.newBadges.map((b) => (
                    <Badge key={b}>{t(`badgeNames.${b}`)}</Badge>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
          {levelUp !== null ? (
            <div className="mt-4 rounded-lg border border-success/40 bg-success/10 px-4 py-3">
              <p className="font-semibold text-success">
                {t("result.levelUp", { level: levelUp })}
              </p>
            </div>
          ) : null}
        </Card>
      ) : null}

      {/* 3. Plan de révision + action */}
      {result.status === "GRADED" && hasWeakTopics ? (
        <div className="mt-6">
          <Button onClick={() => void onRetest()} disabled={retesting} className="w-full sm:w-auto">
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            {retesting ? t("result.retestCreating") : t("result.retest")}
          </Button>
        </div>
      ) : null}

      {result.aiSummary ? (
        <Card className="mt-6">
          <h2 className="font-semibold">{t("result.summary")}</h2>
          <p className="mt-2 whitespace-pre-wrap text-sm">{result.aiSummary}</p>
        </Card>
      ) : null}

      {weakPoints.length > 0 ? (
        <Card className="mt-6">
          <h2 className="font-semibold">{t("result.studyPlan")}</h2>
          <ul className="mt-3 space-y-3 text-sm">
            {weakPoints.map((w, i) => (
              <li key={i} className="rounded-lg bg-muted p-3">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="rounded-full border px-2 py-0.5 text-xs font-medium"
                    style={technoStyle(w.technoSlug)}
                  >
                    {w.technoSlug}
                  </span>
                  <span className="font-medium">
                    {w.topic}{" "}
                    <span className="text-xs font-normal text-muted-foreground">{w.score} %</span>
                  </span>
                </div>
                <p className="mt-1.5 text-muted-foreground">{w.whatToReview}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{w.exerciseType}</p>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <h2 className="mt-8 font-semibold">{t("result.review")}</h2>
      <div className="mt-3 space-y-3">
        {result.questions.map((q, i) => (
          <QuestionReview key={q.id} q={q} index={i} />
        ))}
      </div>

      <UsefulFeedback attemptId={attemptId} testTitle={result.test.title} />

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

/** « Ce test était-il utile ? » — stocké comme feedback (catégorie OTHER). */
function UsefulFeedback({ attemptId, testTitle }: { attemptId: string; testTitle: string }) {
  const { t } = useTranslation();
  const [vote, setVote] = useState<"up" | "down" | null>(null);
  const [comment, setComment] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const send = async () => {
    if (vote === null) return;
    setBusy(true);
    const label = vote === "up" ? t("result.usefulYes") : t("result.usefulNo");
    const message = comment.trim()
      ? `${label} — ${testTitle} : ${comment.trim()}`
      : `${label} — ${testTitle}`;
    try {
      await apiFetch("/feedback", {
        method: "POST",
        body: {
          category: "OTHER",
          rating: vote === "up" ? 5 : 1,
          message: message.slice(0, 1000),
          route: `/attempts/${attemptId}/result`,
        },
      });
      setSent(true);
    } catch {
      setVote(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="mt-8">
      <p className="text-sm font-medium">{t("result.useful")}</p>
      {sent ? (
        <p className="mt-2 text-sm text-success">{t("result.usefulThanks")}</p>
      ) : (
        <div className="mt-3 space-y-3">
          <div className="flex gap-2">
            <Button
              variant={vote === "up" ? "primary" : "secondary"}
              disabled={busy}
              onClick={() => {
                setVote("up");
              }}
              aria-label={t("result.usefulYes")}
              aria-pressed={vote === "up"}
            >
              <ThumbsUp className="mr-1 h-4 w-4" aria-hidden="true" />
              {t("result.usefulYes")}
            </Button>
            <Button
              variant={vote === "down" ? "primary" : "secondary"}
              disabled={busy}
              onClick={() => {
                setVote("down");
              }}
              aria-label={t("result.usefulNo")}
              aria-pressed={vote === "down"}
            >
              <ThumbsDown className="mr-1 h-4 w-4" aria-hidden="true" />
              {t("result.usefulNo")}
            </Button>
          </div>
          {vote !== null ? (
            <div className="space-y-2">
              <input
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                placeholder={t("result.usefulComment")}
                maxLength={900}
                value={comment}
                onChange={(e) => {
                  setComment(e.target.value);
                }}
              />
              <Button onClick={() => void send()} disabled={busy}>
                {busy ? t("common.loading") : t("feedback.send")}
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </Card>
  );
}
