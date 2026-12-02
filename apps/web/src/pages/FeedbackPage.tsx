import { useTranslation } from "react-i18next";
import { PublicShell } from "../components/AppShell.js";
import { BackLink, Card } from "../components/ui.js";
import { FeedbackForm } from "../components/FeedbackForm.js";
import { useAuth } from "../lib/auth.js";

/** Page feedback publique : accessible connecté ou non (rate limit IP côté API). */
export function FeedbackPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  return (
    <PublicShell>
      <main className="mx-auto max-w-xl px-4 py-10">
        <BackLink to={user ? "/dashboard" : "/"} className="mb-4" />
        <Card>
          <h1 className="text-lg font-semibold">{t("feedback.title")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("feedback.desc")}</p>
          <FeedbackForm />
        </Card>
      </main>
    </PublicShell>
  );
}
