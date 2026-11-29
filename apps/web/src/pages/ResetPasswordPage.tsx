import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTranslation } from "react-i18next";
import { passwordSchema } from "@leveldev/shared";
import { apiFetch, ApiError } from "../lib/api.js";
import { Alert, Button, Field, Input } from "../components/ui.js";

const resetSchema = z
  .object({
    password: passwordSchema,
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, {
    message: "auth.errors.passwordMismatch",
    path: ["confirm"],
  });
type ResetForm = z.infer<typeof resetSchema>;

export function ResetPasswordPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetForm>({ resolver: zodResolver(resetSchema) });

  const onSubmit = async (data: ResetForm) => {
    setError(null);
    try {
      await apiFetch("/auth/reset-password", {
        method: "POST",
        body: { token, password: data.password },
        auth: false,
        retryOn401: false,
      });
      setDone(true);
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 400
          ? t("auth.errors.invalidResetToken")
          : t("auth.errors.generic"),
      );
    }
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-4">
      <h1 className="text-2xl font-bold">{t("auth.resetPassword")}</h1>
      {!token ? (
        <div className="mt-6 space-y-4">
          <Alert kind="error">{t("auth.errors.invalidResetToken")}</Alert>
          <Link to="/forgot-password" className="text-sm text-primary hover:underline">
            {t("auth.forgotPassword")}
          </Link>
        </div>
      ) : done ? (
        <div className="mt-6 space-y-4">
          <Alert kind="success">{t("auth.passwordResetDone")}</Alert>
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
          <Field label={t("auth.newPassword")} error={errors.password?.message}>
            <Input type="password" autoComplete="new-password" {...register("password")} />
          </Field>
          <Field label={t("auth.confirmPassword")} error={errors.confirm?.message}>
            <Input type="password" autoComplete="new-password" {...register("confirm")} />
          </Field>
          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? t("common.loading") : t("auth.resetPassword")}
          </Button>
        </form>
      )}
    </main>
  );
}
