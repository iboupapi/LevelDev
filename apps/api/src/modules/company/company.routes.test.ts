import { describe, expect, it, beforeAll } from "vitest";
import request from "supertest";
import { createApp } from "../../app.js";
import { prisma } from "../../common/prisma.js";
import { setLlmClient } from "../llm/llm.factory.js";
import { FakeLlmClient } from "../llm/llm.fake.js";

const app = createApp();
let seq = 0;
const uniq = () => {
  seq += 1;
  return `${String(Date.now())}-${String(seq)}`;
};

async function register(role: "CANDIDATE" | "RECRUITER" = "RECRUITER") {
  const email = `${uniq()}@test.dev`;
  const res = await request(app)
    .post("/api/v1/auth/register")
    .send({ email, password: "Str0ng!Pass", name: "T", role });
  expect(res.status).toBe(201);
  return res.body.data.accessToken as string;
}

const companyInput = {
  kind: "COMPANY",
  title: "Entretien Go",
  language: "fr",
  level: "JUNIOR",
  technologies: [{ slug: "go", label: "Go", weight: 1 }],
  questionCount: 5,
  durationMinutes: 15,
  questionTypes: { mcqSingle: 60, mcqMulti: 20, open: 20 },
  maxAttemptsPerEmail: 1,
  showResultToCandidate: false,
  shuffleQuestions: true,
};

async function createCompanyTest(token: string) {
  const res = await request(app)
    .post("/api/v1/company/tests")
    .set("Authorization", `Bearer ${token}`)
    .send(companyInput);
  expect(res.status).toBe(201);
  const testId = res.body.data.testId as string;
  // Attend la fin de la génération (FakeLlmClient).
  for (let i = 0; i < 50; i++) {
    const t = await prisma.test.findUnique({ where: { id: testId } });
    if (t?.status === "READY") return testId;
    if (t?.status === "FAILED") throw new Error("generation failed");
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("timeout");
}

describe("company tests — auth & isolation", () => {
  beforeAll(() => {
    setLlmClient(new FakeLlmClient());
  });

  it("rejects unauthenticated and candidate access", async () => {
    expect((await request(app).post("/api/v1/company/tests").send(companyInput)).status).toBe(401);
    const cand = await register("CANDIDATE");
    expect(
      (
        await request(app)
          .post("/api/v1/company/tests")
          .set("Authorization", `Bearer ${cand}`)
          .send(companyInput)
      ).status,
    ).toBe(403);
  });

  it("recruiter cannot see another recruiter's test results", async () => {
    const r1 = await register();
    const r2 = await register();
    const testId = await createCompanyTest(r1);
    expect(
      (
        await request(app)
          .get(`/api/v1/company/tests/${testId}/results`)
          .set("Authorization", `Bearer ${r2}`)
      ).status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .get(`/api/v1/company/tests/${testId}/questions`)
          .set("Authorization", `Bearer ${r2}`)
      ).status,
    ).toBe(404);
  });

  it("practice test owner cannot use company routes on it", async () => {
    const r = await register();
    const res = await request(app)
      .post("/api/v1/tests")
      .set("Authorization", `Bearer ${r}`)
      .send({ ...companyInput, kind: "PRACTICE" });
    expect(res.status).toBe(201);
    const testId = res.body.data.id as string;
    for (let i = 0; i < 50; i++) {
      const t = await prisma.test.findUnique({ where: { id: testId } });
      if (t?.status !== "GENERATING") break;
      await new Promise((rr) => setTimeout(rr, 100));
    }
    expect(
      (
        await request(app)
          .get(`/api/v1/company/tests/${testId}/results`)
          .set("Authorization", `Bearer ${r}`)
      ).status,
    ).toBe(404);
  });
});

describe("public flow", () => {
  beforeAll(() => {
    setLlmClient(new FakeLlmClient());
  });

  it("full anonymous attempt: token, one-per-email, hidden result", async () => {
    const recruiter = await register();
    const testId = await createCompanyTest(recruiter);

    // Pas de lien public avant publication.
    expect((await request(app).get("/api/v1/public/tests/whatever")).status).toBe(404);

    // Relecture : questions avec solutions visibles pour le propriétaire.
    const qs = await request(app)
      .get(`/api/v1/company/tests/${testId}/questions`)
      .set("Authorization", `Bearer ${recruiter}`);
    expect(qs.status).toBe(200);
    expect(qs.body.data.length).toBeGreaterThan(0);

    // Publication → token.
    const pub = await request(app)
      .post(`/api/v1/company/tests/${testId}/publish`)
      .set("Authorization", `Bearer ${recruiter}`);
    expect(pub.status).toBe(200);
    const token =
      (await prisma.test.findUniqueOrThrow({ where: { id: testId } })).publicToken ?? "";
    expect(token).toMatch(/^[0-9a-f]{32}$/);

    // Questions figées après publication.
    expect(
      (
        await request(app)
          .delete(`/api/v1/company/tests/${testId}/questions/${String(qs.body.data[0].id)}`)
          .set("Authorization", `Bearer ${recruiter}`)
      ).status,
    ).toBe(409);

    // Info publique : pas de solutions.
    const info = await request(app).get(`/api/v1/public/tests/${token}`);
    expect(info.status).toBe(200);
    expect(info.body.data.questionCount).toBeGreaterThan(0);
    expect(JSON.stringify(info.body.data)).not.toContain("correctOptionIds");

    // Consentement requis.
    const noConsent = await request(app)
      .post(`/api/v1/public/tests/${token}/attempts`)
      .send({ name: "Alice", email: "alice@test.dev", consent: false });
    expect(noConsent.status).toBe(422);

    // Démarrage anonyme → attemptToken une seule fois.
    const start = await request(app)
      .post(`/api/v1/public/tests/${token}/attempts`)
      .send({ name: "Alice", email: "alice@test.dev", consent: true });
    expect(start.status).toBe(201);
    const { attemptToken } = start.body.data as {
      attemptToken: string;
    };
    expect(attemptToken).toHaveLength(64);

    // Un seul passage par email.
    const dup = await request(app)
      .post(`/api/v1/public/tests/${token}/attempts`)
      .send({ name: "Alice2", email: "alice@test.dev", consent: true });
    expect(dup.status).toBe(409);

    // Questions sans solutions + sauvegarde + submit.
    const att = await request(app)
      .get("/api/v1/public/attempts/current")
      .set("Authorization", `Bearer ${attemptToken}`);
    expect(att.status).toBe(200);
    expect(JSON.stringify(att.body.data)).not.toContain("correctOptionIds");
    const qid = att.body.data.questions[0].id as string;
    const save = await request(app)
      .put(`/api/v1/public/attempts/current/questions/${qid}/answer`)
      .set("Authorization", `Bearer ${attemptToken}`)
      .send({ selectedOptionIds: [], textAnswer: "ma reponse" });
    expect(save.status).toBe(200);

    const submit = await request(app)
      .post("/api/v1/public/attempts/current/submit")
      .set("Authorization", `Bearer ${attemptToken}`);
    expect(submit.status).toBe(200);

    // Résultat caché car showResultToCandidate=false.
    await new Promise((r) => setTimeout(r, 1500));
    const hidden = await request(app)
      .get("/api/v1/public/attempts/current/result")
      .set("Authorization", `Bearer ${attemptToken}`);
    expect(hidden.body.data.status).toBe("HIDDEN");

    // Mauvais token → 401.
    expect(
      (await request(app).get("/api/v1/public/attempts/current").set("Authorization", "Bearer bad"))
        .status,
    ).toBe(401);

    // Recruteur voit le résultat + export CSV.
    const results = await request(app)
      .get(`/api/v1/company/tests/${testId}/results`)
      .set("Authorization", `Bearer ${recruiter}`);
    expect(results.status).toBe(200);
    expect(results.body.data).toHaveLength(1);
    expect(results.body.data[0].candidateEmail).toBe("alice@test.dev");

    const csv = await request(app)
      .get(`/api/v1/company/tests/${testId}/export.csv`)
      .set("Authorization", `Bearer ${recruiter}`);
    expect(csv.status).toBe(200);
    expect(csv.headers["content-type"]).toContain("text/csv");
    expect(csv.text).toContain("alice@test.dev");

    // Désactiver le lien → 404 public.
    await request(app)
      .delete(`/api/v1/company/tests/${testId}/public-token`)
      .set("Authorization", `Bearer ${recruiter}`);
    expect((await request(app).get(`/api/v1/public/tests/${token}`)).status).toBe(404);

    // Régénérer → nouveau token fonctionne.
    await request(app)
      .post(`/api/v1/company/tests/${testId}/public-token/regenerate`)
      .set("Authorization", `Bearer ${recruiter}`);
    const t2 = (await prisma.test.findUniqueOrThrow({ where: { id: testId } })).publicToken ?? "";
    expect(t2).not.toBe(token);
    expect((await request(app).get(`/api/v1/public/tests/${t2}`)).status).toBe(200);
  }, 30000);
});
