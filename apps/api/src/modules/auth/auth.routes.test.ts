import { afterAll, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../app.js";
import { prisma } from "../../common/prisma.js";
import { API_PREFIX } from "@leveldev/shared";
import { usersRepository } from "../users/users.repository.js";
import { hashToken } from "./tokens.js";

const app = createApp();
const BASE = `${API_PREFIX}/auth`;
let counter = 0;

function uniqueEmail() {
  counter += 1;
  return `user${String(Date.now())}${String(counter)}@test.dev`;
}

function extractRefreshCookie(res: request.Response): string {
  const cookies = res.headers["set-cookie"] as string[] | string | undefined;
  expect(cookies).toBeDefined();
  const raw = Array.isArray(cookies) ? cookies[0] : cookies;
  const match = /ld_refresh=([^;]+)/.exec(raw ?? "");
  if (!match?.[1]) throw new Error("refresh cookie missing");
  return match[1];
}

afterAll(async () => {
  await prisma.$disconnect();
});

describe("POST /auth/register", () => {
  it("creates a user and returns tokens + sets refresh cookie", async () => {
    const email = uniqueEmail();
    const res = await request(app)
      .post(`${BASE}/register`)
      .send({ email, password: "Password123!", name: "Test User" });

    expect(res.status).toBe(201);
    expect(res.body.data.accessToken).toBeTruthy();
    expect(res.body.data.user.email).toBe(email);
    expect(res.body.data.user.role).toBe("CANDIDATE");
    expect(res.body.data.user).not.toHaveProperty("passwordHash");
    expect(extractRefreshCookie(res)).toBeTruthy();
  });

  it("rejects duplicate email with 409", async () => {
    const email = uniqueEmail();
    await request(app)
      .post(`${BASE}/register`)
      .send({ email, password: "Password123!", name: "A" });
    const res = await request(app)
      .post(`${BASE}/register`)
      .send({ email, password: "Password123!", name: "B" });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("CONFLICT");
  });

  it("rejects weak password with 422", async () => {
    const res = await request(app)
      .post(`${BASE}/register`)
      .send({ email: uniqueEmail(), password: "short", name: "X" });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("POST /auth/login", () => {
  it("logs in with valid credentials", async () => {
    const email = uniqueEmail();
    await request(app)
      .post(`${BASE}/register`)
      .send({ email, password: "Password123!", name: "L" });
    const res = await request(app).post(`${BASE}/login`).send({ email, password: "Password123!" });
    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toBeTruthy();
  });

  it("rejects wrong password with 401", async () => {
    const email = uniqueEmail();
    await request(app)
      .post(`${BASE}/register`)
      .send({ email, password: "Password123!", name: "L" });
    const res = await request(app).post(`${BASE}/login`).send({ email, password: "WrongPass123!" });
    expect(res.status).toBe(401);
  });
});

describe("GET /auth/me", () => {
  it("returns the current user with a valid access token", async () => {
    const email = uniqueEmail();
    const reg = await request(app)
      .post(`${BASE}/register`)
      .send({ email, password: "Password123!", name: "Me" });
    const token = reg.body.data.accessToken as string;

    const res = await request(app).get(`${BASE}/me`).set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.email).toBe(email);
  });

  it("rejects missing/invalid token with 401", async () => {
    expect((await request(app).get(`${BASE}/me`)).status).toBe(401);
    expect(
      (await request(app).get(`${BASE}/me`).set("Authorization", "Bearer garbage")).status,
    ).toBe(401);
  });
});

describe("refresh token rotation", () => {
  it("rotates on refresh and rejects reuse of the old token", async () => {
    const email = uniqueEmail();
    const reg = await request(app)
      .post(`${BASE}/register`)
      .send({ email, password: "Password123!", name: "R" });
    const oldCookie = extractRefreshCookie(reg);

    const first = await request(app)
      .post(`${BASE}/refresh`)
      .set("Cookie", `ld_refresh=${oldCookie}`);
    expect(first.status).toBe(200);
    expect(first.body.data.accessToken).toBeTruthy();

    // Réutiliser l'ancien refresh token doit échouer (rotation).
    const reuse = await request(app)
      .post(`${BASE}/refresh`)
      .set("Cookie", `ld_refresh=${oldCookie}`);
    expect(reuse.status).toBe(401);
  });

  it("logout revokes the refresh token", async () => {
    const email = uniqueEmail();
    const reg = await request(app)
      .post(`${BASE}/register`)
      .send({ email, password: "Password123!", name: "L" });
    const cookie = extractRefreshCookie(reg);

    const logout = await request(app).post(`${BASE}/logout`).set("Cookie", `ld_refresh=${cookie}`);
    expect(logout.status).toBe(204);

    const refresh = await request(app)
      .post(`${BASE}/refresh`)
      .set("Cookie", `ld_refresh=${cookie}`);
    expect(refresh.status).toBe(401);
  });
});

describe("password reset", () => {
  it("forgot-password always returns 200, reset-password updates credentials", async () => {
    const email = uniqueEmail();
    await request(app)
      .post(`${BASE}/register`)
      .send({ email, password: "Password123!", name: "F" });

    const forgot = await request(app).post(`${BASE}/forgot-password`).send({ email });
    expect(forgot.status).toBe(200);

    // Email inconnu : même réponse (pas d'énumération).
    const forgotUnknown = await request(app)
      .post(`${BASE}/forgot-password`)
      .send({ email: uniqueEmail() });
    expect(forgotUnknown.status).toBe(200);

    // Simule le token envoyé par email : on crée directement le hash en base.
    const user = await usersRepository.findByEmail(email);
    if (!user) throw new Error("user not found");
    const rawToken = `test-reset-token-${String(Date.now())}`;
    await usersRepository.createPasswordReset({
      userId: user.id,
      tokenHash: hashToken(rawToken),
      expiresAt: new Date(Date.now() + 3600_000),
    });

    const reset = await request(app)
      .post(`${BASE}/reset-password`)
      .send({ token: rawToken, password: "NewPassword456!" });
    expect(reset.status).toBe(200);

    // Ancien mot de passe refusé, nouveau accepté.
    expect(
      (await request(app).post(`${BASE}/login`).send({ email, password: "Password123!" })).status,
    ).toBe(401);
    expect(
      (await request(app).post(`${BASE}/login`).send({ email, password: "NewPassword456!" }))
        .status,
    ).toBe(200);

    // Token à usage unique.
    const reuse = await request(app)
      .post(`${BASE}/reset-password`)
      .send({ token: rawToken, password: "Another789!" });
    expect(reuse.status).toBe(400);
  });
});
