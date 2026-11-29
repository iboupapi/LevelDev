import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";

export function RegisterPage() {
  const { t } = useTranslation();
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-4">
      <h1 className="text-2xl font-bold">{t("auth.register")}</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {t("auth.noAccount")} <Link to="/login">{t("auth.login")}</Link>
      </p>
      <p className="mt-6 text-sm text-muted-foreground">
        {t("common.loading") /* Sprint 1 : formulaire d'inscription */}
      </p>
    </main>
  );
}
