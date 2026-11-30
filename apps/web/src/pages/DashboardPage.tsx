import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { Flame, Rocket, Target } from "lucide-react";
import type { AttemptListItemDto, ProgressDto, TestDto } from "@leveldev/shared";
import { useAuth } from "../lib/auth.js";
import { apiFetch } from "../lib/api.js";
import { AppShell } from "../components/AppShell.js";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  LevelRing,
  ProgressBar,
  StatusPill,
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
 * Seuils XP du niveau (miroir de LEVEL_THRESHOLDS côté API).
 * Utilisé uniquement pour calculer la progression dans le niveau courant.
 */
const LEVEL_THRESHOLDS = [0, 100, 300, 600, 1000, 1500, 2100, 2800, 3600, 4500] as const;

function scoreTone(score: number): StatusTone {
  if (score >= 70) return "success";
  if (score >= 40) return "warning";
  return "danger";
}

const ALL_BADGES = ["FIRST_TEST", "TESTS_10", "STREAK_5", "TECH_90", "PERFECT_SCORE"] as const;

function MissionCard({ progress, onStart }: { progress: ProgressDto; onStart: () => void }) {
  const { t } = useTranslation();
  const g = progress.gamification;

  // Progression dans le niveau courant : [seuil niveau, seuil niveau+1[.
  const levelStart = LEVEL_THRESHOLDS[g.level - 1] ?? 0;
  const levelEnd =
    g.nextLevelXp ?? LEVEL_THRESHOLDS[Math.min(g.level, LEVEL_THRESHOLDS.length - 1)] ?? levelStart;
  const pct =
    levelEnd > levelStart
      ? Math.min(100, Math.max(0, ((g.totalXp - levelStart) / (levelEnd - levelStart)) * 100))
      : 100;
  const earned = new Set(g.badges.map((b) => b.badge));
  const isFirstTest = g.gradedAttempts === 0;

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
            {g.totalXp} XP
            {g.nextLevelXp !== null ? (
              <span className="ml-2 text-sm font-normal text-muted-foreground">
                {t("gamif.nextLevel", { xp: g.nextLevelXp })}
              </span>
            ) : null}
          </div>
          <div className="mt-2 max-w-xs">
            <ProgressBar value={pct} />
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
          </div>
        </div>
        <Button onClick={onStart} className="w-full sm:w-auto">
          <Rocket className="h-4 w-4" aria-hidden="true" />
          {isFirstTest ? t("mission.firstTest") : t("mission.retakeWeak")}
        </Button>
      </div>

      <div className="mt-5 border-t border-border/60 pt-4">
        <div className="mb-2 text-xs font-medium text-muted-foreground">{t("gamif.badges")}</div>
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
        <Link to="/progress" className="mt-3 inline-block text-sm text-primary hover:underline">
          {t("nav.progress")} →
        </Link>
      </div>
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
        <div className="mt-6">
          <MissionCard
            progress={progress}
            onStart={() => {
              navigate("/tests/new");
            }}
          />
        </div>
      ) : null}

      {isRecruiter ? (
        <section className="mt-8">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">{t("company.myTests")}</h2>
            <Button
              variant="secondary"
              onClick={() => {
                navigate("/tests/new");
              }}
            >
              {t("company.newTest")}
            </Button>
          </div>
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
