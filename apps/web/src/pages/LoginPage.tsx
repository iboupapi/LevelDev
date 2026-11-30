import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTranslation } from "react-i18next";
import { emailSchema } from "@leveldev/shared";
import { useAuth } from "../lib/auth.js";
import { ApiError } from "../lib/api.js";
import { Alert, Button, Field, Input, PasswordInput } from "../components/ui.js";
import { AuthAside, AuthShell } from "../components/AppShell.js";

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1),
});
type LoginForm = z.infer<typeof loginSchema>;

export function authErrorKey(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.code === "UNAUTHORIZED") return "auth.errors.invalidCredentials";
    if (err.code === "CONFLICT") return "auth.errors.emailTaken";
    if (err.code === "RATE_LIMITED") return "auth.errors.rateLimited";
    if (err.code === "VALIDATION_ERROR") return "auth.errors.validation";
  }
  return "auth.errors.generic";
}

export function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { login } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({ resolver: zodResolver(loginSchema) });

  const onSubmit = async (data: LoginForm) => {
    setServerError(null);
    try {
      await login(data.email, data.password);
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setServerError(t(authErrorKey(err)));
    }
  };

  return (
    <AuthShell aside={<AuthAside />}>
      <h1 className="text-center text-2xl font-bold">{t("auth.login")}</h1>
      <form
        onSubmit={(e) => {
          void handleSubmit(onSubmit)(e);
        }}
        className="mt-6 space-y-4"
        noValidate
      >
        {serverError ? <Alert kind="error">{serverError}</Alert> : null}
        <Field label={t("auth.email")} error={errors.email?.message}>
          <Input type="email" autoComplete="email" {...register("email")} />
        </Field>
        <Field label={t("auth.password")} error={errors.password?.message}>
          <PasswordInput autoComplete="current-password" {...register("password")} />
        </Field>
        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? t("common.loading") : t("auth.login")}
        </Button>
      </form>
      <div className="mt-4 flex flex-col gap-2 text-sm">
        <Link to="/forgot-password" className="text-primary hover:underline">
          {t("auth.forgotPassword")}
        </Link>
        <p className="text-muted-foreground">
          {t("auth.noAccount")}{" "}
          <Link to="/register" className="text-primary hover:underline">
            {t("auth.register")}
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
