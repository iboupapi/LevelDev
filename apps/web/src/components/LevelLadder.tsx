import { Check, ChevronRight, ShieldCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { RANK_THRESHOLDS, TRIAL_RANKS } from "@leveldev/shared";

export { RANK_THRESHOLDS };

/** Rang correspondant à un cumul d'XP (partagé via @leveldev/shared). */
export function levelForXp(xp: number): number {
  let level = 1;
  for (let i = 1; i < RANK_THRESHOLDS.length; i++) {
    if (xp >= (RANK_THRESHOLDS[i] ?? 0)) level = i + 1;
  }
  return level;
}

/**
 * Organigramme des rangs : chemin de paliers reliés par des flèches
 * qui se remplissent avec la progression XP. Les rangs d'épreuve
 * (5, 7, 9, 10) sont marqués ; `upTo` permet un aperçu partiel.
 */
export function LevelLadder({
  currentLevel,
  totalXp,
  upTo,
  passedTrials = [],
  className = "",
}: {
  currentLevel: number;
  totalXp: number;
  upTo?: number | undefined;
  passedTrials?: number[];
  className?: string;
}) {
  const { t } = useTranslation();
  const levels = RANK_THRESHOLDS.slice(0, upTo ?? RANK_THRESHOLDS.length);

  /** Progression (0-100) dans le rang courant. */
  const levelStart = RANK_THRESHOLDS[currentLevel - 1] ?? 0;
  const levelEnd = RANK_THRESHOLDS[currentLevel] ?? levelStart;
  const currentPct =
    levelEnd > levelStart
      ? Math.min(100, Math.max(0, ((totalXp - levelStart) / (levelEnd - levelStart)) * 100))
      : 100;

  const arrowPct = (level: number): number => {
    if (level < currentLevel) return 100;
    if (level === currentLevel) return currentPct;
    return 0;
  };

  return (
    <ol className={`flex items-start overflow-x-auto pb-1 ${className}`}>
      {levels.map((threshold, i) => {
        const level = i + 1;
        const state = level < currentLevel ? "done" : level === currentLevel ? "current" : "todo";
        const isLast = i === levels.length - 1;
        const isTrial = TRIAL_RANKS.includes(level);
        const trialPassed = passedTrials.includes(level);
        const pct = arrowPct(level);
        return (
          <li key={level} className="flex min-w-16 flex-1 items-start">
            <div className="flex flex-col items-center">
              <span
                className={`relative flex h-8 w-8 items-center justify-center rounded-full border font-mono text-xs font-bold ${
                  state === "done"
                    ? "border-success/40 bg-success/15 text-success"
                    : state === "current"
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-muted text-muted-foreground"
                }`}
                aria-current={state === "current" ? "step" : undefined}
              >
                {state === "done" ? <Check className="h-4 w-4" aria-hidden="true" /> : level}
                {isTrial ? (
                  <ShieldCheck
                    className={`absolute -right-1 -top-1 h-3.5 w-3.5 rounded-full ${
                      trialPassed ? "text-success" : "text-warning"
                    }`}
                    aria-label={t("trial.badge")}
                  />
                ) : null}
              </span>
              <span
                className={`mt-1 text-[10px] font-medium ${
                  state === "todo" ? "text-muted-foreground" : "foreground"
                }`}
              >
                {t(`rank.${String(level)}`)}
              </span>
              <span className="font-mono text-[9px] text-muted-foreground">
                {t("ladder.level", { level })}
                {threshold > 0 ? ` · ${t("ladder.xpAt", { xp: threshold })}` : ""}
              </span>
            </div>
            {!isLast ? (
              <span
                className="relative mx-1 mt-4 flex h-1.5 flex-1 items-center"
                role="progressbar"
                aria-valuenow={Math.round(pct)}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={t("ladder.level", { level: level + 1 })}
              >
                <span className="h-full w-full overflow-hidden rounded-full bg-border">
                  <span
                    className={`block h-full rounded-full transition-all duration-700 ${
                      pct >= 100 ? "bg-success" : "bg-primary"
                    }`}
                    style={{ width: `${String(pct)}%` }}
                  />
                </span>
                <ChevronRight
                  className={`absolute -right-0.5 h-3.5 w-3.5 ${
                    pct > 0 ? "text-primary" : "text-muted-foreground/40"
                  }`}
                  aria-hidden="true"
                />
              </span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
