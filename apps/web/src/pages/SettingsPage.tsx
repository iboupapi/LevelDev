import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "../lib/auth.js";
import { apiFetch, ApiError } from "../lib/api.js";
import {
  Alert,
  Button,
  Card,
  Field,
  Input,
  PasswordInput,
  Select,
  StatusPill,
} from "../components/ui.js";
import { AppShell } from "../components/AppShell.js";

function SectionTitle({ children }: { children: string }) {
  return <h2 className="text-base font-semibold">{children}</h2>;
}

const FEEDBACK_CATEGORIES = ["BUG", "IDEA", "GENERAL"] as const;

function FeedbackCard() {
  const { t } = useTranslation();
  const [category, setCategory] = useState<(typeof FEEDBACK_CATEGORIES)[number]>("GENERAL");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiFetch("/feedback", {
        method: "POST",
        body: { category, message: message.trim() },
      });
      setDone(true);
      setMessage("");
    } catch {
      setError(t("feedback.sendError"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <SectionTitle>{t("feedback.title")}</SectionTitle>
      <p className="mt-1 text-sm text-muted-foreground">{t("feedback.desc")}</p>
      {done ? (
        <Alert kind="success">
          {t("feedback.sent")}{" "}
          <button
            type="button"
            className="underline"
            onClick={() => {
              setDone(false);
            }}
          >
            {t("feedback.again")}
          </button>
        </Alert>
      ) : (
        <form onSubmit={(e) => void onSubmit(e)} className="mt-4 space-y-3">
          <Field label={t("feedback.category")}>
            <Select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value as (typeof FEEDBACK_CATEGORIES)[number]);
              }}
            >
              {FEEDBACK_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {t(`feedback.categories.${c}`)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("feedback.message")}>
            <textarea
              className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={message}
              minLength={10}
              maxLength={2000}
              required
              onChange={(e) => {
                setMessage(e.target.value);
              }}
            />
          </Field>
          {error ? <Alert kind="error">{error}</Alert> : null}
          <Button type="submit" disabled={busy || message.trim().length < 10}>
            {busy ? t("common.loading") : t("feedback.send")}
          </Button>
        </form>
      )}
    </Card>
  );
}

export function SettingsPage() {
  const { t, i18n } = useTranslation();
  const { user, refreshUser, logout } = useAuth();
  const navigate = useNavigate();

  // ---- Profil ----
  const [name, setName] = useState(user?.name ?? "");
  const [profileMsg, setProfileMsg] = useState<{ kind: "success" | "error"; text: string } | null>(
    null,
  );
  const [savingProfile, setSavingProfile] = useState(false);

  const onSaveProfile = async () => {
    setSavingProfile(true);
    setProfileMsg(null);
    try {
      await apiFetch("/auth/me", { method: "PATCH", body: { name: name.trim() } });
      await refreshUser();
      setProfileMsg({ kind: "success", text: t("common.saved") });
    } catch {
      setProfileMsg({ kind: "error", text: t("settings.saveError") });
    } finally {
      setSavingProfile(false);
    }
  };

  // ---- Mot de passe ----
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordMsg, setPasswordMsg] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);

  const onChangePassword = async () => {
    setPasswordMsg(null);
    if (newPassword !== confirmPassword) {
      setPasswordMsg({ kind: "error", text: t("auth.errors.passwordMismatch") });
      return;
    }
    setSavingPassword(true);
    try {
      await apiFetch("/auth/change-password", {
        method: "POST",
        body: { currentPassword, newPassword },
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordMsg({ kind: "success", text: t("settings.passwordUpdated") });
    } catch (err) {
      const key =
        err instanceof ApiError && err.status === 401
          ? "settings.wrongPassword"
          : err instanceof ApiError && err.code === "VALIDATION_ERROR"
            ? "auth.errors.validation"
            : "common.error";
      setPasswordMsg({ kind: "error", text: t(key) });
    } finally {
      setSavingPassword(false);
    }
  };

  // ---- Langue ----
  const lang = i18n.language.startsWith("en") ? "en" : "fr";

  // ---- Suppression de compte ----
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const onDeleteAccount = async () => {
    setDeleting(true);
    setDeleteError(null);
    try {
      await apiFetch("/auth/me", { method: "DELETE", body: { password: deletePassword } });
      await logout();
      navigate("/", { replace: true });
    } catch {
      setDeleteError(t("account.deleteError"));
    } finally {
      setDeleting(false);
    }
  };

  const roleKey =
    user?.role === "RECRUITER"
      ? "auth.roleRecruiter"
      : user?.role === "ADMIN"
        ? "auth.roleRecruiter"
        : "auth.roleCandidate";

  return (
    <AppShell>
      <h1 className="text-2xl font-bold">{t("settings.title")}</h1>

      <div className="mt-6 space-y-6">
        {/* Profil */}
        <Card>
          <SectionTitle>{t("settings.profile")}</SectionTitle>
          <p className="mt-1 text-sm text-muted-foreground">{t("settings.profileDesc")}</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label={t("auth.name")}>
              <Input
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                }}
                maxLength={100}
              />
            </Field>
            <div className="space-y-1.5">
              <span className="block text-sm font-medium">{t("settings.email")}</span>
              <p className="flex h-10 items-center text-sm text-muted-foreground">{user?.email}</p>
            </div>
          </div>
          <div className="mt-4 flex items-center gap-3">
            <Button
              onClick={() => {
                void onSaveProfile();
              }}
              disabled={savingProfile || name.trim().length === 0}
            >
              {savingProfile ? t("common.loading") : t("common.save")}
            </Button>
            {profileMsg ? (
              <Alert kind={profileMsg.kind === "success" ? "success" : "error"}>
                {profileMsg.text}
              </Alert>
            ) : null}
          </div>
          <div className="mt-3 flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">{t("settings.role")}</span>
            <StatusPill tone="primary">{t(roleKey)}</StatusPill>
          </div>
        </Card>

        {/* Sécurité */}
        <Card>
          <SectionTitle>{t("settings.security")}</SectionTitle>
          <p className="mt-1 text-sm text-muted-foreground">{t("settings.changePassword")}</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <Field label={t("settings.currentPassword")}>
              <PasswordInput
                value={currentPassword}
                onChange={(e) => {
                  setCurrentPassword(e.target.value);
                }}
                autoComplete="current-password"
              />
            </Field>
            <Field label={t("settings.newPassword")}>
              <PasswordInput
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                }}
                autoComplete="new-password"
              />
            </Field>
            <Field label={t("settings.confirmNewPassword")}>
              <PasswordInput
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                }}
                autoComplete="new-password"
              />
            </Field>
          </div>
          <div className="mt-4 flex items-center gap-3">
            <Button
              variant="secondary"
              onClick={() => {
                void onChangePassword();
              }}
              disabled={
                savingPassword ||
                currentPassword.length === 0 ||
                newPassword.length === 0 ||
                confirmPassword.length === 0
              }
            >
              {savingPassword ? t("common.loading") : t("settings.updatePassword")}
            </Button>
            {passwordMsg ? (
              <Alert kind={passwordMsg.kind === "success" ? "success" : "error"}>
                {passwordMsg.text}
              </Alert>
            ) : null}
          </div>
        </Card>

        {/* Préférences */}
        <Card>
          <SectionTitle>{t("settings.preferences")}</SectionTitle>
          <p className="mt-1 text-sm text-muted-foreground">{t("settings.languageDesc")}</p>
          <div className="mt-4 flex gap-2">
            {(["fr", "en"] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => {
                  void i18n.changeLanguage(l);
                }}
                className={`rounded-md border px-4 py-2 text-sm font-medium transition ${
                  lang === l
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border text-muted-foreground hover:bg-muted"
                }`}
                aria-pressed={lang === l}
              >
                {l === "fr" ? "Français" : "English"}
              </button>
            ))}
          </div>
        </Card>

        {/* Feedback */}
        <FeedbackCard />

        {/* Zone dangereuse */}
        <Card className="border-destructive/30">
          <SectionTitle>{t("settings.dangerZone")}</SectionTitle>
          <h3 className="mt-3 font-semibold text-destructive">{t("account.deleteTitle")}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{t("account.deleteWarning")}</p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <Input
              type="password"
              value={deletePassword}
              onChange={(e) => {
                setDeletePassword(e.target.value);
              }}
              placeholder={t("account.passwordPlaceholder")}
              className="w-full sm:max-w-xs"
            />
            <Button
              variant="destructive"
              disabled={deleting || deletePassword.length === 0}
              onClick={() => {
                void onDeleteAccount();
              }}
            >
              {deleting ? t("account.deleting") : t("account.deleteButton")}
            </Button>
          </div>
          {deleteError ? <p className="mt-2 text-sm text-destructive">{deleteError}</p> : null}
        </Card>
      </div>
    </AppShell>
  );
}
