import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { CreateTestInput, TestLevel } from "@leveldev/shared";
import { apiFetch, ApiError } from "../lib/api.js";
import { useAuth } from "../lib/auth.js";
import { Alert, BackLink, Button, Field, Input } from "../components/ui.js";
import type { TestDto } from "@leveldev/shared";

interface TechOption {
  slug: string;
  label: string;
  category: string;
}

const LEVELS: TestLevel[] = ["BEGINNER", "JUNIOR", "MID", "SENIOR", "LEAD"];
const PRESETS = {
  balanced: { mcqSingle: 60, mcqMulti: 15, open: 25 },
  mcq: { mcqSingle: 70, mcqMulti: 30, open: 0 },
  open: { mcqSingle: 40, mcqMulti: 20, open: 40 },
} as const;

export function TestNewPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isRecruiter = user?.role === "RECRUITER" || user?.role === "ADMIN";
  const [kind, setKind] = useState<"PRACTICE" | "COMPANY">("PRACTICE");
  const [title, setTitle] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [showResult, setShowResult] = useState(false);

  const [level, setLevel] = useState<TestLevel>("JUNIOR");
  const [language, setLanguage] = useState<"fr" | "en">(i18n.language === "en" ? "en" : "fr");
  const [questionCount, setQuestionCount] = useState(10);
  const [durationMinutes, setDurationMinutes] = useState(20);
  const [preset, setPreset] = useState<keyof typeof PRESETS>("balanced");
  const [extraInstructions, setExtraInstructions] = useState("");
  const [technologies, setTechnologies] = useState<
    { slug: string; label: string; weight: number }[]
  >([]);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<TechOption[]>([]);
  const [showResults, setShowResults] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const searchBox = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      return;
    }
    const timer = setTimeout(() => {
      void apiFetch<TechOption[]>(`/technologies?q=${encodeURIComponent(q)}`)
        .then(setResults)
        .catch(() => {
          setResults([]);
        });
    }, 250);
    return () => {
      clearTimeout(timer);
    };
  }, [query]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!searchBox.current?.contains(e.target as Node)) setShowResults(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("mousedown", onClick);
    };
  }, []);

  const addTech = (tech: TechOption) => {
    if (technologies.some((x) => x.slug === tech.slug) || technologies.length >= 8) return;
    setTechnologies([...technologies, { slug: tech.slug, label: tech.label, weight: 1 }]);
    setQuery("");
    setResults([]);
    setShowResults(false);
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (technologies.length === 0) {
      setError(t("tests.techSearch"));
      return;
    }
    setSubmitting(true);
    try {
      const body: CreateTestInput = {
        kind,
        title: kind === "COMPANY" ? title.trim() : undefined,
        level,
        language,
        technologies,
        questionCount,
        durationMinutes,
        questionTypes: PRESETS[preset],
        extraInstructions: extraInstructions.trim() || undefined,
        maxAttemptsPerEmail: 1,
        shuffleQuestions: true,
        showResultToCandidate: kind === "COMPANY" ? showResult : true,
        expiresAt: kind === "COMPANY" && expiresAt ? new Date(expiresAt) : undefined,
      };
      if (kind === "COMPANY") {
        const res = await apiFetch<{ testId: string }>("/company/tests", {
          method: "POST",
          body,
        });
        navigate(`/company/tests/${res.testId}/review`, { replace: true });
      } else {
        const test = await apiFetch<TestDto>("/tests", { method: "POST", body });
        navigate(`/tests/${test.id}`, { replace: true });
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === "QUOTA_EXCEEDED") {
        setError(t("auth.errors.rateLimited"));
      } else {
        setError(t("common.error"));
      }
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <BackLink to="/dashboard" className="mb-4" />
      <h1 className="text-2xl font-bold">{t("tests.new")}</h1>
      <form onSubmit={(e) => void onSubmit(e)} className="mt-6 space-y-5">
        {isRecruiter ? (
          <Field label={t("tests.kind")}>
            <div className="flex gap-2">
              <Button
                type="button"
                variant={kind === "PRACTICE" ? "primary" : "secondary"}
                onClick={() => {
                  setKind("PRACTICE");
                }}
              >
                {t("tests.kindPractice")}
              </Button>
              <Button
                type="button"
                variant={kind === "COMPANY" ? "primary" : "secondary"}
                onClick={() => {
                  setKind("COMPANY");
                }}
              >
                {t("tests.kindCompany")}
              </Button>
            </div>
          </Field>
        ) : null}

        {kind === "COMPANY" ? (
          <>
            <Field label={t("tests.title")}>
              <Input
                value={title}
                maxLength={200}
                onChange={(e) => {
                  setTitle(e.target.value);
                }}
                required
              />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label={t("company.expiresAt")}>
                <Input
                  type="datetime-local"
                  value={expiresAt}
                  onChange={(e) => {
                    setExpiresAt(e.target.value);
                  }}
                />
              </Field>
              <label className="mt-6 flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={showResult}
                  onChange={(e) => {
                    setShowResult(e.target.checked);
                  }}
                />
                {t("company.showResult")}
              </label>
            </div>
          </>
        ) : null}

        <Field label={t("tests.technologies")}>
          <div ref={searchBox} className="relative">
            <Input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setShowResults(true);
              }}
              onFocus={() => {
                setShowResults(true);
              }}
              placeholder={t("tests.techSearch")}
            />
            {showResults && results.length > 0 ? (
              <ul className="absolute z-10 mt-1 max-h-56 w-full overflow-auto rounded-md border border-border bg-card shadow">
                {results.map((tech) => (
                  <li key={tech.slug}>
                    <button
                      type="button"
                      className="w-full px-3 py-2 text-left text-sm hover:bg-muted"
                      onClick={() => {
                        addTech(tech);
                      }}
                    >
                      {tech.label}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {technologies.map((tech) => (
              <span
                key={tech.slug}
                className="inline-flex items-center gap-2 rounded-full border border-border bg-muted px-3 py-1 text-sm"
              >
                {tech.label}
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={tech.weight}
                  title={t("tests.techWeight")}
                  className="w-10 rounded border border-input bg-background px-1 text-center text-xs"
                  onChange={(e) => {
                    setTechnologies(
                      technologies.map((x) =>
                        x.slug === tech.slug
                          ? { ...x, weight: Math.max(1, Math.min(10, Number(e.target.value) || 1)) }
                          : x,
                      ),
                    );
                  }}
                />
                <button
                  type="button"
                  className="text-muted-foreground hover:text-destructive"
                  onClick={() => {
                    setTechnologies(technologies.filter((x) => x.slug !== tech.slug));
                  }}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field label={t("tests.level")}>
            <select
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={level}
              onChange={(e) => {
                setLevel(e.target.value as TestLevel);
              }}
            >
              {LEVELS.map((l) => (
                <option key={l} value={l}>
                  {t(`levels.${l}`)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("tests.language")}>
            <select
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={language}
              onChange={(e) => {
                setLanguage(e.target.value as "fr" | "en");
              }}
            >
              <option value="fr">Français</option>
              <option value="en">English</option>
            </select>
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Field label={t("tests.questionCount")}>
            <Input
              type="number"
              min={5}
              max={30}
              value={questionCount}
              onChange={(e) => {
                setQuestionCount(Number(e.target.value));
              }}
            />
          </Field>
          <Field label={t("tests.duration")}>
            <Input
              type="number"
              min={5}
              max={120}
              value={durationMinutes}
              onChange={(e) => {
                setDurationMinutes(Number(e.target.value));
              }}
            />
          </Field>
        </div>

        <Field label={t("tests.typePreset")}>
          <div className="flex gap-2">
            {(Object.keys(PRESETS) as (keyof typeof PRESETS)[]).map((p) => (
              <Button
                key={p}
                type="button"
                variant={preset === p ? "primary" : "secondary"}
                onClick={() => {
                  setPreset(p);
                }}
              >
                {t(`tests.preset${p.charAt(0).toUpperCase()}${p.slice(1)}`)}
              </Button>
            ))}
          </div>
        </Field>

        <Field label={t("tests.extraInstructions")}>
          <textarea
            className="min-h-20 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={extraInstructions}
            maxLength={1000}
            onChange={(e) => {
              setExtraInstructions(e.target.value);
            }}
          />
        </Field>

        {error ? <Alert kind="error">{error}</Alert> : null}

        <Button type="submit" disabled={submitting || technologies.length === 0}>
          {submitting ? t("tests.creating") : t("tests.create")}
        </Button>
      </form>
    </main>
  );
}
