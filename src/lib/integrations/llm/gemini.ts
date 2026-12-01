// Google Gemini adapter: the official Generative Language REST API (generateContent),
// with structured JSON output (responseMimeType + responseJsonSchema), using plain fetch.
//
// API keys: both kinds from Google AI Studio work (the app never checks the prefix):
//   • classic keys ("AIza…") and
//   • newer auth keys ("AQ.…", bound to a service account, the default for keys made since May 2026).
// Both go in Google's documented `x-goog-api-key` header (checked live, Nov 2026). Only if Google answers
// "ACCESS_TOKEN_TYPE_UNSUPPORTED" do we try once more as `Authorization: Bearer …`.
// A brand-new auth key can be refused for a few minutes while Google switches it on.
// The key never goes in the URL ("?key="), because URLs end up in logs.
//
// Why not gemini-2.5-flash? Google has retired it for new API keys: calling it now returns
// HTTP 404 "no longer available to new users". (Checked against the live model list, Nov 2026.)

import { LlmError, errorForStatus, parseJsonText, type LlmClient, type LlmJsonRequest } from "./types";

// Change with GEMINI_MODEL in .env.local. Check Google's model list for current names.
// Flash-Lite: answered the concierge in ~1–2 s, while Flash took 18 s or was "overloaded" on the free plan (measured Nov 2026).
export const GEMINI_DEFAULT_MODEL = "gemini-3.5-flash-lite";
/**
 * Tried in order if the chosen model is unknown/retired (404, or 400 "model not found"), overloaded (503) or too slow.
 * The "-latest" names are Google's aliases for its current models. (gemini-2.5-flash isn't here: Google
 * answers 404 "no longer available to new users" for it.)
 */
export const GEMINI_FALLBACK_MODELS = ["gemini-flash-lite-latest", "gemini-3.5-flash", "gemini-flash-latest"];

export const geminiUrl = (model: string) =>
  `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

export type GeminiAuthScheme = "api-key" | "bearer";

/** Which header to try: always Google's documented x-goog-api-key first (for "AIza…" and "AQ.…" keys alike). */
export function geminiAuthOrder(): GeminiAuthScheme[] {
  return ["api-key", "bearer"];
}

/** How long one model gets to answer before we try the next one (Google's models can stall when overloaded). */
export const GEMINI_TIMEOUT_MS = 20_000;
/** No new model is tried after this long, so you never wait minutes (the built-in recipes answer instead). */
export const GEMINI_TOTAL_BUDGET_MS = 20_000;

/**
 * Gemini 3 models "think" before answering by default, which made 4 recipes take ~32 s.
 * "low" keeps the answers just as good for everyday tasks and took ~13 s (measured Nov 2026).
 * If a model doesn't accept this setting, we ask again without it.
 */
export const GEMINI_THINKING = { thinkingLevel: "low" } as const;

export function geminiAuthHeaders(scheme: GeminiAuthScheme, apiKey: string): Record<string, string> {
  return scheme === "bearer" ? { Authorization: `Bearer ${apiKey}` } : { "x-goog-api-key": apiKey };
}

/** "gemini-3.5-flash", " models/gemini-3.5-flash " → "gemini-3.5-flash"; blank → the default. */
export function normalizeGeminiModel(model: string | undefined | null): string {
  const cleaned = (model ?? "").trim().replace(/^models\//, "");
  return cleaned || GEMINI_DEFAULT_MODEL;
}

/** Google's error body: { error: { code, message, status, details: [{ reason }] } }. */
export type GeminiErrorInfo = { httpStatus: number; status: string | null; message: string | null; reason: string | null };

export async function readGeminiError(res: Response, apiKey: string): Promise<GeminiErrorInfo> {
  let text = "";
  try {
    text = await res.text();
  } catch {
    /* no body */
  }
  const redact = (s: string | null) => (s && apiKey ? s.split(apiKey).join("<key>") : s);
  try {
    const err = (JSON.parse(text) as { error?: { message?: string; status?: string; details?: { reason?: string }[] } }).error;
    return {
      httpStatus: res.status,
      status: err?.status ?? null,
      message: redact(err?.message ?? null),
      reason: err?.details?.find((d) => d.reason)?.reason ?? null,
    };
  } catch {
    return { httpStatus: res.status, status: null, message: redact(text.slice(0, 300) || null), reason: null };
  }
}

/** One log line: "HTTP 401 UNAUTHENTICATED (API_KEY_SERVICE_BLOCKED): API key not valid…". */
export const formatGeminiError = (e: GeminiErrorInfo) =>
  `HTTP ${e.httpStatus}${e.status ? ` ${e.status}` : ""}${e.reason ? ` (${e.reason})` : ""}${e.message ? `: ${e.message}` : ""}`;

/**
 * Google says the key was sent in the wrong header for its kind.
 * The reason code wins over the message: a blocked key sent as Bearer also says "Expected OAuth 2 access token",
 * but its reason (API_KEY_SERVICE_BLOCKED) shows Google did read it as a key.
 */
function isWrongAuthScheme(e: GeminiErrorInfo) {
  if (e.httpStatus !== 401) return false;
  if (e.reason) return e.reason === "ACCESS_TOKEN_TYPE_UNSUPPORTED";
  return /expected oauth 2 access token/i.test(e.message ?? "");
}

/** Worth trying another model: this one doesn't exist / is retired, or is overloaded. */
function isModelProblem(e: GeminiErrorInfo) {
  if (e.httpStatus === 404 || e.httpStatus === 503 || e.httpStatus === 504) return true;
  return e.httpStatus === 400 && /model/i.test(e.message ?? "") && /not (found|supported)|unknown|invalid/i.test(e.message ?? "");
}

function geminiAuthError(e: GeminiErrorInfo, detail: string) {
  if (e.reason === "API_KEY_SERVICE_BLOCKED" || e.reason === "ACCESS_TOKEN_TYPE_UNSUPPORTED") {
    return new LlmError(
      "auth",
      "Google refused this key for the Gemini API. A brand-new key can take a few minutes to start working; otherwise create a new key in Google AI Studio.",
      detail,
    );
  }
  return errorForStatus("Gemini", e.httpStatus, detail);
}

export class GeminiClient implements LlmClient {
  readonly id = "gemini" as const;
  readonly label = "Gemini";
  /** The header that worked last time (so we don't retry the wrong one on every request). */
  private scheme: GeminiAuthScheme | null = null;
  /** Turned off if a model refuses the thinking setting. */
  private thinking = true;

  constructor(private readonly opts: { apiKey: string; model?: string; fetch?: typeof fetch }) {}

  async generateJson(req: LlmJsonRequest): Promise<unknown> {
    const first = normalizeGeminiModel(this.opts.model);
    const models = [...new Set([first, GEMINI_DEFAULT_MODEL, ...GEMINI_FALLBACK_MODELS])];
    let lastError: GeminiErrorInfo | null = null;
    let busy: GeminiErrorInfo | null = null;
    const started = Date.now();

    for (const model of models) {
      if (lastError && Date.now() - started > GEMINI_TOTAL_BUDGET_MS) break;
      let res = await this.callWithAuth(model, req);
      if (res.status === 400 && this.thinking) {
        const info = await readGeminiError(res.clone(), this.opts.apiKey);
        if (/thinking/i.test(info.message ?? "")) {
          console.warn(`[gemini] ${model} doesn't accept the thinking setting; asking again without it.`);
          this.thinking = false;
          res = await this.callWithAuth(model, req);
        }
      }
      if (res.ok) {
        if (model !== first) console.warn(`[gemini] Answered with ${model} instead of ${first}. Set GEMINI_MODEL=${model} to skip the retry.`);
        return GeminiClient.readAnswer(res);
      }
      lastError = await readGeminiError(res, this.opts.apiKey);
      console.warn(`[gemini] ${model} failed: ${formatGeminiError(lastError)}`);
      if (lastError.httpStatus === 503 || lastError.httpStatus === 504) busy = lastError;
      if (!isModelProblem(lastError)) break; // auth, quota, bad request… another model won't help
    }

    // If models were just busy, say so (rather than "not found" from the last one we tried).
    const e = lastError && isModelProblem(lastError) && busy ? busy : lastError!;
    if (e.httpStatus === 504) {
      throw new LlmError("rate_limit", "Gemini is very busy right now and didn't answer in time. Try again in a minute.", formatGeminiError(e));
    }
    const detail = formatGeminiError(e);
    if (e.httpStatus === 401 || e.httpStatus === 403) throw geminiAuthError(e, detail);
    throw errorForStatus("Gemini", e.httpStatus, detail);
  }

  /** Call with the remembered header, or try both kinds (switching only when Google says it's the wrong kind). */
  private async callWithAuth(model: string, req: LlmJsonRequest): Promise<Response> {
    const order = this.scheme ? [this.scheme] : geminiAuthOrder();
    let res: Response | null = null;
    for (const [i, scheme] of order.entries()) {
      res = await this.call(model, req, scheme);
      if (res.ok || i === order.length - 1) {
        if (res.ok) this.scheme = scheme;
        return res;
      }
      const info = await readGeminiError(res.clone(), this.opts.apiKey);
      if (!isWrongAuthScheme(info)) {
        this.scheme = scheme; // Google understood the key in this header; the problem is something else
        return res;
      }
      console.warn(`[gemini] Key not accepted as ${scheme === "bearer" ? "Authorization: Bearer" : "x-goog-api-key"} (${formatGeminiError(info)}), trying the other header.`);
    }
    return res!;
  }

  private static async readAnswer(res: Response): Promise<unknown> {
    const data = (await res.json()) as {
      promptFeedback?: { blockReason?: string };
      candidates?: { finishReason?: string; content?: { parts?: { text?: string }[] } }[];
    };
    if (data.promptFeedback?.blockReason || data.candidates?.[0]?.finishReason === "SAFETY") {
      throw new LlmError("refusal", "Gemini declined this request. Try rephrasing it.");
    }
    const text = (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
    if (!text) throw new LlmError("bad_output", "Gemini sent an empty reply.");
    return parseJsonText("Gemini", text);
  }

  /** The request body (kept separate so the tests can check its shape). */
  static body(req: LlmJsonRequest, { thinking = true }: { thinking?: boolean } = {}) {
    return {
      systemInstruction: { parts: [{ text: req.system }] },
      contents: [{ role: "user", parts: [{ text: req.prompt }] }],
      generationConfig: {
        responseMimeType: "application/json",
        responseJsonSchema: req.schema,
        ...(thinking ? { thinkingConfig: GEMINI_THINKING } : {}),
      },
    };
  }

  private async call(model: string, req: LlmJsonRequest, scheme: GeminiAuthScheme): Promise<Response> {
    const doFetch = this.opts.fetch ?? fetch;
    try {
      return await doFetch(geminiUrl(model), {
        method: "POST",
        headers: { "Content-Type": "application/json", ...geminiAuthHeaders(scheme, this.opts.apiKey) },
        body: JSON.stringify(GeminiClient.body(req, { thinking: this.thinking })),
        signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
      });
    } catch (error) {
      // Too slow (Google's models stall when overloaded): answer like a 504, so the next model gets a turn.
      if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
        return Response.json(
          { error: { code: 504, status: "DEADLINE_EXCEEDED", message: `No answer from ${model} within ${GEMINI_TIMEOUT_MS / 1000} s.` } },
          { status: 504 },
        );
      }
      throw new LlmError("network", "Couldn't reach Gemini. Check your internet connection.", error instanceof Error ? error.message : undefined);
    }
  }
}
