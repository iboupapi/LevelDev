import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { Flame, ShieldCheck } from "lucide-react";
import type { ProgressDto } from "@leveldev/shared";
import { apiFetch } from "../lib/api.js";
import { RANK_THRESHOLDS, LevelLadder, levelForXp } from "../components/LevelLadder.js";
import {
  Alert,
  BackLink,
  Badge,
  Button,
  Card,
  EmptyState,
  ProgressBar,
  StatusPill,
  technoStyle,
} from "../components/ui.js";
import { AppShell } from "../components/AppShell.js";
import type { StatusTone } from "../components/ui.js";

function scoreTone(score: number): StatusTone {
  if (score >= 70) return "success";
  if (score >= 40) return "warning";
  return "danger";
}

function TechnoChart({
  points,
  color,
}: {
  points: { date: string; score: number }[];
  color?: string | undefined;
}) {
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
        strokeWidth="2"
        stroke={color ?? "hsl(var(--primary))"}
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
      <AppShell>
        <Alert kind="error">{t("common.error")}</Alert>
      </AppShell>
    );
  }
  if (!data) {
    return (
      <AppShell>
        <p className="text-center text-muted-foreground">{t("common.loading")}</p>
      </AppShell>
    );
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

  // Progression XP dans le niveau courant.
  const levelStart = RANK_THRESHOLDS[g.level - 1] ?? 0;
  const levelEnd =
    g.nextLevelXp ?? RANK_THRESHOLDS[Math.min(g.level, RANK_THRESHOLDS.length - 1)] ?? levelStart;
  const xpPct =
    levelEnd > levelStart
      ? Math.min(100, Math.max(0, ((g.totalXp - levelStart) / (levelEnd - levelStart)) * 100))
      : 100;

  /** Progression dans le niveau courant d'une techno (mêmes seuils que le global). */
  const technoPct = (xp: number, level: number): number => {
    const start = RANK_THRESHOLDS[level - 1] ?? 0;
    const end = RANK_THRESHOLDS[Math.min(level, RANK_THRESHOLDS.length - 1)] ?? start;
    return end > start ? Math.min(100, Math.max(0, ((xp - start) / (end - start)) * 100)) : 100;
  };

  return (
    <AppShell>
      <BackLink to="/dashboard" className="mb-4" />
      <h1 className="text-2xl font-bold">{t("nav.progress")}</h1>

      {/* Vue d'ensemble */}
      <Card className="mt-6 border-primary/25 bg-primary/5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-2 border-primary bg-primary/10 font-mono text-lg font-bold text-primary">
              {g.level}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t("gamif.level")}
              </div>
              <div className="text-lg font-bold">
                <span className="font-mono">{g.totalXp} XP</span>
                <span className="ml-2 inline-flex items-center rounded-md border border-primary/40 bg-primary/10 px-2 py-0.5 font-mono text-xs font-semibold text-primary">
                  {t(`rank.${String(g.level)}`)}
                </span>
              </div>
              <div className="mt-2 max-w-48">
                <ProgressBar value={xpPct} />
              </div>
              {g.nextLevelXp !== null ? (
                <div className="mt-1 text-xs text-muted-foreground">
                  {t("gamif.nextLevel", { xp: g.nextLevelXp })}
                </div>
              ) : null}
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                {g.xpToNextRank !== null && g.xpToNextRank > 0 ? (
                  <span>{t("gamif.xpToNextRank", { xp: g.xpToNextRank })}</span>
                ) : null}
                {g.estimatedTestsToNextRank !== null ? (
                  <span>{t("gamif.estTests", { count: g.estimatedTestsToNextRank })}</span>
                ) : null}
                <span>{t("gamif.dailyXp", { xp: g.dailyXp, cap: g.dailyXpCap })}</span>
              </div>
              {g.rankCeiling < levelForXp(g.totalXp) ? (
                <div className="mt-1 text-xs font-medium text-warning">
                  {t("gamif.rankCeiling", { rank: t(`rank.${String(g.rankCeiling)}`) })}
                </div>
              ) : null}
              {g.pendingTrial ? (
                <div className="mt-1 flex items-center gap-2 text-xs font-medium text-warning">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  {t("trial.title", {
                    rank: g.pendingTrial.rank,
                    level: t(`levels.${g.pendingTrial.level}`),
                    score: Math.round(g.pendingTrial.passScore * 100),
                  })}
                </div>
              ) : null}
            </div>
          </div>
          <div className="flex gap-6 text-sm">
            <div>
              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                <Flame className="h-3.5 w-3.5 text-warning" aria-hidden="true" />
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
      </Card>

      {/* Organigramme complet des niveaux */}
      <Card className="mt-6">
        <h2 className="font-semibold">{t("ladder.title")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("ladder.desc")}</p>
        <LevelLadder
          currentLevel={g.level}
          totalXp={g.totalXp}
          passedTrials={g.passedTrials}
          className="mt-4"
        />
      </Card>

      {/* Badges */}
      <Card className="mt-6">
        <h2 className="font-semibold">{t("gamif.badges")}</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {g.badges.length > 0 ? (
            g.badges.map((b) => <Badge key={b.badge}>{t(`badgeNames.${b.badge}`)}</Badge>)
          ) : (
            <p className="text-sm text-muted-foreground">—</p>
          )}
        </div>
      </Card>

      {/* XP par technologie */}
      {g.perTechno.length > 0 ? (
        <Card className="mt-6">
          <h2 className="font-semibold">{t("gamif.perTechno")}</h2>
          <ul className="mt-3 space-y-2">
            {g.perTechno.map((tp) => (
              <li key={tp.technoSlug} className="rounded-lg border border-border/60 px-3 py-2">
                <div className="flex items-center gap-3">
                  <span
                    className="w-36 truncate rounded-full border px-2 py-0.5 text-center text-xs font-medium"
                    style={technoStyle(tp.technoSlug)}
                  >
                    {tp.technoSlug}
                  </span>
                  <span className="w-20 text-right font-mono text-sm font-semibold">
                    {tp.xp} XP
                  </span>
                  <StatusPill tone="primary" className="font-mono">
                    {t("gamif.level")} {tp.level}
                  </StatusPill>
                </div>
                <ProgressBar value={technoPct(tp.xp, tp.level)} className="mt-2" />
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {/* Historique des scores */}
      <Card className="mt-6">
        <h2 className="font-semibold">{t("gamif.scoreHistory")}</h2>
        {data.attempts.length === 0 ? (
          <EmptyState
            className="mt-4"
            title={t("gamif.noData")}
            action={
              <Link to="/tests/new">
                <Button>{t("nav.newTest")}</Button>
              </Link>
            }
          />
        ) : (
          <>
            <div className="mt-4">
              <div className="mb-1 font-mono text-xs font-medium text-muted-foreground">global</div>
              <TechnoChart points={globalSeries} />
            </div>
            <div className="mt-4 space-y-4">
              {[...techSeries.entries()].map(([slug, points]) => (
                <div key={slug}>
                  <div className="mb-1 font-mono text-xs font-medium text-muted-foreground">
                    {slug}
                  </div>
                  <TechnoChart points={points} color={technoStyle(slug).color} />
                </div>
              ))}
            </div>
            <ul className="mt-4 space-y-1 border-t border-border/60 pt-3 text-sm">
              {[...data.attempts]
                .reverse()
                .slice(0, 20)
                .map((a) => (
                  <li
                    key={a.id}
                    className="flex items-center justify-between gap-3 border-b border-border/40 py-1.5 last:border-0"
                  >
                    <span className="min-w-0 truncate">
                      <Link to={`/attempts/${a.id}/result`} className="hover:underline">
                        {a.testTitle}
                      </Link>
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {new Date(a.createdAt).toLocaleDateString()}
                    </span>
                    <StatusPill
                      tone={
                        a.scorePercent === null
                          ? "muted"
                          : scoreTone(a.scorePercent) === "danger"
                            ? "muted"
                            : scoreTone(a.scorePercent)
                      }
                      className="font-mono"
                    >
                      {a.scorePercent ?? "—"} %
                    </StatusPill>
                  </li>
                ))}
            </ul>
          </>
        )}
      </Card>
    </AppShell>
  );
}
