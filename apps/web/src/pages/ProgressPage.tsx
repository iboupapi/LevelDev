import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import type { ProgressDto } from "@leveldev/shared";
import { apiFetch } from "../lib/api.js";
import { Alert, BackLink } from "../components/ui.js";

function TechnoChart({ points }: { points: { date: string; score: number }[] }) {
  if (points.length === 0) return null;
  const W = 600;
  const H = 120;
  const step = points.length > 1 ? W / (points.length - 1) : 0;
  const coords = points
    .map((p, i) => `${String(Math.round(i * step))},${String(Math.round(H - (p.score / 100) * H))}`)
    .join(" ");
  return (
    <svg
      viewBox={`0 0 ${String(W)} ${String(H)}`}
      className="h-28 w-full"
      preserveAspectRatio="none"
    >
      <polyline
        points={coords}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        className="text-primary"
      />
    </svg>
  );
}

export function ProgressPage() {
  const { t } = useTranslation();
  const { data, error } = useQuery({
    queryKey: ["progress"],
    queryFn: () => apiFetch<ProgressDto>("/progress"),
  });

  if (error) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-10">
        <Alert kind="error">{t("common.error")}</Alert>
      </main>
    );
  }
  if (!data) {
    return <main className="p-8 text-center">{t("common.loading")}</main>;
  }

  const g = data.gamification;
  // Series par techno : score global de la tentative contenant la techno.
  const techSeries = new Map<string, { date: string; score: number }[]>();
  for (const a of data.attempts) {
    if (!a.scoreBreakdown) continue;
    for (const b of a.scoreBreakdown) {
      const list = techSeries.get(b.technoSlug) ?? [];
      list.push({ date: a.createdAt, score: b.score });
      techSeries.set(b.technoSlug, list);
    }
  }
  const globalSeries = data.attempts
    .filter((a) => a.scorePercent !== null)
    .map((a) => ({ date: a.createdAt, score: a.scorePercent ?? 0 }));

  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <BackLink to="/dashboard" className="mb-4" />
      <h1 className="text-2xl font-bold">{t("nav.progress")}</h1>

      <section className="mt-6 grid gap-4 sm:grid-cols-4">
        <div className="rounded-lg border border-border bg-card p-4">
          <div className="text-xs text-muted-foreground">{t("gamif.level")}</div>
          <div className="text-2xl font-bold">{g.level}</div>
          {g.nextLevelXp !== null ? (
            <div className="text-xs text-muted-foreground">
              {t("gamif.nextLevel", { xp: g.nextLevelXp })}
            </div>
          ) : null}
        </div>
        <div className="rounded-lg border border-border bg-card p-4">
          <div className="text-xs text-muted-foreground">{t("gamif.totalXp")}</div>
          <div className="text-2xl font-bold">{g.totalXp}</div>
        </div>
        <div className="rounded-lg border border-border bg-card p-4">
          <div className="text-xs text-muted-foreground">{t("gamif.streak")}</div>
          <div className="text-2xl font-bold">{g.streak} j</div>
        </div>
        <div className="rounded-lg border border-border bg-card p-4">
          <div className="text-xs text-muted-foreground">{t("gamif.gradedTests")}</div>
          <div className="text-2xl font-bold">{g.gradedAttempts}</div>
        </div>
      </section>

      {g.badges.length > 0 ? (
        <section className="mt-6 rounded-lg border border-border bg-card p-5">
          <h2 className="font-semibold">{t("gamif.badges")}</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {g.badges.map((b) => (
              <span
                key={b.badge}
                className="rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-sm"
              >
                {t(`badgeNames.${b.badge}`)}
              </span>
            ))}
          </div>
        </section>
      ) : null}

      {g.perTechno.length > 0 ? (
        <section className="mt-6 rounded-lg border border-border bg-card p-5">
          <h2 className="font-semibold">{t("gamif.perTechno")}</h2>
          <ul className="mt-2 space-y-2 text-sm">
            {g.perTechno.map((tp) => (
              <li key={tp.technoSlug} className="flex items-center gap-3">
                <span className="w-36 truncate">{tp.technoSlug}</span>
                <span className="w-16 text-right">{tp.xp} XP</span>
                <span className="text-xs text-muted-foreground">Nv {tp.level}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="mt-6 rounded-lg border border-border bg-card p-5">
        <h2 className="font-semibold">{t("gamif.scoreHistory")}</h2>
        {data.attempts.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">{t("gamif.noData")}</p>
        ) : (
          <>
            <div className="mt-3">
              <div className="mb-1 text-xs text-muted-foreground">global</div>
              <TechnoChart points={globalSeries} />
            </div>
            <div className="mt-4 space-y-4">
              {[...techSeries.entries()].map(([slug, points]) => (
                <div key={slug}>
                  <div className="mb-1 text-xs text-muted-foreground">{slug}</div>
                  <TechnoChart points={points} />
                </div>
              ))}
            </div>
            <ul className="mt-4 space-y-1 text-sm">
              {[...data.attempts]
                .reverse()
                .slice(0, 20)
                .map((a) => (
                  <li
                    key={a.id}
                    className="flex items-center justify-between border-t border-border pt-1"
                  >
                    <span className="truncate">
                      <Link to={`/attempts/${a.id}/result`} className="hover:underline">
                        {a.testTitle}
                      </Link>
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {new Date(a.createdAt).toLocaleDateString()}
                    </span>
                    <span className="font-medium">{a.scorePercent ?? "—"} %</span>
                  </li>
                ))}
            </ul>
          </>
        )}
      </section>
    </main>
  );
}
