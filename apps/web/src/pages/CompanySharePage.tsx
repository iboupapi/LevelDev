import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../lib/api.js";
import { Alert, BackLink, Button, Input } from "../components/ui.js";

interface Detail {
  id: string;
  title: string;
  status: string;
  isPublished: boolean;
  publicToken: string | null;
  expiresAt: string | null;
  showResultToCandidate: boolean;
}

export function CompanySharePage() {
  const { t } = useTranslation();
  const { id = "" } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [copied, setCopied] = useState(false);
  const [expiry, setExpiry] = useState("");
  const [busy, setBusy] = useState(false);

  const { data: test, error } = useQuery({
    queryKey: ["company-test", id],
    queryFn: () => apiFetch<Detail>(`/company/tests/${id}`),
  });

  if (error || !test) {
    return (
      <main className="mx-auto max-w-xl px-4 py-10">
        <Alert kind="error">{t("common.error")}</Alert>
      </main>
    );
  }
  if (!test.isPublished) {
    return (
      <main className="mx-auto max-w-xl px-4 py-10">
        <Alert kind="info">{t("company.draft")}</Alert>
        <Button
          className="mt-4"
          onClick={() => {
            navigate(`/company/tests/${id}/review`);
          }}
        >
          {t("company.review")}
        </Button>
      </main>
    );
  }

  const link = test.publicToken ? `${window.location.origin}/t/${test.publicToken}` : null;

  const copy = async () => {
    if (!link) return;
    await navigator.clipboard.writeText(link).catch(() => undefined);
    setCopied(true);
    setTimeout(() => {
      setCopied(false);
    }, 2000);
  };

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      await qc.invalidateQueries({ queryKey: ["company-test", id] });
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto max-w-xl px-4 py-10">
      <BackLink to="/dashboard" className="mb-4" />
      <h1 className="text-2xl font-bold">{test.title}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{t("company.share")}</p>

      {link ? (
        <div className="mt-4 flex gap-2">
          <Input readOnly value={link} className="flex-1" />
          <Button onClick={() => void copy()}>
            {copied ? t("company.linkCopied") : t("company.copyLink")}
          </Button>
        </div>
      ) : (
        <Alert kind="error">{t("public.invalidLink")}</Alert>
      )}

      <div className="mt-6 space-y-4 rounded-lg border border-border bg-card p-4">
        <div>
          <label className="mb-1 block text-sm font-medium">{t("company.expiresAt")}</label>
          <div className="flex gap-2">
            <Input
              type="datetime-local"
              value={expiry}
              onChange={(e) => {
                setExpiry(e.target.value);
              }}
            />
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() =>
                void act(() =>
                  apiFetch(`/company/tests/${id}/public-link`, {
                    method: "PATCH",
                    body: {
                      expiresAt: expiry ? new Date(expiry).toISOString() : null,
                    },
                  }),
                )
              }
            >
              {t("common.save")}
            </Button>
          </div>
          {test.expiresAt ? (
            <p className="mt-1 text-xs text-muted-foreground">
              {new Date(test.expiresAt).toLocaleString()}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() =>
              void act(() =>
                apiFetch(`/company/tests/${id}/public-token/regenerate`, { method: "POST" }),
              )
            }
          >
            {t("company.regenerateLink")}
          </Button>
          {test.publicToken ? (
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() =>
                void act(() => apiFetch(`/company/tests/${id}/public-token`, { method: "DELETE" }))
              }
            >
              {t("company.disableLink")}
            </Button>
          ) : null}
          <Link to={`/tests/${id}/results`} className="text-sm text-primary hover:underline">
            {t("company.results")}
          </Link>
        </div>
      </div>
    </main>
  );
}
