// The "contract" every AI provider (Claude, OpenAI, Gemini) fulfils.
// The concierge only ever calls `generateJson`, so adding or swapping a provider
// never touches the reservation logic.

export type LlmJsonRequest = {
  system: string;
  prompt: string;
  /** JSON Schema the answer must follow. */
  schema: Record<string, unknown>;
  schemaName: string;
};

export interface LlmClient {
  readonly id: "claude" | "openai" | "gemini";
  readonly label: string;
  /** Returns the parsed JSON object. Throws `LlmError` on any failure. */
  generateJson(request: LlmJsonRequest): Promise<unknown>;
}

export type LlmErrorKind = "auth" | "rate_limit" | "network" | "refusal" | "bad_output" | "other";

/** A friendly, key-free error message we can safely show on screen. */
export class LlmError extends Error {
  constructor(
    readonly kind: LlmErrorKind,
    message: string,
  ) {
    super(message);
    this.name = "LlmError";
  }
}

export const errorForStatus = (provider: string, status: number) => {
  if (status === 401 || status === 403) return new LlmError("auth", `${provider} rejected the API key (check it in Settings).`);
  if (status === 429 || status === 503) return new LlmError("rate_limit", `${provider} is rate-limiting requests right now. Try again in a minute.`);
  // The status code is only for the server log; the screen shows a friendly message instead.
  return new LlmError("other", `${provider} returned an error (HTTP ${status}).`);
};

/** Parse JSON from a model's text, tolerating ```json fences. */
export function parseJsonText(provider: string, text: string): unknown {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```$/, "")
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    throw new LlmError("bad_output", `${provider} replied, but not in the expected format.`);
  }
}
