// Google Gemini adapter: the official Generative Language REST API (generateContent),
// with structured JSON output (responseMimeType + responseJsonSchema), using plain fetch.
//
// Why not gemini-2.5-flash? Google has retired it for new API keys: calling it now returns
// HTTP 404 "no longer available to new users". (Checked against the live model list, Nov 2026.)

import { LlmError, errorForStatus, parseJsonText, type LlmClient, type LlmJsonRequest } from "./types";

// Change with GEMINI_MODEL in .env.local. Check Google's model list for current names.
export const GEMINI_DEFAULT_MODEL = "gemini-3.5-flash";
/** Tried in order if the chosen model is retired (404) or overloaded (503). */
export const GEMINI_FALLBACK_MODELS = ["gemini-3.8-flash", "gemini-flash-latest"];

export const geminiUrl = (model: string) =>
  `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

export class GeminiClient implements LlmClient {
  readonly id = "gemini" as const;
  readonly label = "Gemini";

  constructor(private readonly opts: { apiKey: string; model?: string; fetch?: typeof fetch }) {}

  async generateJson(req: LlmJsonRequest): Promise<unknown> {
    const first = this.opts.model || GEMINI_DEFAULT_MODEL;
    const models = [...new Set([first, GEMINI_DEFAULT_MODEL, ...GEMINI_FALLBACK_MODELS])];
    let res: Response | null = null;
    for (const model of models) {
      res = await this.call(model, req);
      if (res.status !== 404 && res.status !== 503) break; // only retry "model gone" or "model busy"
      console.warn(`[gemini] ${model} answered HTTP ${res.status}, trying the next model.`);
    }
    if (!res!.ok) throw errorForStatus("Gemini", res!.status);
    const out = res!;
    const data = (await out.json()) as {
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
  static body(req: LlmJsonRequest) {
    return {
      systemInstruction: { parts: [{ text: req.system }] },
      contents: [{ role: "user", parts: [{ text: req.prompt }] }],
      generationConfig: { responseMimeType: "application/json", responseJsonSchema: req.schema },
    };
  }

  private async call(model: string, req: LlmJsonRequest): Promise<Response> {
    const doFetch = this.opts.fetch ?? fetch;
    try {
      return await doFetch(geminiUrl(model), {
        method: "POST",
        // The key goes in Google's official header rather than "?key=" in the URL, because URLs end up in logs.
        headers: { "Content-Type": "application/json", "x-goog-api-key": this.opts.apiKey },
        body: JSON.stringify(GeminiClient.body(req)),
        signal: AbortSignal.timeout(45_000),
      });
    } catch {
      throw new LlmError("network", "Couldn't reach Gemini. Check your internet connection.");
    }
  }
}
