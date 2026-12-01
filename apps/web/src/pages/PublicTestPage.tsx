import type { ReactNode } from "react";
import { useState } from "react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "../lib/api.js";
import { Alert, Button, Input } from "../components/ui.js";
import { Brand } from "../components/Logo.js";
import { ThemeToggle } from "../components/ThemeToggle.js";

/** Coquille minimale : logo + sélecteur de thème (page publique). */
function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-border/60">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4">
          <Brand />
          <ThemeToggle />
        </div>
      </header>
      <div className="flex-1">{children}</div>
    </div>
  );
}

interface PublicInfo {
  title: string;
  language: string;
  level: string;
  durationMinutes: number;
  questionCount: number;
  expiresAt: string | null;
}
interface PublicQuestion {
  id: string;
  type: string;
  prompt: string;
  codeSnippet: string | null;
  options: { id: string; text: string }[];
  points: number;
}
interface PublicAttempt {
  status: string;
  deadlineAt: string;
  test: { title: string; durationMinutes: number };
  questions: PublicQuestion[];
  answers: Record<string, { selectedOptionIds: string[]; textAnswer: string | null }>;
}

export function PublicTestPage() {
  const { t } = useTranslation();
  const { token = "" } = useParams<{ token: string }>();
  const [attemptToken, setAttemptToken] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [answers, setAnswers] = useState<Record<string, { sel: string[]; text: string }>>({});
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const { data: info, error: infoError } = useQuery({
    queryKey: ["public-test", token],
    queryFn: () => apiFetch<PublicInfo>(`/public/tests/${token}`),
    enabled: Boolean(token) && !attemptToken,
    retry: false,
  });

  const start = async () => {
    setError(null);
    try {
      const res = await apiFetch<{ attemptToken: string }>(`/public/tests/${token}/attempts`, {
        method: "POST",
        body: { name, email, consent },
      });
      setAttemptToken(res.attemptToken);
    } catch {
      setError(t("public.error"));
    }
  };

  const { data: attempt } = useQuery({
    queryKey: ["public-attempt"],
    queryFn: () =>
      apiFetch<PublicAttempt>("/public/attempts/current", {
        bearerToken: attemptToken ?? undefined,
      }),
    enabled: Boolean(attemptToken),
    refetchInterval: (q) => (q.state.data?.status === "GRADING" ? 3000 : false),
  });

  const save = async (qid: string) => {
    const a = answers[qid];
    if (!a) return;
    const q = attempt?.questions.find((x) => x.id === qid);
    await apiFetch(`/public/attempts/current/questions/${qid}/answer`, {
      method: "PUT",
      bearerToken: attemptToken ?? undefined,
      body: q?.type === "OPEN" ? { textAnswer: a.text } : { selectedOptionIds: a.sel },
    });
  };

  const submit = async () => {
    await apiFetch("/public/attempts/current/submit", {
      method: "POST",
      bearerToken: attemptToken ?? undefined,
    });
    const r = await apiFetch<{ status: string }>("/public/attempts/current/result", {
      bearerToken: attemptToken ?? undefined,
    });
    setDone(r.status);
  };

  if (infoError) {
    return (
      <Shell>
        <main className="mx-auto max-w-xl px-4 py-16 text-center">
          <Alert kind="error">{t("public.invalidLink")}</Alert>
        </main>
      </Shell>
    );
  }

  if (!attemptToken) {
    if (!info)
      return (
        <Shell>
          <main className="p-8 text-center">{t("common.loading")}</main>
        </Shell>
      );
    return (
      <Shell>
        <main className="mx-auto max-w-xl px-4 py-16">
          <h1 className="text-2xl font-bold">{info.title}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {t(`levels.${info.level}`)} · {info.durationMinutes} min · {info.questionCount}{" "}
            {t("tests.questions")}
          </p>
          <div className="mt-6 space-y-4 rounded-lg border border-border bg-card p-6">
            <div>
              <label className="mb-1 block text-sm font-medium">{t("public.name")}</label>
              <Input
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                }}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">{t("public.email")}</label>
              <Input
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                }}
              />
            </div>
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => {
                  setConsent(e.target.checked);
                }}
                className="mt-1"
              />
              {t("public.consent")}
            </label>
            {error ? <Alert kind="error">{error}</Alert> : null}
            <Button
              className="w-full"
              disabled={!name || !email || !consent}
              onClick={() => void start()}
            >
              {t("public.start")}
            </Button>
          </div>
        </main>
      </Shell>
    );
  }

  if (done) {
    return (
      <Shell>
        <main className="mx-auto max-w-xl px-4 py-16 text-center">
          <h1 className="text-2xl font-bold">{t("public.submitted")}</h1>
          <p className="mt-2 text-muted-foreground">
            {done === "GRADED" ? t("public.score", { score: "" }) : t("public.waitingResult")}
          </p>
        </main>
      </Shell>
    );
  }

  if (!attempt || attempt.status === "EXPIRED") {
    return (
      <Shell>
        <main className="p-8 text-center">{t("common.loading")}</main>
      </Shell>
    );
  }

  return (
    <Shell>
      <main className="mx-auto max-w-3xl px-4 py-8">
        <h1 className="text-xl font-bold">{attempt.test.title}</h1>
        <p className="text-sm text-muted-foreground">
          {t("attempt.deadline", { time: new Date(attempt.deadlineAt).toLocaleTimeString() })}
        </p>
        <div className="mt-6 space-y-6">
          {attempt.questions.map((q, i) => {
            const a = answers[q.id] ?? {
              sel: attempt.answers[q.id]?.selectedOptionIds ?? [],
              text: attempt.answers[q.id]?.textAnswer ?? "",
            };
            return (
              <div key={q.id} className="rounded-lg border border-border bg-card p-5">
                <div className="text-xs text-muted-foreground">
                  {t("tests.question")} {i + 1} · {q.type} · {q.points} pts
                </div>
                <p className="mt-1 whitespace-pre-wrap">{q.prompt}</p>
                {q.codeSnippet ? (
                  <pre className="mt-2 overflow-x-auto rounded bg-muted p-3 text-xs">
                    {q.codeSnippet}
                  </pre>
                ) : null}
                {q.type === "OPEN" ? (
                  <textarea
                    className="mt-3 w-full rounded border border-border bg-background p-2 text-sm"
                    rows={4}
                    value={a.text}
                    onChange={(e) => {
                      setAnswers((s) => ({ ...s, [q.id]: { ...a, text: e.target.value } }));
                    }}
                    onBlur={() => void save(q.id)}
                  />
                ) : (
                  <div className="mt-3 space-y-2">
                    {q.options.map((o) => (
                      <label key={o.id} className="flex items-center gap-2 text-sm">
                        <input
                          type={q.type === "MCQ_SINGLE" ? "radio" : "checkbox"}
                          name={q.id}
                          checked={a.sel.includes(o.id)}
                          onChange={(e) => {
                            const sel =
                              q.type === "MCQ_SINGLE"
                                ? [o.id]
                                : e.target.checked
                                  ? [...a.sel, o.id]
                                  : a.sel.filter((x) => x !== o.id);
                            setAnswers((s) => ({ ...s, [q.id]: { ...a, sel } }));
                            void save(q.id);
                          }}
                        />
                        {o.text}
                      </label>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className="mt-6">
          <Button onClick={() => void submit()}>{t("attempt.submit")}</Button>
        </div>
      </main>
    </Shell>
  );
}
