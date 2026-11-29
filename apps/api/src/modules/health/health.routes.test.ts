import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../app.js";
import { API_PREFIX } from "@leveldev/shared";

describe("GET /api/v1/health", () => {
  it("returns ok or degraded status", async () => {
    const res = await request(createApp()).get(`${API_PREFIX}/health`);
    expect([200]).toContain(res.status);
    expect(res.body.data).toHaveProperty("status");
    expect(res.body.data).toHaveProperty("db");
  });
});
