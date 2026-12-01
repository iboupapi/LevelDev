import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { apiDownload, apiFetch } from "../lib/api.js";
import { Alert, BackLink } from "../components/ui.js";

interface ResultRow {
  id: string;
  candidateName: string;
  candidateEmail: string;
  status: string;
  scorePercent: number | null;
  startedAt: string;
  submittedAt: string | null;
}
interface TestDetail {
  title: string;
}

export function CompanyResultsPage() {
  const { t } = useTranslation();
  const { id = "" } = useParams<{ id: string }>();
  const { data, error } = useQuery({
    queryKey: ["company-results", id],
    queryFn: () => apiFetch<ResultRow[]>(`/company/tests/${id}/results`),
  });
  const { data: test } = useQuery({
    queryKey: ["company-test", id],
    queryFn: () => apiFetch<TestDetail>(`/company/tests/${id}`),
  });
  const slug =
    (test?.title ?? "resultats")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "resultats";

  if (error) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-10">
        <Alert kind="error">{t("common.error")}</Alert>
      </main>
    );
  }
  if (!data) return <main className="p-8 text-center">{t("common.loading")}</main>;

  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <div className="flex items-center justify-between">
        <BackLink to="/dashboard" className="mb-4" />
        <h1 className="text-2xl font-bold">{t("company.results")}</h1>
        <button
          type="button"
          className="text-sm text-primary hover:underline"
          onClick={() => void apiDownload(`/company/tests/${id}/export.csv`, `${slug}.csv`)}
        >
          {t("company.exportCsv")}
        </button>
      </div>
      {data.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">{t("company.noResults")}</p>
      ) : (
        <table className="mt-4 w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-muted-foreground">
              <th className="py-2">{t("company.candidate")}</th>
              <th>{t("company.status")}</th>
              <th>{t("company.score")}</th>
              <th>{t("company.submittedAt")}</th>
            </tr>
          </thead>
          <tbody>
            {data.map((r) => (
              <tr key={r.id} className="border-b border-border">
                <td className="py-2">
                  <Link
                    to={`/company/attempts/${r.id}`}
                    className="font-medium text-primary hover:underline"
                  >
                    {r.candidateName}
                  </Link>
                  <div className="text-xs text-muted-foreground">{r.candidateEmail}</div>
                </td>
                <td>{r.status}</td>
                <td className="font-mono font-semibold">
                  {r.scorePercent === null ? "—" : `${String(r.scorePercent)} %`}
                </td>
                <td className="text-xs text-muted-foreground">
                  {r.submittedAt ? new Date(r.submittedAt).toLocaleString() : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
