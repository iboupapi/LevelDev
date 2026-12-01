import { afterAll, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../app.js";
import { prisma } from "../../common/prisma.js";
import { API_PREFIX } from "@leveldev/shared";
import { setEnvForTests } from "../../config/env.js";

const app = createApp();
const AUTH = `${API_PREFIX}/auth`;
const TESTS = `${API_PREFIX}/tests`;
const ATTEMPTS = `${API_PREFIX}/attempts`;
const QUESTIONS = `${API_PREFIX}/questions`;

let counter = 0;
function uniqueEmail() {
  counter += 1;
  return `flow${String(Date.now())}${String(counter)}@test.dev`;
}

async function registerAndLogin() {
  const email = uniqueEmail();
  const reg = await request(app)
    .post(`${AUTH}/register`)
    .send({ email, password: "Password123!", name: "Flow User" });
  expect(reg.status).toBe(201);
  return reg.body.data.accessToken as string;
}

async function waitForTest(token: string, testId: string, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const res = await request(app)
      .get(`${TESTS}/${testId}`)
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    const status = res.body.data.status as string;
    if (status === "READY" || status === "FAILED") return res.body.data;
    if (Date.now() > deadline) throw new Error(`test stuck in ${status}`);
    await new Promise((r) => setTimeout(r, 200));
  }
}

async function waitForResult(token: string, attemptId: string, timeoutMs = 20_000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const res = await request(app)
      .get(`${ATTEMPTS}/${attemptId}/result`)
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    const status = (res.body.data.status ?? res.body.data) as string;
    if (status === "GRADED") return res.body.data;
    if (status === "EXPIRED") throw new Error("attempt expired");
    if (Date.now() > deadline) throw new Error(`grading stuck in ${status}`);
    await new Promise((r) => setTimeout(r, 250));
  }
}

afterAll(async () => {
  await prisma.$disconnect();
});

describe("practice flow end-to-end", () => {
  it("create → generate → start → answer → submit → result → report", async () => {
    const token = await registerAndLogin();
    const auth = { Authorization: `Bearer ${token}` };

    // 1. Création du test
    const create = await request(app)
      .post(TESTS)
      .set(auth)
      .send({
        title: "Flow test",
        level: "JUNIOR",
        language: "fr",
        technologies: [{ slug: "javascript", label: "JavaScript", weight: 1 }],
        questionCount: 5,
        durationMinutes: 10,
        questionTypes: { mcqSingle: 60, mcqMulti: 20, open: 20 },
      });
    expect(create.status).toBe(201);
    const testId = create.body.data.id as string;
    expect(create.body.data.status).toBe("GENERATING");

    // 2. Attente de la génération (FakeLlmClient en test)
    const test = await waitForTest(token, testId);
    expect(test.status).toBe("READY");

    // 3. Démarrage de la tentative
    const start = await request(app).post(`${ATTEMPTS}/tests/${testId}/start`).set(auth);
    expect(start.status).toBe(200);
    const attemptId = start.body.data.attemptId as string;
    expect(attemptId).toBeTruthy();

    // 4. Récupération des questions (corrigés non exposés)
    const attempt = await request(app).get(`${ATTEMPTS}/${attemptId}`).set(auth);
    expect(attempt.status).toBe(200);
    const questions = attempt.body.data.questions as {
      id: string;
      type: string;
      options: { id: string }[];
    }[];
    // FakeLlmClient + dédoublonnage Jaccard : le nombre exact peut varier.
    expect(questions.length).toBeGreaterThanOrEqual(3);
    expect(questions.length).toBeLessThanOrEqual(5);
    for (const q of questions) {
      expect(q).not.toHaveProperty("correctOptionIds");
      expect(q).not.toHaveProperty("referenceAnswer");
    }

    // 5. Réponses : 1ère option pour les MCQ, texte pour les OPEN
    for (const q of questions) {
      if (q.type === "OPEN") {
        const res = await request(app)
          .put(`${ATTEMPTS}/${attemptId}/questions/${q.id}/answer`)
          .set(auth)
          .send({ textAnswer: "Réponse de test du candidat." });
        expect(res.status).toBe(200);
      } else if (q.options.length > 0) {
        const res = await request(app)
          .put(`${ATTEMPTS}/${attemptId}/questions/${q.id}/answer`)
          .set(auth)
          .send({ selectedOptionIds: [q.options[0]?.id ?? "a"] });
        expect(res.status).toBe(200);
      }
    }

    // 6. Soumission + attente du grading
    const submit = await request(app).post(`${ATTEMPTS}/${attemptId}/submit`).set(auth);
    expect(submit.status).toBe(202);
    const result = await waitForResult(token, attemptId);
    expect(result.status).toBe("GRADED");
    expect(typeof result.scorePercent).toBe("number");
    expect(result.questions.length).toBe(questions.length);
    // Au moins une question OPEN notée par le LLM (Fake)
    const openGraded = result.questions.filter(
      (q: { gradedBy: string | null }) => q.gradedBy === "LLM",
    );
    expect(openGraded.length).toBeGreaterThan(0);

    // 7. Signalement d'une question
    const target = result.questions[0] as { id: string };
    const report = await request(app)
      .post(`${QUESTIONS}/${target.id}`)
      .set(auth)
      .send({ reason: "AMBIGUOUS", comment: "énoncé peu clair" });
    expect(report.status).toBe(200);
    expect(report.body.data.reason).toBe("AMBIGUOUS");

    // 8. Le rapport apparaît dans le résultat
    const result2 = await request(app).get(`${ATTEMPTS}/${attemptId}/result`).set(auth);
    const reported = (result2.body.data.questions as { id: string; myReport: unknown }[]).find(
      (q) => q.id === target.id,
    );
    expect(reported?.myReport).toBeTruthy();
  }, 60_000);

  it("rejects test creation when quota exceeded", async () => {
    const token = await registerAndLogin();
    const auth = { Authorization: `Bearer ${token}` };
    const prevQuota = process.env.QUOTA_PRACTICE_PER_DAY;
    setEnvForTests({ QUOTA_PRACTICE_PER_DAY: 1 });
    try {
      const payload = {
        title: "Quota test",
        level: "MID",
        language: "fr",
        technologies: [{ slug: "git", label: "Git", weight: 1 }],
        questionCount: 5,
        durationMinutes: 10,
      };
      const first = await request(app).post(TESTS).set(auth).send(payload);
      expect(first.status).toBe(201);
      const second = await request(app).post(TESTS).set(auth).send(payload);
      expect(second.status).toBe(429);
      expect(second.body.error.code).toBe("QUOTA_EXCEEDED");
    } finally {
      setEnvForTests({ QUOTA_PRACTICE_PER_DAY: prevQuota ? Number(prevQuota) : 5 });
    }
  }, 30_000);
});
