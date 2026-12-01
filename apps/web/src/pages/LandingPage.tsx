import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { PublicShell } from "../components/AppShell.js";
import { Badge, Button, Card, ProgressBar, StatusPill } from "../components/ui.js";

interface IconProps {
  className?: string;
}

function Icon({ className = "h-5 w-5", children }: IconProps & { children: ReactNode }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const STEP_ICONS = [
  <Icon key="s1">
    <circle cx="12" cy="12" r="10" />
    <circle cx="12" cy="12" r="6" />
    <circle cx="12" cy="12" r="2" />
  </Icon>,
  <Icon key="s2">
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
  </Icon>,
  <Icon key="s3">
    <rect width="8" height="4" x="8" y="2" rx="1" />
    <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
    <path d="m9 14 2 2 4-4" />
  </Icon>,
];

const BENEFIT_ICONS = [
  <Icon key="b1">
    <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
    <path d="M21 3v5h-5" />
  </Icon>,
  <Icon key="b2">
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    <path d="M9 10h.01" />
    <path d="M13 10h.01" />
    <path d="M17 10h.01" />
  </Icon>,
  <Icon key="b3">
    <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
    <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
  </Icon>,
  <Icon key="b4">
    <path d="M3 3v16a2 2 0 0 0 2 2h16" />
    <path d="m19 9-5 5-4-4-3 3" />
  </Icon>,
  <Icon key="b5">
    <path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 16.9l-6.2 4.4 2.4-7.4L2 9.4h7.6L12 2z" />
  </Icon>,
  <Icon key="b6">
    <rect width="18" height="18" x="3" y="4" rx="2" />
    <path d="M16 2v4" />
    <path d="M8 2v4" />
    <path d="M3 10h18" />
    <path d="M9 16l2 2 4-4" />
  </Icon>,
  <Icon key="b7">
    <circle cx="12" cy="12" r="10" />
    <path d="M12 6v6l4 2" />
  </Icon>,
  <Icon key="b8">
    <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
  </Icon>,
];

const LEVEL_KEYS = ["BEGINNER", "JUNIOR", "MID", "SENIOR", "LEAD"] as const;

const STEP_KEYS = ["landing.steps.0", "landing.steps.1", "landing.steps.2"] as const;
const BENEFIT_KEYS = [
  "landing.benefits.0",
  "landing.benefits.1",
  "landing.benefits.2",
  "landing.benefits.3",
  "landing.benefits.4",
  "landing.benefits.5",
  "landing.benefits.6",
  "landing.benefits.7",
] as const;
const RECRUITER_BULLET_KEYS = [
  "landing.recruiterBullets.0",
  "landing.recruiterBullets.1",
  "landing.recruiterBullets.2",
] as const;
const FAQ_KEYS = [
  "landing.faq.0",
  "landing.faq.1",
  "landing.faq.2",
  "landing.faq.3",
  "landing.faq.4",
] as const;

/** Aperçu du résultat en HTML/CSS (données fictives, purement visuel). */
function ResultPreview() {
  const { t } = useTranslation();
  return (
    <Card className="w-full max-w-sm space-y-4 border-border/80 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {t("landing.preview.scoreLabel")}
          </div>
          <div className="text-3xl font-bold tracking-tight">87/100</div>
        </div>
        <StatusPill tone="primary" className="px-3 py-1 text-sm">
          {t("levels.JUNIOR")}
        </StatusPill>
      </div>
      <div>
        <div className="mb-1.5 flex justify-between text-xs text-muted-foreground">
          <span>{t("landing.preview.xpLabel")}</span>
          <span className="font-medium text-warning-foreground dark:text-warning">
            {t("landing.preview.xpValue")}
          </span>
        </div>
        <ProgressBar value={68} barClassName="bg-warning" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Badge className="px-2.5 py-0.5">{t("landing.preview.badge")}</Badge>
        <span className="text-xs text-muted-foreground">{t("landing.preview.techs")}</span>
        <StatusPill tone="muted">React</StatusPill>
        <StatusPill tone="muted">TypeScript</StatusPill>
      </div>
      <div className="flex items-center justify-between border-t border-border/60 pt-3 text-xs text-muted-foreground">
        <span>{t("landing.preview.streak")}</span>
        <span className="font-medium text-foreground">{t("landing.preview.nextLevel")}</span>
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
            <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
              {t("landing.title")}
            </h1>
            <p className="mx-auto mt-4 max-w-xl text-lg text-muted-foreground lg:mx-0">
              {t("landing.subtitle")}
            </p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row lg:justify-start">
              <Link to="/register">
                <Button className="w-full px-6 py-3 sm:w-auto">{t("landing.ctaCandidate")}</Button>
              </Link>
              <Link to="/login">
                <Button variant="secondary" className="w-full border-border px-6 py-3 sm:w-auto">
                  {t("landing.ctaRecruiter")}
                </Button>
              </Link>
            </div>
            <p className="mt-4 text-sm text-muted-foreground">{t("landing.heroNote")}</p>
          </div>
          <div className="flex justify-center lg:justify-end">
            <div className="rotate-1 transition-transform duration-300 hover:rotate-0 lg:rotate-2">
              <ResultPreview />
            </div>
          </div>
        </section>

        {/* Comment ça marche */}
        <section className="border-t border-border/60 bg-muted/40">
          <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6">
            <h2 className="text-center text-2xl font-bold tracking-tight sm:text-3xl">
              {t("landing.howTitle")}
            </h2>
            <ol className="mt-10 grid gap-6 sm:grid-cols-3">
              {STEP_KEYS.map((key, i) => (
                <li key={key}>
                  <Card className="h-full space-y-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
                        {i + 1}
                      </span>
                      <span className="text-primary">{STEP_ICONS[i]}</span>
                    </div>
                    <h3 className="font-semibold">{t(`${key}.title`)}</h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {t(`${key}.desc`)}
                    </p>
                  </Card>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Ce que tu obtiens */}
        <section>
          <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6">
            <h2 className="text-center text-2xl font-bold tracking-tight sm:text-3xl">
              {t("landing.benefitsTitle")}
            </h2>
            <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {BENEFIT_KEYS.map((key, i) => (
                <li key={key}>
                  <Card className="h-full space-y-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      {BENEFIT_ICONS[i]}
                    </span>
                    <h3 className="text-sm font-semibold leading-snug">{t(`${key}.title`)}</h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {t(`${key}.desc`)}
                    </p>
                  </Card>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Niveaux */}
        <section className="border-t border-border/60 bg-muted/40">
          <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6">
            <h2 className="text-center text-2xl font-bold tracking-tight sm:text-3xl">
              {t("landing.levelsTitle")}
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-center text-muted-foreground">
              {t("landing.levelsSubtitle")}
            </p>
            <ol className="mt-10 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
              {LEVEL_KEYS.map((key, i) => (
                <li key={key} className="flex flex-1 items-center gap-3 sm:flex-col sm:gap-2">
                  <div className="flex items-center gap-3 sm:flex-col sm:gap-2">
                    <span
                      className={`flex h-9 w-9 items-center justify-center rounded-full border text-sm font-bold ${
                        i === 1
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card text-muted-foreground"
                      }`}
                    >
                      {i + 1}
                    </span>
                    <span
                      className={`text-sm font-semibold ${
                        i === 1 ? "text-primary" : "text-foreground"
                      }`}
                    >
                      {t(`levels.${key}`)}
                    </span>
                  </div>
                  {i < LEVEL_KEYS.length - 1 ? (
                    <span className="hidden h-px flex-1 bg-border sm:block" aria-hidden="true" />
                  ) : null}
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Recruteurs */}
        <section className="border-t border-border/60 bg-primary/5">
          <div className="mx-auto grid max-w-5xl items-center gap-8 px-4 py-14 sm:px-6 lg:grid-cols-2">
            <div>
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                {t("landing.recruiterTitle")}
              </h2>
              <p className="mt-3 text-muted-foreground">{t("landing.recruiterText")}</p>
              <ul className="mt-5 space-y-2.5">
                {RECRUITER_BULLET_KEYS.map((key) => (
                  <li key={key} className="flex items-start gap-2.5 text-sm">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                      <Icon className="h-3 w-3">
                        <path d="m5 12 5 5 9-10" />
                      </Icon>
                    </span>
                    <span>{t(key)}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex justify-center lg:justify-end">
              <Link to="/register">
                <Button className="w-full px-6 py-3 sm:w-auto">{t("landing.recruiterCta")}</Button>
              </Link>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section>
          <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
            <h2 className="text-center text-2xl font-bold tracking-tight sm:text-3xl">
              {t("landing.faqTitle")}
            </h2>
            <div className="mt-8 space-y-3">
              {FAQ_KEYS.map((key) => (
                <details
                  key={key}
                  className="group rounded-lg border border-border bg-card px-4 py-3 open:shadow-sm"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium marker:hidden [&::-webkit-details-marker]:hidden">
                    {t(`${key}.q`)}
                    <Icon className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180">
                      <path d="m6 9 6 6 6-6" />
                    </Icon>
                  </summary>
                  <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                    {t(`${key}.a`)}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* CTA final */}
        <section className="border-t border-border/60 bg-primary">
          <div className="mx-auto max-w-5xl px-4 py-14 text-center sm:px-6">
            <h2 className="text-2xl font-bold tracking-tight text-primary-foreground sm:text-3xl">
              {t("landing.finalTitle")}
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-primary-foreground/80">
              {t("landing.finalSubtitle")}
            </p>
            <Link to="/register" className="mt-8 inline-block">
              <Button
                variant="secondary"
                className="border-transparent bg-background px-6 py-3 text-foreground hover:bg-muted"
              >
                {t("landing.ctaCandidate")}
              </Button>
            </Link>
          </div>
        </section>

        {/* Footer */}
        <footer className="border-t border-border/60">
          <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-3 px-4 py-6 text-sm text-muted-foreground sm:flex-row sm:px-6">
            <span>© LevelDev</span>
            <nav className="flex flex-wrap justify-center gap-x-4 gap-y-2">
              <Link to="/legal/privacy" className="transition hover:text-foreground">
                {t("legal.privacyTitle")}
              </Link>
              <Link to="/legal/terms" className="transition hover:text-foreground">
                {t("legal.termsTitle")}
              </Link>
              <Link to="/feedback" className="transition hover:text-foreground">
                {t("nav.feedback")}
              </Link>
              <Link to="/legal/privacy" className="transition hover:text-foreground">
                {t("landing.footerContact")}
              </Link>
            </nav>
          </div>
        </footer>
      </main>
    </PublicShell>
  );
}
