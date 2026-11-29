import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";

export function LoginPage() {
  const { t } = useTranslation();
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-4">
      <h1 className="text-2xl font-bold">{t("auth.login")}</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {t("auth.hasAccount")} <Link to="/register">{t("auth.register")}</Link>
      </p>
      <p className="mt-6 text-sm text-muted-foreground">
        {t("common.loading") /* Sprint 1 : formulaire de connexion */}
      </p>
    </main>
  );
}
