import { useState } from "react";
import { useTranslation } from "react-i18next";
import { apiFetch } from "../lib/api.js";
import { Alert, Button, Field, Select } from "./ui.js";

const CATEGORIES = ["IDEA", "BUG", "CONTENT", "OTHER"] as const;

/**
 * Formulaire de feedback : type, note optionnelle 1-5, message 10-1000,
 * honeypot anti-spam. Envoyé à POST /feedback (auth optionnelle côté API).
 */
export function FeedbackForm({ route }: { route?: string | undefined }) {
  const { t } = useTranslation();
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("OTHER");
  const [rating, setRating] = useState(0);
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState(""); // honeypot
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
        body: {
          category,
          rating: rating > 0 ? rating : undefined,
          message: message.trim(),
          route: route ?? window.location.pathname,
          website,
        },
      });
      setDone(true);
      setMessage("");
      setRating(0);
    } catch {
      setError(t("feedback.sendError"));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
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
    );
  }

  return (
    <form onSubmit={(e) => void onSubmit(e)} className="mt-4 space-y-3">
      <Field label={t("feedback.category")}>
        <Select
          value={category}
          onChange={(e) => {
            setCategory(e.target.value as (typeof CATEGORIES)[number]);
          }}
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {t(`feedback.categories.${c}`)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={`${t("feedback.rating")} — ${t("feedback.ratingHint")}`}>
        <div className="flex gap-1" role="radiogroup" aria-label={t("feedback.rating")}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={rating === n}
              onClick={() => {
                setRating(rating === n ? 0 : n);
              }}
              className={`h-9 w-9 rounded-md border text-sm font-semibold transition ${
                rating >= n
                  ? "border-warning bg-warning/15 text-warning"
                  : "border-input bg-background text-muted-foreground hover:bg-muted"
              }`}
            >
              {n}
            </button>
          ))}
        </div>
      </Field>
      <Field label={t("feedback.message")}>
        <textarea
          className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          value={message}
          minLength={10}
          maxLength={1000}
          required
          onChange={(e) => {
            setMessage(e.target.value);
          }}
        />
      </Field>
      {/* Honeypot : invisible pour les humains, rempli par les bots. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => {
              setWebsite(e.target.value);
            }}
          />
        </label>
      </div>
      {error ? <Alert kind="error">{error}</Alert> : null}
      <Button type="submit" disabled={busy || message.trim().length < 10}>
        {busy ? t("common.loading") : t("feedback.send")}
      </Button>
    </form>
  );
}
