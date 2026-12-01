import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { FeedbackItemDto } from "@leveldev/shared";
import { apiFetch, ApiError } from "../lib/api.js";
import { useAuth } from "../lib/auth.js";
import { AppShell } from "../components/AppShell.js";
import {
  Alert,
  BackLink,
  Badge,
  Button,
  Card,
  EmptyState,
  Select,
  StatusPill,
} from "../components/ui.js";
import type { StatusTone } from "../components/ui.js";

const TYPES = ["", "BUG", "IDEA", "CONTENT", "OTHER", "GENERAL"] as const;
const STATUSES = ["", "NEW", "READ", "DONE"] as const;

const STATUS_TONE: Record<string, StatusTone> = {
  NEW: "warning",
  READ: "primary",
  DONE: "success",
};

/** Page admin : liste des feedbacks, filtres type/statut, changement de statut. */
export function AdminFeedbackPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState<string | null>(null);

  const query = new URLSearchParams();
  if (type) query.set("type", type);
  if (status) query.set("status", status);
  const qs = query.toString();

  const { data, isLoading } = useQuery({
    queryKey: ["admin-feedback", type, status],
    queryFn: () => apiFetch<{ items: FeedbackItemDto[] }>(`/feedback/admin${qs ? `?${qs}` : ""}`),
    enabled: user?.role === "ADMIN",
  });

  const setItemStatus = async (id: string, next: string) => {
    setError(null);
    try {
      await apiFetch(`/feedback/admin/${id}`, { method: "PATCH", body: { status: next } });
      await queryClient.invalidateQueries({ queryKey: ["admin-feedback"] });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("feedback.sendError"));
    }
  };

  if (user && user.role !== "ADMIN") {
    return (
      <AppShell>
        <Alert kind="error">{t("adminFeedback.forbidden")}</Alert>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <BackLink to="/dashboard" className="mb-4" />
      <h1 className="text-2xl font-bold">{t("adminFeedback.title")}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{t("adminFeedback.desc")}</p>

      <div className="mt-4 flex flex-wrap gap-3">
        <Select
          value={type}
          onChange={(e) => {
            setType(e.target.value);
          }}
          aria-label={t("adminFeedback.type")}
          className="w-auto"
        >
          <option value="">
            {t("adminFeedback.type")} : {t("adminFeedback.all")}
          </option>
          {TYPES.filter(Boolean).map((v) => (
            <option key={v} value={v}>
              {t(`adminFeedback.categories.${v}`)}
            </option>
          ))}
        </Select>
        <Select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
          }}
          aria-label={t("adminFeedback.status")}
          className="w-auto"
        >
          <option value="">
            {t("adminFeedback.status")} : {t("adminFeedback.all")}
          </option>
          {STATUSES.filter(Boolean).map((v) => (
            <option key={v} value={v}>
              {t(`adminFeedback.statuses.${v}`)}
            </option>
          ))}
        </Select>
      </div>

      {error ? (
        <div className="mt-4">
          <Alert kind="error">{error}</Alert>
        </div>
      ) : null}

      <div className="mt-4 space-y-3">
        {isLoading ? (
          <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
        ) : (data?.items.length ?? 0) === 0 ? (
          <EmptyState title={t("adminFeedback.empty")} />
        ) : (
          data?.items.map((f) => (
            <Card key={f.id} className="p-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <Badge>{t(`adminFeedback.categories.${f.category}`)}</Badge>
                {f.rating !== null ? <span>★ {f.rating}/5</span> : null}
                <StatusPill tone={STATUS_TONE[f.status] ?? "muted"}>
                  {t(`adminFeedback.statuses.${f.status}`)}
                </StatusPill>
                <span>{new Date(f.createdAt).toLocaleString()}</span>
                {f.route ? <span className="truncate">{f.route}</span> : null}
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm">{f.message}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="text-xs text-muted-foreground">
                  {f.userId ? `${t("adminFeedback.user")} ${f.userId.slice(0, 8)}…` : "—"}
                </span>
                <div className="ml-auto flex gap-1">
                  {(["NEW", "READ", "DONE"] as const).map((s) => (
                    <Button
                      key={s}
                      variant={f.status === s ? "primary" : "secondary"}
                      className="px-2 py-1 text-xs"
                      onClick={() => void setItemStatus(f.id, s)}
                    >
                      {t(`adminFeedback.statuses.${s}`)}
                    </Button>
                  ))}
                </div>
              </div>
            </Card>
          ))
        )}
      </div>
    </AppShell>
  );
}
