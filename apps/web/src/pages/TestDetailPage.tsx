import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { TestDto } from "@leveldev/shared";
import { apiFetch } from "../lib/api.js";
import { Alert, BackLink, Button } from "../components/ui.js";

interface StartResponse {
  attemptId: string;
  deadlineAt: string;
  resumed: boolean;
}

export function TestDetailPage() {
  const { t } = useTranslation();
  const { id = "" } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [elapsed, setElapsed] = useState(0);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  const { data: test, error } = useQuery({
    queryKey: ["test", id],
    queryFn: () => apiFetch<TestDto>(`/tests/${id}`),
    refetchInterval: (query) => (query.state.data?.status === "GENERATING" ? 2500 : false),
  });

  useEffect(() => {
    if (test?.status !== "GENERATING") return;
    const timer = setInterval(() => {
      setElapsed((e) => e + 1);
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, [test?.status]);

  if (error) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-10">
        <Alert kind="error">{t("common.error")}</Alert>
      </main>
    );
  }
  if (!test) {
    return <main className="p-8 text-center">{t("common.loading")}</main>;
  }

  const onStart = async () => {
    setStarting(true);
    setStartError(null);
    try {
      const res = await apiFetch<StartResponse>(`/attempts/tests/${test.id}/start`, {
        method: "POST",
      });
      navigate(`/attempts/${res.attemptId}`, { replace: true });
    } catch {
      setStartError(t("common.error"));
      setStarting(false);
    }
  };

  const onRetry = async () => {
    await apiFetch<TestDto>(`/tests/${test.id}/retry`, { method: "POST" });
    setElapsed(0);
    void queryClient.invalidateQueries({ queryKey: ["test", id] });
  };

  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <BackLink to="/dashboard" className="mb-4" />
      <h1 className="text-2xl font-bold">{test.title}</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {t(`levels.${test.level}`)} · {test.questionCount} questions · {test.durationMinutes} min ·{" "}
        {test.technologies.map((x) => x.label).join(", ")}
        {test.myBestScore !== null
          ? ` · ${t("tests.bestScore")} : ${String(test.myBestScore)} %`
          : ""}
      </p>

      <div className="mt-6">
        {test.status === "GENERATING" ? (
          <div className="space-y-3">
            <Alert kind="info">
              {t("tests.generating")}
              {elapsed > 15 || test.queueDepth > 0 ? ` — ${t("tests.queueMessage")}` : ""}
            </Alert>
            <p className="text-sm text-muted-foreground">
              {t("common.loading")} ({Math.floor(elapsed)}s)
            </p>
          </div>
        ) : null}

        {test.status === "FAILED" ? (
          <div className="space-y-3">
            <Alert kind="error">{t("tests.generationFailed")}</Alert>
            <Button variant="secondary" onClick={() => void onRetry()}>
              {t("tests.retryGeneration")}
            </Button>
          </div>
        ) : null}

        {test.status === "READY" ? (
          <div className="space-y-3">
            {startError ? <Alert kind="error">{startError}</Alert> : null}
            <Button onClick={() => void onStart()} disabled={starting}>
              {starting ? t("common.loading") : t("tests.start")}
            </Button>
          </div>
        ) : null}
      </div>
    </main>
  );
}
