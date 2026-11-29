import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";

export function LandingPage() {
  const { t } = useTranslation();

  const features = [
    "landing.features.personalized",
    "landing.features.feedback",
    "landing.features.progress",
    "landing.features.hiring",
  ];

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center px-4 py-16 text-center">
      <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
        {t("landing.title")}
      </h1>
      <p className="mt-4 max-w-xl text-lg text-muted-foreground">{t("landing.subtitle")}</p>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Link
          to="/register"
          className="rounded-md bg-primary px-6 py-3 text-sm font-medium text-primary-foreground transition hover:opacity-90"
        >
          {t("landing.ctaCandidate")}
        </Link>
        <Link
          to="/login?mode=recruiter"
          className="rounded-md border border-border px-6 py-3 text-sm font-medium transition hover:bg-muted"
        >
          {t("landing.ctaRecruiter")}
        </Link>
      </div>

      <ul className="mt-12 grid w-full gap-3 text-left sm:grid-cols-2">
        {features.map((key) => (
          <li key={key} className="rounded-lg border border-border p-4 text-sm">
            {t(key)}
          </li>
        ))}
      </ul>
    </main>
  );
}
