import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";

function Page({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-2xl font-bold">{title}</h1>
      <div className="mt-4 space-y-3 text-sm leading-relaxed text-muted-foreground">{children}</div>
      <p className="mt-8 text-sm">
        <Link to="/" className="text-primary hover:underline">
          ← LevelDev
        </Link>
      </p>
    </main>
  );
}

export function PrivacyPage() {
  const { t } = useTranslation();
  return (
    <Page title={t("legal.privacyTitle")}>
      <p>{t("legal.privacyIntro")}</p>
      <h2 className="pt-2 font-semibold text-foreground">{t("legal.collectedTitle")}</h2>
      <ul className="list-disc pl-5">
        <li>{t("legal.collectedAccount")}</li>
        <li>{t("legal.collectedCandidate")}</li>
        <li>{t("legal.collectedUsage")}</li>
      </ul>
      <h2 className="pt-2 font-semibold text-foreground">{t("legal.useTitle")}</h2>
      <p>{t("legal.useBody")}</p>
      <h2 className="pt-2 font-semibold text-foreground">{t("legal.retentionTitle")}</h2>
      <p>{t("legal.retentionBody")}</p>
      <p>{t("legal.privacyFeedback")}</p>
      <h2 className="pt-2 font-semibold text-foreground">{t("legal.rightsTitle")}</h2>
      <p>{t("legal.rightsBody")}</p>
      <h2 className="pt-2 font-semibold text-foreground">{t("legal.contactTitle")}</h2>
      <p>{t("legal.contactBody")}</p>
    </Page>
  );
}

export function TermsPage() {
  const { t } = useTranslation();
  return (
    <Page title={t("legal.termsTitle")}>
      <p>{t("legal.termsIntro")}</p>
      <h2 className="pt-2 font-semibold text-foreground">{t("legal.serviceTitle")}</h2>
      <p>{t("legal.serviceBody")}</p>
      <h2 className="pt-2 font-semibold text-foreground">{t("legal.recruiterTitle")}</h2>
      <p>{t("legal.recruiterBody")}</p>
      <h2 className="pt-2 font-semibold text-foreground">{t("legal.liabilityTitle")}</h2>
      <p>{t("legal.liabilityBody")}</p>
    </Page>
  );
}
