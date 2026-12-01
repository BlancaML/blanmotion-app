// Gemini adapter: both key kinds (classic "AIza…" and newer "AQ.…" auth keys), raw error logging, model fallback.

import { afterEach, describe, expect, it, vi } from "vitest";
import { GEMINI_DEFAULT_MODEL, GeminiClient, geminiAuthOrder, normalizeGeminiModel } from "@/lib/integrations/llm/gemini";
import { LlmError, describeLlmError } from "@/lib/integrations/llm/types";
import { createLlmClient } from "@/lib/integrations/llm";

const request = { system: "sys", prompt: "hi", schema: { type: "object" }, schemaName: "x" };
// Made-up keys of each shape (not real keys).
const AQ_KEY = "AQ.Ab8RN6-fake-auth-key-for-tests-only-000000000000";
const AIZA_KEY = "AIzaSyFAKE-classic-key-for-tests-0000000";

const ok = () => Response.json({ candidates: [{ content: { parts: [{ text: '{"ok": true}' }] } }] });
const googleError = (httpStatus: number, status: string, message: string, reason?: string) =>
  Response.json(
    { error: { code: httpStatus, status, message, details: reason ? [{ "@type": "type.googleapis.com/google.rpc.ErrorInfo", reason }] : [] } },
    { status: httpStatus },
  );

type Call = { model: string; headers: Record<string, string> };
function recorder(answer: (call: Call, n: number) => Response) {
  const calls: Call[] = [];
  const fetch = (async (url: string, init: RequestInit) => {
    const call = { model: url.split("/models/")[1].replace(":generateContent", ""), headers: init.headers as Record<string, string> };
    calls.push(call);
    return answer(call, calls.length);
  }) as unknown as typeof globalThis.fetch;
  return { calls, fetch };
}

afterEach(() => vi.restoreAllMocks());

const failIfOk = (): LlmError => {
  throw new Error("expected Gemini to fail");
};

describe("Gemini API keys", () => {
  it("accepts any key shape: nothing checks for an AIza prefix", () => {
    expect(createLlmClient("gemini", { env: { GEMINI_API_KEY: AQ_KEY } })).toBeInstanceOf(GeminiClient);
    expect(createLlmClient("gemini", { env: { GEMINI_API_KEY: AIZA_KEY } })).toBeInstanceOf(GeminiClient);
    expect(createLlmClient("gemini", { browserKey: ` ${AQ_KEY} `, env: {} })).toBeInstanceOf(GeminiClient);
  });

  it("sends every key (AQ. and AIza) in Google's documented x-goog-api-key header", async () => {
    expect(geminiAuthOrder()).toEqual(["api-key", "bearer"]);
    for (const key of [AQ_KEY, AIZA_KEY]) {
      const r = recorder(() => ok());
      expect(await new GeminiClient({ apiKey: key, fetch: r.fetch }).generateJson(request)).toEqual({ ok: true });
      expect(r.calls).toHaveLength(1);
      expect(r.calls[0].headers).toMatchObject({ "x-goog-api-key": key, "Content-Type": "application/json" });
      expect(r.calls[0].headers).not.toHaveProperty("Authorization");
    }
  });

  it("tries Bearer once only if Google says the header is the wrong kind, then remembers what worked", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const r = recorder((call) =>
      call.headers.Authorization ? ok() : googleError(401, "UNAUTHENTICATED", "API key not valid. Please pass a valid API key.", "ACCESS_TOKEN_TYPE_UNSUPPORTED"),
    );
    const client = new GeminiClient({ apiKey: AQ_KEY, fetch: r.fetch });
    await client.generateJson(request);
    await client.generateJson(request);
    expect(r.calls.map((c) => ("Authorization" in c.headers ? "bearer" : "api-key"))).toEqual(["api-key", "bearer", "bearer"]);
  });

  it("explains a key Google refuses, and logs the raw status and message (never the key)", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    // What Google really sent for a just-created AQ. key: refused in x-goog-api-key, "blocked" as Bearer.
    const r = recorder((call) =>
      call.headers.Authorization
        ? googleError(401, "UNAUTHENTICATED", "Request had invalid authentication credentials. Expected OAuth 2 access token.", "API_KEY_SERVICE_BLOCKED")
        : googleError(401, "UNAUTHENTICATED", `API key not valid: ${AQ_KEY}`, "ACCESS_TOKEN_TYPE_UNSUPPORTED"),
    );
    const error = await new GeminiClient({ apiKey: AQ_KEY, fetch: r.fetch }).generateJson(request).then(failIfOk, (e: unknown) => e as LlmError);
    expect(error).toBeInstanceOf(LlmError);
    expect(error.kind).toBe("auth");
    expect(error.message).toMatch(/Google refused this key for the Gemini API\. A brand-new key can take a few minutes/);
    expect(error.detail).toBe("HTTP 401 UNAUTHENTICATED (API_KEY_SERVICE_BLOCKED): Request had invalid authentication credentials. Expected OAuth 2 access token.");
    expect(describeLlmError(error)).toContain("HTTP 401");
    // An auth problem doesn't burn through every fallback model.
    expect(new Set(r.calls.map((c) => c.model))).toEqual(new Set([GEMINI_DEFAULT_MODEL]));
    const logged = warn.mock.calls.flat().join(" ");
    expect(logged).toContain("HTTP 401 UNAUTHENTICATED");
    expect(logged).not.toContain(AQ_KEY);
  });

  it("other errors keep their raw HTTP detail for the log", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const r = recorder(() => googleError(429, "RESOURCE_EXHAUSTED", "Quota exceeded."));
    const error = await new GeminiClient({ apiKey: AIZA_KEY, fetch: r.fetch }).generateJson(request).then(failIfOk, (e: unknown) => e as LlmError);
    expect(error).toMatchObject({ kind: "rate_limit", detail: "HTTP 429 RESOURCE_EXHAUSTED: Quota exceeded." });
  });
});

describe("GEMINI_MODEL fallback", () => {
  it("cleans up the model name and uses the default when it's blank", () => {
    expect(normalizeGeminiModel(" models/gemini-3.5-flash ")).toBe("gemini-3.5-flash");
    expect(normalizeGeminiModel("")).toBe(GEMINI_DEFAULT_MODEL);
    expect(normalizeGeminiModel(undefined)).toBe(GEMINI_DEFAULT_MODEL);
  });

  it("a model that stalls (timeout) or is overloaded (503) hands over to the next one", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const models: string[] = [];
    const fetch = (async (url: string) => {
      const model = url.split("/models/")[1].replace(":generateContent", "");
      models.push(model);
      if (model === GEMINI_DEFAULT_MODEL) throw Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" });
      if (model === "gemini-flash-lite-latest") return googleError(503, "UNAVAILABLE", "This model is currently experiencing high demand.");
      return ok();
    }) as unknown as typeof globalThis.fetch;
    expect(await new GeminiClient({ apiKey: AQ_KEY, fetch }).generateJson(request)).toEqual({ ok: true });
    expect(models).toEqual([GEMINI_DEFAULT_MODEL, "gemini-flash-lite-latest", "gemini-3.5-flash"]);
  });

  it("asks for low thinking (much faster), and asks again without it if a model refuses the setting", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const bodies: Record<string, unknown>[] = [];
    const fetch = (async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { generationConfig: Record<string, unknown> };
      bodies.push(body.generationConfig);
      return body.generationConfig.thinkingConfig
        ? googleError(400, "INVALID_ARGUMENT", "Thinking level is not supported for this model.")
        : ok();
    }) as unknown as typeof globalThis.fetch;
    const client = new GeminiClient({ apiKey: AQ_KEY, fetch });
    expect(await client.generateJson(request)).toEqual({ ok: true });
    expect(bodies[0].thinkingConfig).toEqual({ thinkingLevel: "low" });
    expect(bodies[1]).not.toHaveProperty("thinkingConfig");
    await client.generateJson(request); // remembered: no second refusal
    expect(bodies).toHaveLength(3);
  });

  it("if every model is busy, it says busy (not the last model's error)", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const r = recorder((call) =>
      call.model === "gemini-flash-latest" ? googleError(404, "NOT_FOUND", "no longer available") : googleError(503, "UNAVAILABLE", "High demand."),
    );
    const error = await new GeminiClient({ apiKey: AQ_KEY, fetch: r.fetch }).generateJson(request).then(failIfOk, (e: unknown) => e as LlmError);
    expect(error).toMatchObject({ kind: "rate_limit", detail: "HTTP 503 UNAVAILABLE: High demand." });
  });

  it("an unknown model (400 or 404) falls back to a working one", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const r = recorder((call) =>
      call.model === "gemini-typo"
        ? googleError(400, "INVALID_ARGUMENT", "* GenerateContentRequest.model: unknown model gemini-typo, model not found")
        : ok(),
    );
    expect(await new GeminiClient({ apiKey: AIZA_KEY, model: "gemini-typo", fetch: r.fetch }).generateJson(request)).toEqual({ ok: true });
    expect(r.calls.map((c) => c.model)).toEqual(["gemini-typo", GEMINI_DEFAULT_MODEL]);
    expect(warn.mock.calls.flat().join(" ")).toContain(`Set GEMINI_MODEL=${GEMINI_DEFAULT_MODEL}`);
  });
});
