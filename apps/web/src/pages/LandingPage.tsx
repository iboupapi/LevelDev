import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { PublicShell } from "../components/AppShell.js";
import { Badge, Button, Card, ProgressBar, StatusPill } from "../components/ui.js";

const FEATURES = [
  {
    key: "landing.features.personalized",
    icon: (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-5 w-5"
        aria-hidden="true"
      >
        <path d="M12 3l1.9 5.8L20 10l-6.1 1.2L12 17l-1.9-5.8L4 10l6.1-1.2L12 3z" />
        <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z" />
      </svg>
    ),
  },
  {
    key: "landing.features.feedback",
    icon: (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-5 w-5"
        aria-hidden="true"
      >
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        <path d="M9 10h.01" />
        <path d="M13 10h.01" />
        <path d="M17 10h.01" />
      </svg>
    ),
  },
  {
    key: "landing.features.progress",
    icon: (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-5 w-5"
        aria-hidden="true"
      >
        <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
      </svg>
    ),
  },
  {
    key: "landing.features.hiring",
    icon: (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-5 w-5"
        aria-hidden="true"
      >
        <rect width="8" height="4" x="8" y="2" rx="1" ry="1" />
        <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
        <path d="M12 11h4" />
        <path d="M12 16h4" />
        <path d="M8 11h.01" />
        <path d="M8 16h.01" />
      </svg>
    ),
  },
] as const;

/** Aperçu gamifié décoratif (données fictives, purement visuel). */
function GamificationPreview() {
  const { t } = useTranslation();
  return (
    <Card className="w-full max-w-sm space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {t("gamif.level")}
          </div>
          <div className="text-2xl font-bold">4</div>
        </div>
        <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-warning/50 bg-warning/10 text-sm font-bold text-warning-foreground dark:text-warning">
          4
        </div>
      </div>
      <div>
        <div className="mb-1 flex justify-between text-xs text-muted-foreground">
          <span>{t("gamif.totalXp")}</span>
          <span>720 XP</span>
        </div>
        <ProgressBar value={60} />
      </div>
      <div className="flex items-center gap-4 text-sm">
        <StatusPill tone="warning">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="currentColor"
            className="h-3.5 w-3.5"
            aria-hidden="true"
          >
            <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z" />
          </svg>
          5 {t("gamif.streak")}
        </StatusPill>
        <Badge>{t("badgeNames.FIRST_TEST")}</Badge>
      </div>
    </Card>
  );
}

export function LandingPage() {
  const { t } = useTranslation();

  return (
    <PublicShell>
      <main>
        {/* Hero */}
        <section className="mx-auto grid max-w-5xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-2 lg:py-20">
          <div className="text-center lg:text-left">
            <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">{t("landing.title")}</h1>
            <p className="mt-4 max-w-xl text-lg text-muted-foreground lg:mx-0 mx-auto">
              {t("landing.subtitle")}
            </p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row lg:justify-start">
              <Link to="/register">
                <Button className="w-full px-6 py-3 sm:w-auto">{t("landing.ctaCandidate")}</Button>
              </Link>
              <Link to="/login?mode=recruiter">
                <Button variant="secondary" className="w-full border-border px-6 py-3 sm:w-auto">
                  {t("landing.ctaRecruiter")}
                </Button>
              </Link>
            </div>
          </div>
          <div className="flex justify-center lg:justify-end">
            <GamificationPreview />
          </div>
        </section>

        {/* Features */}
        <section className="border-t border-border/60 bg-muted/40">
          <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6">
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {FEATURES.map((f) => (
                <li key={f.key}>
                  <Card className="h-full space-y-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      {f.icon}
                    </span>
                    <p className="text-sm font-medium leading-snug">{t(f.key)}</p>
                  </Card>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Footer */}
        <footer className="border-t border-border/60">
          <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-3 px-4 py-6 text-sm text-muted-foreground sm:flex-row sm:px-6">
            <span>© LevelDev</span>
            <nav className="flex gap-4">
              <Link to="/legal/privacy" className="transition hover:text-foreground">
                {t("legal.privacyTitle")}
              </Link>
              <Link to="/legal/terms" className="transition hover:text-foreground">
                {t("legal.termsTitle")}
              </Link>
            </nav>
          </div>
        </footer>
      </main>
    </PublicShell>
  );
}
