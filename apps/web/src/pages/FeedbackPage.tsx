import { useTranslation } from "react-i18next";
import { PublicShell } from "../components/AppShell.js";
import { Card } from "../components/ui.js";
import { FeedbackForm } from "../components/FeedbackForm.js";

/** Page feedback publique : accessible connecté ou non (rate limit IP côté API). */
export function FeedbackPage() {
  const { t } = useTranslation();
  return (
    <PublicShell>
      <main className="mx-auto max-w-xl px-4 py-10">
        <Card>
          <h1 className="text-lg font-semibold">{t("feedback.title")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("feedback.desc")}</p>
          <FeedbackForm />
        </Card>
      </main>
    </PublicShell>
  );
}
