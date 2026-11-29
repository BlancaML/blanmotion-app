// Claude (Anthropic) adapter, using the official @anthropic-ai/sdk package.

import Anthropic from "@anthropic-ai/sdk";
import { LlmError, parseJsonText, type LlmClient, type LlmJsonRequest } from "./types";

export const CLAUDE_DEFAULT_MODEL = "claude-opus-5-5";

/** The tiny part of the SDK we use. Tests pass a fake with the same shape. */
type MessagesApi = Pick<Anthropic["beta"]["messages"], "create">;

export class ClaudeClient implements LlmClient {
  readonly id = "claude" as const;
  readonly label = "Claude";
  private readonly messages: MessagesApi;
  private readonly model: string;

  constructor(opts: { apiKey: string; model?: string; messages?: MessagesApi }) {
    this.model = opts.model || CLAUDE_DEFAULT_MODEL;
    this.messages = opts.messages ?? new Anthropic({ apiKey: opts.apiKey, timeout: 60_000, maxRetries: 1 }).beta.messages;
  }

  async generateJson(req: LlmJsonRequest): Promise<unknown> {
    let response: Anthropic.Beta.Messages.BetaMessage;
    try {
      response = (await this.messages.create({
        model: this.model,
        max_tokens: 16000,
        system: req.system,
        messages: [{ role: "user", content: req.prompt }],
        // A small, well-defined task: low effort keeps it quick and cheap.
        // `format` makes Claude answer with JSON that follows our schema.
        output_config: { effort: "low", format: { type: "json_schema", schema: req.schema } },
        // If a safety check declines the request, let the API retry on a fallback model.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        stream: false,
      })) as Anthropic.Beta.Messages.BetaMessage;
    } catch (error) {
      throw toLlmError(error);
    }

    if (response.stop_reason === "refusal") {
      throw new LlmError("refusal", "Claude declined this request. Try rephrasing it.");
    }
    if (response.stop_reason === "max_tokens") {
      throw new LlmError("bad_output", "Claude's reply was cut off. Try a shorter request.");
    }
    const text = response.content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join("");
    return parseJsonText("Claude", text);
  }
}

function toLlmError(error: unknown): LlmError {
  if (error instanceof LlmError) return error;
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return new LlmError("auth", "Claude rejected the API key (check it in Settings).");
  }
  if (error instanceof Anthropic.RateLimitError) {
    return new LlmError("rate_limit", "Claude is rate-limiting requests right now. Try again in a minute.");
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return new LlmError("network", "Couldn't reach Claude. Check your internet connection.");
  }
  if (error instanceof Anthropic.APIError) {
    return new LlmError("other", `Claude returned an error (HTTP ${error.status ?? "?"}).`);
  }
  return new LlmError("other", "Something went wrong talking to Claude.");
}
