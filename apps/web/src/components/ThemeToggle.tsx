import { Monitor, Moon, Sun } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useTheme } from "../lib/theme.js";
import type { ThemePreference } from "../lib/theme.js";

const ICONS: Record<ThemePreference, typeof Moon> = {
  dark: Moon,
  light: Sun,
  system: Monitor,
};

/** Bouton compact : cycle sombre → clair → système. */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const { t } = useTranslation();
  const { preference, cycle } = useTheme();
  const Icon = ICONS[preference];
  const label = `${t("common.theme")} : ${t(`theme.${preference}`)}`;
  return (
    <button
      type="button"
      onClick={cycle}
      title={label}
      aria-label={label}
      className={`rounded-md border border-border p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${className}`}
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}
