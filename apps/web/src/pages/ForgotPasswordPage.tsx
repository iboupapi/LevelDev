import { useState } from "react";
import { Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTranslation } from "react-i18next";
import { emailSchema } from "@leveldev/shared";
import { apiFetch } from "../lib/api.js";
import { Alert, Button, Field, Input } from "../components/ui.js";
import { AuthShell } from "../components/AppShell.js";

const forgotSchema = z.object({ email: emailSchema });
type ForgotForm = z.infer<typeof forgotSchema>;

export function ForgotPasswordPage() {
  const { t } = useTranslation();
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotForm>({ resolver: zodResolver(forgotSchema) });

  const onSubmit = async (data: ForgotForm) => {
    setError(null);
    try {
      await apiFetch("/auth/forgot-password", {
        method: "POST",
        body: data,
        auth: false,
        retryOn401: false,
      });
      setSent(true);
    } catch {
      setError(t("auth.errors.generic"));
    }
  };

  return (
    <AuthShell>
      <h1 className="text-center text-2xl font-bold">{t("auth.forgotPassword")}</h1>
      {sent ? (
        <div className="mt-6 space-y-4">
          <Alert kind="success">{t("auth.resetEmailSent")}</Alert>
          <Link to="/login" className="text-sm text-primary hover:underline">
            {t("auth.backToLogin")}
          </Link>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            void handleSubmit(onSubmit)(e);
          }}
          className="mt-6 space-y-4"
          noValidate
        >
          {error ? <Alert kind="error">{error}</Alert> : null}
          <Field label={t("auth.email")} error={errors.email?.message}>
            <Input type="email" autoComplete="email" {...register("email")} />
          </Field>
          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? t("common.loading") : t("auth.sendResetLink")}
          </Button>
        </form>
      )}
      <Link to="/login" className="mt-4 text-sm text-muted-foreground hover:underline">
        {t("auth.backToLogin")}
      </Link>
    </AuthShell>
  );
}
