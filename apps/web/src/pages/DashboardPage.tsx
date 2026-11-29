import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "../lib/auth.js";
import { Alert, Button } from "../components/ui.js";

export function DashboardPage() {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const onLogout = async () => {
    await logout();
    navigate("/", { replace: true });
  };

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t("dashboard.title")}</h1>
          <p className="text-sm text-muted-foreground">
            {user?.name} · {user?.email}
          </p>
        </div>
        <Button variant="secondary" onClick={() => void onLogout()}>
          {t("auth.logout")}
        </Button>
      </header>

      <div className="mt-8">
        <Alert kind="info">{t("dashboard.comingSoon")}</Alert>
      </div>
    </main>
  );
}
