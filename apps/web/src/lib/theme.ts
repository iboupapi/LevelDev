import { useSyncExternalStore } from "react";

export type ThemePreference = "dark" | "light" | "system";
export type ResolvedTheme = "dark" | "light";

const STORAGE_KEY = "ld_theme";
const listeners = new Set<() => void>();
let mediaQuery: MediaQueryList | null = null;

function readPreference(): ThemePreference {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === "light" || v === "system" ? v : "dark";
  } catch {
    return "dark";
  }
}

function systemTheme(): ResolvedTheme {
  try {
    if (typeof window.matchMedia !== "function") return "dark";
    mediaQuery ??= window.matchMedia("(prefers-color-scheme: light)");
    return mediaQuery.matches ? "light" : "dark";
  } catch {
    return "dark";
  }
}

function resolve(preference: ThemePreference): ResolvedTheme {
  return preference === "system" ? systemTheme() : preference;
}

/** Applique le thème sur <html> : data-theme (tokens CSS), classe .dark
 * (variantes Tailwind) et meta theme-color. */
function applyResolved(resolved: ResolvedTheme): void {
  const root = document.documentElement;
  root.dataset.theme = resolved;
  root.classList.toggle("dark", resolved === "dark");
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", resolved === "dark" ? "#0B0F1A" : "#F8FAFC");
}

let current: { preference: ThemePreference; resolved: ResolvedTheme } = {
  preference: readPreference(),
  resolved: "dark",
};
current.resolved = resolve(current.preference);

function notify(): void {
  for (const l of listeners) l();
}

function onMediaChange(): void {
  if (current.preference === "system") {
    current = { ...current, resolved: systemTheme() };
    applyResolved(current.resolved);
    notify();
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (listeners.size === 1 && typeof window.matchMedia === "function") {
    mediaQuery ??= window.matchMedia("(prefers-color-scheme: light)");
    mediaQuery.addEventListener("change", onMediaChange);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) mediaQuery?.removeEventListener("change", onMediaChange);
  };
}

function getSnapshot(): { preference: ThemePreference; resolved: ResolvedTheme } {
  return current;
}

export function setThemePreference(preference: ThemePreference): void {
  try {
    localStorage.setItem(STORAGE_KEY, preference);
  } catch {
    /* stockage indisponible : le choix reste valable pour la session */
  }
  current = { preference, resolved: resolve(preference) };
  applyResolved(current.resolved);
  notify();
}

export interface ThemeState {
  /** Choix utilisateur : dark | light | system. */
  preference: ThemePreference;
  /** Thème effectivement appliqué. */
  resolved: ResolvedTheme;
  setPreference: (p: ThemePreference) => void;
  /** Cycle dark → light → system → dark (bouton compact). */
  cycle: () => void;
}

const ORDER: ThemePreference[] = ["dark", "light", "system"];

export function useTheme(): ThemeState {
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return {
    preference: state.preference,
    resolved: state.resolved,
    setPreference: setThemePreference,
    cycle: () => {
      setThemePreference(ORDER[(ORDER.indexOf(state.preference) + 1) % ORDER.length] ?? "dark");
    },
  };
}
