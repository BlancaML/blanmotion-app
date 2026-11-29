// OpenAI adapter (Chat Completions API with a JSON Schema response format), using plain fetch.

import { LlmError, errorForStatus, parseJsonText, type LlmClient, type LlmJsonRequest } from "./types";

// Change with OPENAI_MODEL in .env.local. Check OpenAI's model list for current names.
export const OPENAI_DEFAULT_MODEL = "gpt-5-mini";
/** Tried if the chosen model doesn't exist for this key (404). */
export const OPENAI_FALLBACK_MODELS = ["gpt-4o-mini"];

export class OpenAiClient implements LlmClient {
  readonly id = "openai" as const;
  readonly label = "OpenAI";

  constructor(private readonly opts: { apiKey: string; model?: string; fetch?: typeof fetch }) {}

  async generateJson(req: LlmJsonRequest): Promise<unknown> {
    const first = this.opts.model || OPENAI_DEFAULT_MODEL;
    let res: Response | null = null;
    for (const model of [...new Set([first, OPENAI_DEFAULT_MODEL, ...OPENAI_FALLBACK_MODELS])]) {
      res = await this.call(model, req);
      if (res.status !== 404) break;
      console.warn(`[openai] ${model} answered HTTP 404, trying the next model.`);
    }
    if (!res!.ok) throw errorForStatus("OpenAI", res!.status);
    const out = res!;
    const data = (await out.json()) as {
      choices?: { message?: { content?: string | null; refusal?: string | null } }[];
    };
    const message = data.choices?.[0]?.message;
    if (message?.refusal) throw new LlmError("refusal", "OpenAI declined this request. Try rephrasing it.");
    if (!message?.content) throw new LlmError("bad_output", "OpenAI sent an empty reply.");
    return parseJsonText("OpenAI", message.content);
  }

  private async call(model: string, req: LlmJsonRequest): Promise<Response> {
    const doFetch = this.opts.fetch ?? fetch;
    try {
      return await doFetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.opts.apiKey}` },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: req.system },
            { role: "user", content: req.prompt },
          ],
          response_format: {
            type: "json_schema",
            json_schema: { name: req.schemaName, schema: req.schema, strict: true },
          },
        }),
        signal: AbortSignal.timeout(45_000),
      });
    } catch {
      throw new LlmError("network", "Couldn't reach OpenAI. Check your internet connection.");
    }
  }
}
