import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { Flame, Target } from "lucide-react";
import type { AttemptListItemDto, ProgressDto, TestDto, TestLevel } from "@leveldev/shared";
import { useAuth } from "../lib/auth.js";
import { apiFetch, ApiError } from "../lib/api.js";
import { AppShell } from "../components/AppShell.js";
import { RANK_THRESHOLDS, LevelLadder } from "../components/LevelLadder.js";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  LevelRing,
  ProgressBar,
  StatusPill,
  technoStyle,
} from "../components/ui.js";
import type { StatusTone } from "../components/ui.js";

interface CompanyTestItem {
  id: string;
  title: string;
  status: string;
  isPublished: boolean;
  expired: boolean;
  questionCount: number;
  candidateCount: number;
}

/**
 * Progression dans le niveau courant : [seuil niveau, seuil niveau+1[.
 * (seuils partagés via LevelLadder — miroir de l'API).
 */
function levelProgress(g: ProgressDto["gamification"]): number {
  const levelStart = RANK_THRESHOLDS[g.level - 1] ?? 0;
  const levelEnd =
    g.nextLevelXp ?? RANK_THRESHOLDS[Math.min(g.level, RANK_THRESHOLDS.length - 1)] ?? levelStart;
  return levelEnd > levelStart
    ? Math.min(100, Math.max(0, ((g.totalXp - levelStart) / (levelEnd - levelStart)) * 100))
    : 100;
}

function scoreTone(score: number): StatusTone {
  if (score >= 70) return "success";
  if (score >= 40) return "warning";
  return "danger";
}

const ALL_BADGES = ["FIRST_TEST", "TESTS_10", "STREAK_5", "TECH_90", "PERFECT_SCORE"] as const;

function MissionCard({ progress, onStart }: { progress: ProgressDto; onStart: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const g = progress.gamification;
  const pct = levelProgress(g);
  const earned = new Set(g.badges.map((b) => b.badge));
  const isFirstTest = g.gradedAttempts === 0;
  const [trialBusy, setTrialBusy] = useState(false);
  const [trialError, setTrialError] = useState<string | null>(null);

  const onTrial = async () => {
    if (!g.pendingTrial) return;
    setTrialBusy(true);
    setTrialError(null);
    try {
      const test = await apiFetch<TestDto>("/tests/trials", {
        method: "POST",
        body: { rank: g.pendingTrial.rank },
      });
      navigate(`/tests/${test.id}`, { replace: true });
    } catch (err) {
      setTrialError(
        err instanceof ApiError
          ? t(`trial.errors.${err.message}`, { defaultValue: t("common.error") })
          : t("common.error"),
      );
      setTrialBusy(false);
    }
  };

  return (
    <Card className="border-primary/25 bg-primary/5">
      <div className="flex flex-wrap items-center gap-5">
        <LevelRing level={g.level} pct={pct} label={t("gamif.level")} className="mx-auto sm:mx-0" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            <Target className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            {t("mission.title")}
          </div>
          <div className="mt-1 text-lg font-bold">
            {t("ladder.level", { level: g.level })}
            <span className="ml-2 inline-flex items-center rounded-md border border-primary/40 bg-primary/10 px-2 py-0.5 font-mono text-xs font-semibold text-primary">
              {t(`rank.${String(g.level)}`)}
            </span>
            <span className="ml-2 font-mono text-sm font-normal text-muted-foreground">
              {g.totalXp} XP
              {g.nextLevelXp !== null ? ` · ${t("gamif.nextLevel", { xp: g.nextLevelXp })}` : ""}
            </span>
          </div>
          <div className="mt-2 max-w-xs">
            <ProgressBar value={pct} />
          </div>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted-foreground">
            {g.xpToNextRank !== null && g.xpToNextRank > 0 ? (
              <span>{t("gamif.xpToNextRank", { xp: g.xpToNextRank })}</span>
            ) : null}
            {g.estimatedTestsToNextRank !== null ? (
              <span>{t("gamif.estTests", { count: g.estimatedTestsToNextRank })}</span>
            ) : null}
            <span>{t("gamif.dailyXp", { xp: g.dailyXp, cap: g.dailyXpCap })}</span>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
            <span className="flex items-center gap-1.5">
              <Flame className="h-4 w-4 text-warning" aria-hidden="true" />
              <span className="font-semibold">{g.streak}</span>
              <span className="text-muted-foreground">{t("gamif.streak")}</span>
            </span>
            <span className="text-muted-foreground">
              <span className="font-semibold text-foreground">{g.gradedAttempts}</span>{" "}
              {t("gamif.gradedTests")}
            </span>
            <span className="text-muted-foreground">
              {t("mission.badgesEarned", {
                earned: g.badges.length,
                total: ALL_BADGES.length,
              })}
            </span>
          </div>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto">
          {g.pendingTrial ? (
            <Button
              variant="secondary"
              onClick={() => void onTrial()}
              disabled={trialBusy || g.pendingTrial.cooldownUntil !== null}
            >
              {g.pendingTrial.cooldownUntil !== null
                ? t("trial.cooldown", {
                    date: new Date(g.pendingTrial.cooldownUntil).toLocaleDateString(),
                  })
                : t("trial.cta")}
            </Button>
          ) : null}
          <Button onClick={onStart} className="w-full sm:w-auto">
            {isFirstTest ? t("mission.firstTest") : t("mission.weakCta")}
          </Button>
          {trialError ? (
            <p className="w-full text-xs text-destructive sm:text-right">{trialError}</p>
          ) : null}
        </div>
      </div>

      {/* Badges */}
      <div className="mt-5 border-t border-border/60 pt-4">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-medium text-muted-foreground">{t("gamif.badges")}</span>
          <span className="text-xs font-semibold text-primary">
            {g.badges.length}/{ALL_BADGES.length}
          </span>
        </div>
        <ul className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-5">
          {ALL_BADGES.map((badge) => {
            const isEarned = earned.has(badge);
            return (
              <li key={badge} className="min-w-0">
                <Badge locked={!isEarned}>{t(`badgeNames.${badge}`)}</Badge>
                {!isEarned ? (
                  <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
                    {t(`badgeHints.${badge}`)}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>

      {/* Aperçu organigramme */}
      <div className="mt-5 border-t border-border/60 pt-4">
        <LevelLadder
          currentLevel={g.level}
          totalXp={g.totalXp}
          upTo={Math.min(g.level + 1, RANK_THRESHOLDS.length)}
          passedTrials={g.passedTrials}
        />
        <Link to="/progress" className="mt-3 inline-block text-sm text-primary hover:underline">
          {t("ladder.viewAll")} →
        </Link>
      </div>
    </Card>
  );
}

interface WeakAgg {
  key: string;
  technoSlug: string;
  topic: string;
  avg: number;
  level: string;
}

/** Agrège les weak_topics de toutes les tentatives notées (moyenne par sujet). */
function aggregateWeaknesses(progress: ProgressDto): WeakAgg[] {
  const map = new Map<string, { sum: number; count: number; level: string }>();
  const meta = new Map<string, { slug: string; topic: string }>();
  for (const a of progress.attempts) {
    for (const w of a.weakTopics ?? []) {
      const key = `${w.technoSlug}::${w.topic}`;
      const cur = map.get(key) ?? { sum: 0, count: 0, level: a.level };
      cur.sum += w.score;
      cur.count += 1;
      cur.level = a.level;
      map.set(key, cur);
      meta.set(key, { slug: w.technoSlug, topic: w.topic });
    }
  }
  return [...map.entries()]
    .map(([key, s]) => ({
      key,
      technoSlug: meta.get(key)?.slug ?? "",
      topic: meta.get(key)?.topic ?? "",
      avg: Math.round(s.sum / s.count),
      level: s.level,
    }))
    .sort((a, b) => a.avg - b.avg)
    .slice(0, 8);
}

function WeaknessesCard({ progress }: { progress: ProgressDto }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const weaknesses = aggregateWeaknesses(progress);
  const { data: techs } = useQuery({
    queryKey: ["technologies"],
    queryFn: () => apiFetch<{ slug: string; label: string }[]>("/technologies"),
  });
  const labelBySlug = new Map((techs ?? []).map((x) => [x.slug, x.label]));

  const toggle = (key: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const onCreate = async () => {
    const picked = weaknesses.filter((w) => selected.has(w.key));
    if (picked.length === 0) return;
    setCreating(true);
    setError(null);
    try {
      const isFr = !i18n.language.startsWith("en");
      const slugs = [...new Set(picked.map((w) => w.technoSlug))];
      const questionCount = Math.min(10, Math.max(5, picked.length * 2));
      const focusLines = picked
        .map((w) => `- ${w.technoSlug} / ${w.topic} (${String(w.avg)} %)`)
        .join("\n");
      const body = {
        kind: "PRACTICE" as const,
        title: `${isFr ? "Révision" : "Review"} — ${picked[0]?.topic.slice(0, 60) ?? ""}${
          picked.length > 1 ? ` +${String(picked.length - 1)}` : ""
        }`.slice(0, 200),
        language: i18n.language.startsWith("en") ? ("en" as const) : ("fr" as const),
        level: (progress.attempts.at(-1)?.level ?? "JUNIOR") as TestLevel,
        technologies: slugs.map((slug) => ({
          slug,
          label: labelBySlug.get(slug) ?? slug,
          weight: 1,
        })),
        questionCount,
        durationMinutes: Math.min(60, Math.max(10, questionCount * 2)),
        questionTypes: { mcqSingle: 50, mcqMulti: 20, open: 30 },
        extraInstructions: isFr
          ? `Test de révision : concentre-toi sur les points faibles suivants.\n${focusLines}`
          : `Review test: focus on these weak points.\n${focusLines}`,
        weakTopics: picked.map((w) => ({
          technoSlug: w.technoSlug,
          topic: w.topic.slice(0, 200),
          score: w.avg,
        })),
        maxAttemptsPerEmail: 1,
        shuffleQuestions: true,
        showResultToCandidate: true,
      };
      const test = await apiFetch<TestDto>("/tests", { method: "POST", body });
      navigate(`/tests/${test.id}`, { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiError && err.code === "QUOTA_EXCEEDED"
          ? t("auth.errors.rateLimited")
          : t("common.error"),
      );
      setCreating(false);
    }
  };

  return (
    <Card id="points-faibles" className="scroll-mt-20">
      <h2 className="font-semibold">{t("weakness.title")}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{t("weakness.desc")}</p>
      {weaknesses.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">{t("weakness.empty")}</p>
      ) : (
        <>
          <ul className="mt-4 space-y-2">
            {weaknesses.map((w) => (
              <li key={w.key}>
                <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-border px-3 py-2 transition hover:border-primary/40">
                  <input
                    type="checkbox"
                    checked={selected.has(w.key)}
                    onChange={() => {
                      toggle(w.key);
                    }}
                    className="h-4 w-4 accent-primary"
                  />
                  <span
                    className="shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium"
                    style={technoStyle(w.technoSlug)}
                  >
                    {w.technoSlug}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm" title={w.topic}>
                    {w.topic}
                  </span>
                  <StatusPill tone={scoreTone(w.avg)}>{w.avg} %</StatusPill>
                </label>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button onClick={() => void onCreate()} disabled={creating || selected.size === 0}>
              {creating ? t("common.loading") : t("weakness.create")}
            </Button>
            <span className="text-xs text-muted-foreground">
              {t("weakness.selected", { count: selected.size })}
            </span>
            {error ? <span className="text-sm text-destructive">{error}</span> : null}
          </div>
        </>
      )}
    </Card>
  );
}

function TestStatusPill({ status }: { status: string }) {
  const { t } = useTranslation();
  const tone: StatusTone =
    status === "READY" ? "success" : status === "FAILED" ? "danger" : "muted";
  return <StatusPill tone={tone}>{t(`tests.status.${status}`)}</StatusPill>;
}

function TestRow({ test, attempt }: { test: TestDto; attempt: AttemptListItemDto | undefined }) {
  const { t } = useTranslation();
  const hasResult =
    attempt !== undefined && ["SUBMITTED", "GRADING", "GRADED", "EXPIRED"].includes(attempt.status);
  return (
    <li className="flex items-center justify-between gap-4 rounded-lg border border-border bg-card px-4 py-3 transition hover:border-primary/40">
      <div className="min-w-0">
        <Link to={`/tests/${test.id}`} className="font-medium hover:underline">
          {test.title}
        </Link>
        <p className="truncate text-xs text-muted-foreground">
          {t(`levels.${test.level}`)} · {test.questionCount} {t("tests.questions")} ·{" "}
          {test.technologies.map((x) => x.label).join(", ")}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        {test.myBestScore !== null ? (
          <StatusPill tone={scoreTone(test.myBestScore)}>{test.myBestScore} %</StatusPill>
        ) : null}
        <TestStatusPill status={test.status} />
        {hasResult ? (
          <Link
            to={`/attempts/${attempt.id}/result`}
            className="text-sm font-medium text-primary hover:underline"
          >
            {t("tests.viewResult")}
          </Link>
        ) : null}
      </div>
    </li>
  );
}

function AttemptRow({ attempt }: { attempt: AttemptListItemDto }) {
  const { t } = useTranslation();
  return (
    <li className="flex items-center justify-between gap-4 rounded-lg border border-border bg-card px-4 py-3">
      <div className="min-w-0">
        <span className="font-medium">{attempt.testTitle}</span>
        <p className="text-xs text-muted-foreground">
          {new Date(attempt.createdAt).toLocaleDateString()}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        {attempt.scorePercent !== null ? (
          <StatusPill tone={scoreTone(attempt.scorePercent)}>{attempt.scorePercent} %</StatusPill>
        ) : (
          <span className="text-sm text-muted-foreground">{attempt.status}</span>
        )}
        {attempt.status === "GRADED" || attempt.status === "EXPIRED" ? (
          <Link
            to={`/attempts/${attempt.id}/result`}
            className="text-sm font-medium text-primary hover:underline"
          >
            {t("tests.viewResult")}
          </Link>
        ) : attempt.status === "IN_PROGRESS" ? (
          <Link
            to={`/attempts/${attempt.id}`}
            className="text-sm font-medium text-primary hover:underline"
          >
            {t("tests.resume")}
          </Link>
        ) : null}
      </div>
    </li>
  );
}

export function DashboardPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();

  const { data: tests, isLoading: testsLoading } = useQuery({
    queryKey: ["my-tests"],
    queryFn: () => apiFetch<TestDto[]>("/tests"),
    refetchInterval: (query) =>
      query.state.data?.some((x) => x.status === "GENERATING") ? 4000 : false,
  });
  const { data: attempts } = useQuery({
    queryKey: ["my-attempts"],
    queryFn: () => apiFetch<AttemptListItemDto[]>("/attempts"),
  });
  const isRecruiter = user?.role === "RECRUITER" || user?.role === "ADMIN";
  const { data: companyTests } = useQuery({
    queryKey: ["company-tests"],
    queryFn: () => apiFetch<CompanyTestItem[]>("/company/tests"),
    enabled: isRecruiter,
    refetchInterval: (q) => (q.state.data?.some((x) => x.status === "GENERATING") ? 4000 : false),
  });
  const { data: progress } = useQuery({
    queryKey: ["progress"],
    queryFn: () => apiFetch<ProgressDto>("/progress"),
    enabled: !isRecruiter,
  });
  const attemptByTest = new Map((attempts ?? []).map((a) => [a.testId, a]));

  return (
    <AppShell>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold sm:text-2xl">{t("dashboard.title")}</h1>
          <p className="truncate text-sm text-muted-foreground">
            {user?.name} · {user?.email}
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            onClick={() => {
              navigate("/tests/new");
            }}
          >
            {isRecruiter ? t("company.newTest") : t("nav.newTest")}
          </Button>
        </div>
      </header>

      {progress && !isRecruiter ? (
        <div className="mt-6 space-y-6">
          <MissionCard
            progress={progress}
            onStart={() => {
              if (progress.gamification.gradedAttempts === 0) {
                navigate("/tests/new");
              } else {
                document
                  .getElementById("points-faibles")
                  ?.scrollIntoView({ behavior: "smooth", block: "start" });
              }
            }}
          />
          <WeaknessesCard progress={progress} />
        </div>
      ) : null}

      {isRecruiter ? (
        <section className="mt-8">
          <h2 className="text-lg font-semibold">{t("company.myTests")}</h2>
          {companyTests === undefined ? (
            <p className="mt-3 text-sm text-muted-foreground">{t("common.loading")}</p>
          ) : companyTests.length === 0 ? (
            <div className="mt-3">
              <EmptyState title={t("company.empty")} />
            </div>
          ) : (
            <ul className="mt-3 space-y-2">
              {companyTests.map((ct) => {
                const state = ct.expired
                  ? t("company.expired")
                  : ct.isPublished
                    ? t("company.published")
                    : ct.status === "GENERATING"
                      ? t("company.generating")
                      : ct.status === "FAILED"
                        ? t("company.failed")
                        : t("company.draft");
                const stateTone: StatusTone = ct.expired
                  ? "muted"
                  : ct.isPublished
                    ? "success"
                    : ct.status === "GENERATING"
                      ? "warning"
                      : ct.status === "FAILED"
                        ? "danger"
                        : "primary";
                return (
                  <li
                    key={ct.id}
                    className="flex items-center justify-between rounded-lg border border-border bg-card px-4 py-3"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium">{ct.title}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <StatusPill tone={stateTone}>{state}</StatusPill>
                        <span>
                          {ct.questionCount} {t("company.questions")} · {ct.candidateCount}{" "}
                          {t("company.candidates")}
                        </span>
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-3 text-sm">
                      {ct.isPublished ? (
                        <>
                          <Link
                            to={`/company/tests/${ct.id}/share`}
                            className="text-primary hover:underline"
                          >
                            {t("company.share")}
                          </Link>
                          <Link
                            to={`/tests/${ct.id}/results`}
                            className="text-primary hover:underline"
                          >
                            {t("company.results")}
                          </Link>
                        </>
                      ) : (
                        <Link
                          to={`/company/tests/${ct.id}/review`}
                          className="text-primary hover:underline"
                        >
                          {t("company.review")}
                        </Link>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

      <section className="mt-8">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{t("tests.myTests")}</h2>
          <Link to="/tests/new" className="text-sm font-medium text-primary hover:underline">
            {t("nav.newTest")} →
          </Link>
        </div>
        {testsLoading ? (
          <p className="mt-3 text-sm text-muted-foreground">{t("common.loading")}</p>
        ) : !tests || tests.length === 0 ? (
          <div className="mt-3">
            <EmptyState
              title={t("tests.empty")}
              description={t("tests.emptyDesc")}
              action={
                <Link to="/tests/new">
                  <Button>{t("tests.new")}</Button>
                </Link>
              }
            />
          </div>
        ) : (
          <ul className="mt-3 space-y-2">
            {tests.map((test) => (
              <TestRow key={test.id} test={test} attempt={attemptByTest.get(test.id)} />
            ))}
          </ul>
        )}
      </section>

      {attempts && attempts.length > 0 ? (
        <section className="mt-8">
          <h2 className="text-lg font-semibold">{t("tests.myAttempts")}</h2>
          <ul className="mt-3 space-y-2">
            {attempts.map((a) => (
              <AttemptRow key={a.id} attempt={a} />
            ))}
          </ul>
        </section>
      ) : null}
    </AppShell>
  );
}
