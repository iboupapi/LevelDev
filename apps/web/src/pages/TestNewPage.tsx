import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ArrowRight, Boxes, Cpu, Gauge, SlidersHorizontal, X } from "lucide-react";
import type { CreateTestInput, TestLevel } from "@leveldev/shared";
import { apiFetch, ApiError } from "../lib/api.js";
import { useAuth } from "../lib/auth.js";
import {
  Alert,
  BackLink,
  Button,
  Card,
  Field,
  Input,
  Select,
  technoStyle,
} from "../components/ui.js";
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

const STEP_ICONS = [Boxes, Gauge, SlidersHorizontal] as const;

export function TestNewPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isRecruiter = user?.role === "RECRUITER" || user?.role === "ADMIN";
  const [step, setStep] = useState(0);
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
  const [suggestions, setSuggestions] = useState<TechOption[]>([]);
  const [showResults, setShowResults] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const searchBox = useRef<HTMLDivElement>(null);

  // Suggestions populaires : liste des technologies (tri slug côté API).
  useEffect(() => {
    void apiFetch<TechOption[]>("/technologies")
      .then(setSuggestions)
      .catch(() => {
        setSuggestions([]);
      });
  }, []);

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
    if (title.trim().length === 0) {
      setError(t("tests.titleRequired"));
      return;
    }
    setSubmitting(true);
    try {
      const body: CreateTestInput = {
        kind,
        title: title.trim(),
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

  const stepKeys = ["wizard.stepTechs", "wizard.stepLevel", "wizard.stepOptions"] as const;
  const suggestedTechs = suggestions.filter((s) => !technologies.some((x) => x.slug === s.slug));

  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <BackLink to="/dashboard" className="mb-4" />
      <h1 className="text-2xl font-bold">{t("tests.new")}</h1>

      {/* Indicateur d'étapes */}
      <ol className="mt-5 flex items-center gap-2">
        {stepKeys.map((key, i) => {
          const Icon = STEP_ICONS[i] ?? Boxes;
          const state = i < step ? "done" : i === step ? "current" : "todo";
          return (
            <li key={key} className="flex flex-1 items-center gap-2">
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ${
                  state === "current"
                    ? "border-primary bg-primary text-primary-foreground"
                    : state === "done"
                      ? "border-primary/40 bg-primary/10 text-primary"
                      : "border-border bg-card text-muted-foreground"
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span
                className={`hidden text-xs font-medium sm:block ${
                  state === "todo" ? "text-muted-foreground" : "text-foreground"
                }`}
              >
                {t(key)}
              </span>
              {i < stepKeys.length - 1 ? (
                <span className="mx-1 h-px flex-1 bg-border" aria-hidden="true" />
              ) : null}
            </li>
          );
        })}
      </ol>

      <form
        onSubmit={(e) => {
          void onSubmit(e);
        }}
        className="mt-6"
        noValidate
      >
        {/* Étape 1 : technologies */}
        {step === 0 ? (
          <section className="space-y-5">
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
                          className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted"
                          onClick={() => {
                            addTech(tech);
                          }}
                        >
                          <Cpu
                            className="h-3.5 w-3.5 shrink-0"
                            style={{ color: technoStyle(tech.slug).color }}
                            aria-hidden="true"
                          />
                          {tech.label}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </Field>

            {suggestedTechs.length > 0 ? (
              <div>
                <div className="mb-2 text-xs font-medium text-muted-foreground">
                  {t("tests.suggestions")}
                </div>
                <div className="flex flex-wrap gap-2">
                  {suggestedTechs.slice(0, 10).map((tech) => (
                    <button
                      key={tech.slug}
                      type="button"
                      onClick={() => {
                        addTech(tech);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition hover:opacity-80"
                      style={technoStyle(tech.slug)}
                    >
                      <Cpu className="h-3 w-3" aria-hidden="true" />
                      {tech.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {technologies.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {technologies.map((tech) => (
                  <span
                    key={tech.slug}
                    className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm"
                    style={technoStyle(tech.slug)}
                  >
                    <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                    {tech.label}
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={tech.weight}
                      title={t("tests.techWeight")}
                      className="w-10 rounded border border-input bg-background px-1 text-center text-xs text-foreground"
                      onChange={(e) => {
                        setTechnologies(
                          technologies.map((x) =>
                            x.slug === tech.slug
                              ? {
                                  ...x,
                                  weight: Math.max(1, Math.min(10, Number(e.target.value) || 1)),
                                }
                              : x,
                          ),
                        );
                      }}
                    />
                    <button
                      type="button"
                      className="opacity-60 hover:opacity-100"
                      aria-label={t("common.delete")}
                      onClick={() => {
                        setTechnologies(technologies.filter((x) => x.slug !== tech.slug));
                      }}
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}

            <div className="flex justify-end">
              <Button
                type="button"
                onClick={() => {
                  setStep(1);
                }}
                disabled={technologies.length === 0}
              >
                {t("wizard.next")}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </section>
        ) : null}

        {/* Étape 2 : niveau */}
        {step === 1 ? (
          <section className="space-y-5">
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

            <Field label={t("tests.level")}>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                {LEVELS.map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => {
                      setLevel(l);
                    }}
                    className={`rounded-xl border p-3 text-left transition ${
                      level === l
                        ? "border-primary bg-primary/10 ring-1 ring-primary"
                        : "border-border bg-card hover:border-primary/50"
                    }`}
                  >
                    <span className="block text-sm font-semibold">{t(`levels.${l}`)}</span>
                    <span className="mt-1 block text-[11px] leading-snug text-muted-foreground">
                      {t(`levelHints.${l}`)}
                    </span>
                  </button>
                ))}
              </div>
            </Field>

            <div className="flex justify-between">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setStep(0);
                }}
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                {t("common.back")}
              </Button>
              <Button
                type="button"
                onClick={() => {
                  setStep(2);
                }}
              >
                {t("wizard.next")}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </section>
        ) : null}

        {/* Étape 3 : options + récapitulatif */}
        {step === 2 ? (
          <section className="space-y-5">
            <Field label={t("tests.title")}>
              <Input
                value={title}
                maxLength={200}
                required
                placeholder={t("tests.titlePlaceholder")}
                onChange={(e) => {
                  setTitle(e.target.value);
                }}
              />
            </Field>

            {kind === "COMPANY" ? (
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
            ) : null}

            <div className="grid grid-cols-2 gap-4">
              <Field label={t("tests.language")}>
                <Select
                  value={language}
                  onChange={(e) => {
                    setLanguage(e.target.value as "fr" | "en");
                  }}
                >
                  <option value="fr">Français</option>
                  <option value="en">English</option>
                </Select>
              </Field>
              <Field label={t("tests.typePreset")}>
                <div className="flex gap-2">
                  {(Object.keys(PRESETS) as (keyof typeof PRESETS)[]).map((p) => (
                    <Button
                      key={p}
                      type="button"
                      variant={preset === p ? "primary" : "secondary"}
                      className="px-3 py-1.5 text-xs"
                      onClick={() => {
                        setPreset(p);
                      }}
                    >
                      {t(`tests.preset${p.charAt(0).toUpperCase()}${p.slice(1)}`)}
                    </Button>
                  ))}
                </div>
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

            {/* Récapitulatif */}
            <Card className="border-primary/25 bg-primary/5" padded={false}>
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div className="text-sm">
                  <span className="font-semibold">
                    {t("wizard.recap", {
                      count: questionCount,
                      duration: durationMinutes,
                      level: t(`levels.${level}`),
                    })}
                  </span>
                  <div className="mt-0.5 flex flex-wrap gap-1.5">
                    {technologies.map((tech) => (
                      <span
                        key={tech.slug}
                        className="rounded-full border px-2 py-0.5 text-[11px] font-medium"
                        style={technoStyle(tech.slug)}
                      >
                        {tech.label}
                      </span>
                    ))}
                  </div>
                </div>
                <Button
                  type="submit"
                  disabled={submitting || technologies.length === 0 || title.trim().length === 0}
                >
                  {submitting ? t("tests.creating") : t("wizard.generate")}
                </Button>
              </div>
            </Card>

            {error ? <Alert kind="error">{error}</Alert> : null}

            <div>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setStep(1);
                }}
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                {t("common.back")}
              </Button>
            </div>
          </section>
        ) : null}
      </form>
    </main>
  );
}
