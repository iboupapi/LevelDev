import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { setEnvForTests } from "../../config/env.js";
import { OpenAiCompatibleLlmClient } from "./llm.openai.js";
import { buildRealLlmClient, setLlmClient } from "./llm.factory.js";
import { FakeLlmClient } from "./llm.fake.js";
import { LlmError, type GenerateJsonOptions } from "./llm.client.js";
import { estimateCostUsd } from "../../config/constants.js";

const schema = z.object({ answer: z.string() });

function opts(): GenerateJsonOptions<{ answer: string }> {
  return {
    purpose: "GENERATE",
    system: "sys",
    user: "user",
    schema,
    model: "test-model",
    maxTokens: 100,
    temperature: 0,
  };
}

function okResponse(content: string): Response {
  return new Response(
    JSON.stringify({
      choices: [{ message: { content } }],
      usage: { prompt_tokens: 10, completion_tokens: 5 },
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  setLlmClient(new FakeLlmClient());
});

describe("OpenAiCompatibleLlmClient", () => {
  it("returns parsed JSON and usage on success", async () => {
    const fetchMock = vi.fn().mockResolvedValue(okResponse('{"answer":"ok"}'));
    vi.stubGlobal("fetch", fetchMock);
    const client = new OpenAiCompatibleLlmClient({ baseUrl: "http://llm.test/v1", apiKey: "k" });
    const result = await client.generateJson(opts());
    expect(result.data).toEqual({ answer: "ok" });
    expect(result.usage).toEqual({ inputTokens: 10, outputTokens: 5 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://llm.test/v1/chat/completions");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer k");
  });

  it("retries on 429 with backoff then succeeds", async () => {
    vi.useFakeTimers();
    try {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(new Response("rate limited", { status: 429 }))
        .mockResolvedValueOnce(okResponse('{"answer":"ok"}'));
      vi.stubGlobal("fetch", fetchMock);
      const client = new OpenAiCompatibleLlmClient({ baseUrl: "http://llm.test", apiKey: "k" });
      const promise = client.generateJson(opts());
      await vi.runAllTimersAsync();
      const result = await promise;
      expect(result.data.answer).toBe("ok");
      expect(fetchMock).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("throws LlmError after retries exhausted on persistent 429", async () => {
    vi.useFakeTimers();
    try {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("rl", { status: 429 })));
      const client = new OpenAiCompatibleLlmClient({ baseUrl: "http://llm.test", apiKey: "k" });
      const promise = client.generateJson(opts());
      const assertion = expect(promise).rejects.toThrow(LlmError);
      await vi.runAllTimersAsync();
      await assertion;
      expect(vi.mocked(fetch)).toHaveBeenCalledTimes(4);
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not retry schema validation errors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(okResponse('{"wrong":1}')));
    const client = new OpenAiCompatibleLlmClient({ baseUrl: "http://llm.test", apiKey: "k" });
    await expect(client.generateJson(opts())).rejects.toThrow();
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1);
  });

  it("throws LlmError when credentials are missing", () => {
    expect(() => new OpenAiCompatibleLlmClient({ baseUrl: "", apiKey: "" })).toThrow(LlmError);
  });
});

describe("estimateCostUsd", () => {
  it("returns 0 for unknown/free models", () => {
    expect(estimateCostUsd("free-model", 1_000_000, 1_000_000)).toBe(0);
    expect(estimateCostUsd("claude-haiku-5-5", 1_000_000, 1_000_000)).toBeCloseTo(0.6);
  });
});

describe("buildRealLlmClient", () => {
  it("returns OpenAiCompatibleLlmClient when provider is openai-compatible", () => {
    setEnvForTests({
      LLM_PROVIDER: "openai-compatible",
      LLM_BASE_URL: "http://llm.test/v1",
      LLM_API_KEY: "test-key",
      ANTHROPIC_API_KEY: "",
    });
    const client = buildRealLlmClient();
    expect(client).toBeInstanceOf(OpenAiCompatibleLlmClient);
  });

  it("returns null when openai-compatible credentials are missing", () => {
    setEnvForTests({
      LLM_PROVIDER: "openai-compatible",
      LLM_BASE_URL: "",
      LLM_API_KEY: "",
      ANTHROPIC_API_KEY: "",
    });
    expect(buildRealLlmClient()).toBeNull();
  });

  it("returns null when anthropic key is missing", () => {
    setEnvForTests({ LLM_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "" });
    expect(buildRealLlmClient()).toBeNull();
  });
});
