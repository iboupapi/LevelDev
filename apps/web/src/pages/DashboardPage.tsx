import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import type { AttemptListItemDto, ProgressDto, TestDto } from "@leveldev/shared";
import { useAuth } from "../lib/auth.js";
import { apiFetch } from "../lib/api.js";
import { AppShell } from "../components/AppShell.js";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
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

function FlameIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z" />
    </svg>
  );
}

function GamificationHero({ progress }: { progress: ProgressDto }) {
  const { t } = useTranslation();
  const g = progress.gamification;

  // Progression dans le niveau courant : [seuil niveau, seuil niveau+1[.
  const levelStart = LEVEL_THRESHOLDS[g.level - 1] ?? 0;
  const levelEnd = g.nextLevelXp ?? levelStart + 1;
  const pct =
    g.nextLevelXp !== null
      ? Math.min(100, Math.max(0, ((g.totalXp - levelStart) / (levelEnd - levelStart)) * 100))
      : 100;

  return (
    <Card className="border-primary/25 bg-primary/5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-2 border-primary/40 bg-primary/10 text-lg font-bold text-primary">
            {g.level}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {t("gamif.level")}
            </div>
            <div className="text-lg font-bold">{g.totalXp} XP</div>
            <div className="mt-2 max-w-40">
              <ProgressBar value={pct} />
            </div>
            {g.nextLevelXp !== null ? (
              <div className="mt-1 text-xs text-muted-foreground">
                {t("gamif.nextLevel", { xp: g.nextLevelXp })}
              </div>
            ) : null}
          </div>
        </div>
        <div className="flex gap-6 text-sm">
          <div>
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <FlameIcon className="h-3.5 w-3.5 text-warning" />
              {t("gamif.streak")}
            </div>
            <div className="text-lg font-bold">{g.streak}</div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">{t("gamif.gradedTests")}</div>
            <div className="text-lg font-bold">{g.gradedAttempts}</div>
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
        <span className="text-xs font-medium text-muted-foreground">{t("gamif.badges")}</span>
        {g.badges.length > 0 ? (
          g.badges.map((b) => <Badge key={b.badge}>{t(`badgeNames.${b.badge}`)}</Badge>)
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        )}
        <Link to="/progress" className="ml-auto text-sm text-primary hover:underline">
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
  const { user, logout } = useAuth();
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
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const onLogout = async () => {
    await logout();
    navigate("/", { replace: true });
  };

  const onDeleteAccount = async () => {
    setDeleting(true);
    setDeleteError(null);
    try {
      await apiFetch("/auth/me", { method: "DELETE", body: { password: deletePassword } });
      await logout();
      navigate("/", { replace: true });
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : t("account.deleteError"));
    } finally {
      setDeleting(false);
    }
  };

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
          {!isRecruiter ? (
            <Button
              variant="secondary"
              onClick={() => {
                navigate("/progress");
              }}
            >
              {t("nav.progress")}
            </Button>
          ) : null}
          <Button
            onClick={() => {
              navigate("/tests/new");
            }}
          >
            {isRecruiter ? t("company.newTest") : t("nav.newTest")}
          </Button>
          <Button variant="secondary" onClick={() => void onLogout()}>
            {t("auth.logout")}
          </Button>
        </div>
      </header>

      {progress && !isRecruiter ? (
        <div className="mt-6">
          <GamificationHero progress={progress} />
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

      <section className="mt-10 rounded-xl border border-destructive/30 bg-destructive/5 p-4">
        <h2 className="font-semibold text-destructive">{t("account.deleteTitle")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("account.deleteWarning")}</p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <Input
            type="password"
            value={deletePassword}
            onChange={(e) => {
              setDeletePassword(e.target.value);
            }}
            placeholder={t("account.passwordPlaceholder")}
            className="w-full sm:max-w-xs"
          />
          <Button
            variant="destructive"
            disabled={deleting || deletePassword.length === 0}
            onClick={() => {
              void onDeleteAccount();
            }}
          >
            {deleting ? t("account.deleting") : t("account.deleteButton")}
          </Button>
        </div>
        {deleteError ? <p className="mt-2 text-sm text-destructive">{deleteError}</p> : null}
      </section>
    </AppShell>
  );
}
