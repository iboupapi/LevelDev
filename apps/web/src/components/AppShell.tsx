import type { ReactNode } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { LayoutDashboard, LogOut, PlusCircle, Settings, TrendingUp } from "lucide-react";
import { useAuth } from "../lib/auth.js";
import { Button, Card } from "./ui.js";

function Brand({ className = "" }: { className?: string }) {
  return (
    <Link to="/" className={`inline-flex items-center gap-2 ${className}`}>
      <span
        className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-xs font-bold text-primary-foreground"
        aria-hidden="true"
      >
        L
      </span>
      <span className="text-base font-bold tracking-tight">LevelDev</span>
    </Link>
  );
}

function LangToggle() {
  const { i18n, t } = useTranslation();
  const current = i18n.language.startsWith("en") ? "en" : "fr";
  const next = current === "fr" ? "en" : "fr";
  return (
    <button
      type="button"
      onClick={() => {
        void i18n.changeLanguage(next);
      }}
      title={t("common.language")}
      className="rounded-md border border-border px-2 py-1 text-xs font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      aria-label={t("common.language")}
    >
      {current.toUpperCase()}
    </button>
  );
}

function LogoutButton({ className = "" }: { className?: string }) {
  const { t } = useTranslation();
  const { logout } = useAuth();
  const navigate = useNavigate();
  return (
    <Button
      variant="ghost"
      className={className}
      onClick={() => {
        void logout().then(() => {
          navigate("/", { replace: true });
        });
      }}
    >
      <LogOut className="h-4 w-4" aria-hidden="true" />
      {t("auth.logout")}
    </Button>
  );
}

/** Shell public : nav légère (landing). */
export function PublicShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <Brand />
          <div className="flex items-center gap-2">
            <LangToggle />
            {user ? (
              <Link to="/dashboard">
                <Button variant="primary" className="px-3 py-1.5">
                  {t("dashboard.title")}
                </Button>
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
                >
                  {t("auth.login")}
                </Link>
                <Link to="/register">
                  <Button className="px-3 py-1.5">{t("auth.register")}</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>
      <div className="flex-1">{children}</div>
    </div>
  );
}

/** Shell auth : page centrée avec logo, sans nav (login/register/reset). */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-border/60">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <Brand />
          <LangToggle />
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <Card padded className="w-full max-w-sm">
          {children}
        </Card>
      </main>
    </div>
  );
}

const NAV_ICONS = {
  dashboard: LayoutDashboard,
  newTest: PlusCircle,
  progress: TrendingUp,
  settings: Settings,
} as const;

/** Shell authentifié : bottom nav mobile + sidebar desktop. */
export function AppShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const isRecruiter = user?.role === "RECRUITER" || user?.role === "ADMIN";

  const items = [
    { to: "/dashboard", label: t("nav.dashboard"), icon: NAV_ICONS.dashboard },
    { to: "/tests/new", label: t("nav.newTest"), icon: NAV_ICONS.newTest },
    ...(!isRecruiter
      ? [{ to: "/progress", label: t("nav.progress"), icon: NAV_ICONS.progress }]
      : []),
    { to: "/settings", label: t("nav.settings"), icon: NAV_ICONS.settings },
  ];

  return (
    <div className="min-h-screen bg-background">
      {/* Sidebar desktop */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-border bg-card md:flex">
        <div className="flex h-16 items-center border-b border-border px-5">
          <Brand />
        </div>
        <nav className="flex-1 space-y-1 p-3">
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  isActive
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`
              }
            >
              <item.icon className="h-5 w-5" aria-hidden="true" />
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="space-y-1 border-t border-border p-3">
          {user ? (
            <div className="truncate px-3 pb-1 text-xs text-muted-foreground">{user.name}</div>
          ) : null}
          <div className="px-1 pb-1">
            <LangToggle />
          </div>
          <LogoutButton className="w-full justify-start" />
        </div>
      </aside>

      {/* Contenu */}
      <div className="pb-20 md:pb-0 md:pl-60">
        {/* Header mobile */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-background/90 px-4 backdrop-blur md:hidden">
          <Brand />
          <div className="flex items-center gap-2">
            <LangToggle />
            <LogoutButton className="px-2 py-1 text-xs" />
          </div>
        </header>
        <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">{children}</main>
      </div>

      {/* Bottom nav mobile */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card md:hidden">
        <div className={`grid ${isRecruiter ? "grid-cols-3" : "grid-cols-4"}`}>
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium transition ${
                  isActive ? "text-primary" : "text-muted-foreground"
                }`
              }
            >
              <item.icon className="h-5 w-5" aria-hidden="true" />
              <span className="max-w-24 truncate">{item.label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
