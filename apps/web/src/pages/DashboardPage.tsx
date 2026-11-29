import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import type { AttemptListItemDto, ProgressDto, TestDto } from "@leveldev/shared";
import { useAuth } from "../lib/auth.js";
import { apiFetch } from "../lib/api.js";
import { Alert, Button } from "../components/ui.js";

interface CompanyTestItem {
  id: string;
  title: string;
  status: string;
  isPublished: boolean;
  expired: boolean;
  questionCount: number;
  candidateCount: number;
}

export function DashboardPage() {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const { data: tests } = useQuery({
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
  });

  const onLogout = async () => {
    await logout();
    navigate("/", { replace: true });
  };

  const attemptByTest = new Map((attempts ?? []).map((a) => [a.testId, a]));

  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t("dashboard.title")}</h1>
          <p className="text-sm text-muted-foreground">
            {user?.name} · {user?.email}
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              navigate("/progress");
            }}
          >
            {t("nav.progress")}
          </Button>
          <Button
            onClick={() => {
              navigate("/tests/new");
            }}
          >
            {t("nav.newTest")}
          </Button>
          <Button variant="secondary" onClick={() => void onLogout()}>
            {t("auth.logout")}
          </Button>
        </div>
      </header>

      <section className="mt-8">
        <h2 className="font-semibold">{t("tests.myTests")}</h2>
        {!tests || tests.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">{t("tests.empty")}</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {tests.map((test) => {
              const attempt = attemptByTest.get(test.id);
              return (
                <li
                  key={test.id}
                  className="flex items-center justify-between rounded-lg border border-border bg-card px-4 py-3"
                >
                  <div>
                    <Link to={`/tests/${test.id}`} className="font-medium hover:underline">
                      {test.title}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {t(`levels.${test.level}`)} · {test.questionCount} questions ·{" "}
                      {test.technologies.map((x) => x.label).join(", ")}
                      {test.myBestScore !== null ? ` · ${String(test.myBestScore)} %` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-muted-foreground">
                      {t(`tests.status.${test.status}`)}
                    </span>
                    {attempt &&
                    ["SUBMITTED", "GRADING", "GRADED", "EXPIRED"].includes(attempt.status) ? (
                      <Link
                        to={`/attempts/${attempt.id}/result`}
                        className="text-sm text-primary hover:underline"
                      >
                        {t("tests.viewResult")}
                      </Link>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {attempts && attempts.length > 0 ? (
        <section className="mt-8">
          <h2 className="font-semibold">{t("tests.myAttempts")}</h2>
          <ul className="mt-3 space-y-2">
            {attempts.map((a) => (
              <li
                key={a.id}
                className="flex items-center justify-between rounded-lg border border-border bg-card px-4 py-3"
              >
                <div>
                  <span className="font-medium">{a.testTitle}</span>
                  <p className="text-xs text-muted-foreground">
                    {new Date(a.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-semibold">
                    {a.scorePercent !== null ? `${String(a.scorePercent)} %` : a.status}
                  </span>
                  {a.status === "GRADED" || a.status === "EXPIRED" ? (
                    <Link
                      to={`/attempts/${a.id}/result`}
                      className="text-sm text-primary hover:underline"
                    >
                      {t("tests.viewResult")}
                    </Link>
                  ) : a.status === "IN_PROGRESS" ? (
                    <Link to={`/attempts/${a.id}`} className="text-sm text-primary hover:underline">
                      {t("tests.resume")}
                    </Link>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </section>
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
          {companyTests?.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">{t("company.empty")}</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {(companyTests ?? []).map((ct) => {
                const state = ct.expired
                  ? t("company.expired")
                  : ct.isPublished
                    ? t("company.published")
                    : ct.status === "GENERATING"
                      ? t("company.generating")
                      : ct.status === "FAILED"
                        ? t("company.failed")
                        : t("company.draft");
                return (
                  <li
                    key={ct.id}
                    className="flex items-center justify-between rounded-lg border border-border bg-card px-4 py-3"
                  >
                    <div>
                      <div className="font-medium">{ct.title}</div>
                      <div className="text-xs text-muted-foreground">
                        {state} · {ct.questionCount} {t("company.questions")} · {ct.candidateCount}{" "}
                        {t("company.candidates")}
                      </div>
                    </div>
                    <div className="flex gap-3 text-sm">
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

      {progress && progress.gamification.gradedAttempts > 0 ? (
        <section className="mt-8 rounded-lg border border-border bg-card p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">{t("gamif.title")}</h2>
            <Link to="/progress" className="text-sm text-primary hover:underline">
              {t("nav.progress")} →
            </Link>
          </div>
          <div className="mt-2 flex flex-wrap gap-4 text-sm">
            <span>
              {t("gamif.level")} {progress.gamification.level}
            </span>
            <span>{progress.gamification.totalXp} XP</span>
            <span>
              {t("gamif.streak")} : {progress.gamification.streak} j
            </span>
            {progress.gamification.badges.length > 0 ? (
              <span>
                {progress.gamification.badges.map((b) => t(`badgeNames.${b.badge}`)).join(" · ")}
              </span>
            ) : null}
          </div>
        </section>
      ) : null}

      <div className="mt-8">
        <Alert kind="info">{t("landing.features.progress")}</Alert>
      </div>
    </main>
  );
}
