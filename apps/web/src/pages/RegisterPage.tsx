import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTranslation } from "react-i18next";
import { emailSchema, passwordSchema } from "@leveldev/shared";
import { useAuth } from "../lib/auth.js";
import { Alert, Button, Field, Input, PasswordInput } from "../components/ui.js";
import { AuthAside, AuthShell } from "../components/AppShell.js";
import { authErrorKey } from "./LoginPage.js";

const registerSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: emailSchema,
  password: passwordSchema,
  role: z.enum(["CANDIDATE", "RECRUITER"]),
});
type RegisterForm = z.infer<typeof registerSchema>;

export function RegisterPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { register: registerUser } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: { role: "CANDIDATE" },
  });

  const onSubmit = async (data: RegisterForm) => {
    setServerError(null);
    try {
      await registerUser(data);
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setServerError(t(authErrorKey(err)));
    }
  };

  return (
    <AuthShell aside={<AuthAside />}>
      <h1 className="text-center text-2xl font-bold">{t("auth.register")}</h1>
      <form
        onSubmit={(e) => {
          void handleSubmit(onSubmit)(e);
        }}
        className="mt-6 space-y-4"
        noValidate
      >
        {serverError ? <Alert kind="error">{serverError}</Alert> : null}
        <Field label={t("auth.name")} error={errors.name?.message}>
          <Input autoComplete="name" {...register("name")} />
        </Field>
        <Field label={t("auth.email")} error={errors.email?.message}>
          <Input type="email" autoComplete="email" {...register("email")} />
        </Field>
        <Field label={t("auth.password")} error={errors.password?.message}>
          <PasswordInput autoComplete="new-password" {...register("password")} />
        </Field>
        <Field label={t("auth.role")}>
          <div className="space-y-2">
            {(["CANDIDATE", "RECRUITER"] as const).map((r) => (
              <label
                key={r}
                className="flex cursor-pointer items-start gap-3 rounded-md border border-border p-3 has-[:checked]:border-primary"
              >
                <input type="radio" value={r} className="mt-1" {...register("role")} />
                <span>
                  <span className="block text-sm font-medium">
                    {r === "CANDIDATE" ? t("auth.roleCandidate") : t("auth.roleRecruiter")}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {r === "CANDIDATE" ? t("auth.roleCandidateDesc") : t("auth.roleRecruiterDesc")}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </Field>
        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? t("common.loading") : t("auth.register")}
        </Button>
      </form>
      <p className="mt-4 text-sm text-muted-foreground">
        {t("auth.hasAccount")}{" "}
        <Link to="/login" className="text-primary hover:underline">
          {t("auth.login")}
        </Link>
      </p>
    </AuthShell>
  );
}
