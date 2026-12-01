// Picks the AI provider and finds its API key.
//
// Where keys come from (first match wins):
//   1. A key saved in *this browser* on the Settings page (sent with each request, never stored on the server)
//   2. The provider's variable in .env.local, e.g. ANTHROPIC_API_KEY
// "Demo AI" needs no key at all and never sends anything over the internet.

import type { LlmProviderId } from "../../data/types";
import { CLAUDE_DEFAULT_MODEL, ClaudeClient } from "./claude";
import { GEMINI_DEFAULT_MODEL, GeminiClient } from "./gemini";
import { OPENAI_DEFAULT_MODEL, OpenAiClient } from "./openai";
import type { LlmClient } from "./types";

/**
 * The AI the app uses everywhere (restaurant concierge, recipes, packing ideas).
 * Claude and OpenAI adapters still exist, but the app only offers Gemini to keep things simple.
 * Without a key, every feature falls back to its built-in rules.
 */
export const APP_AI: LlmProviderId = "gemini";

export type ProviderInfo = {
  id: LlmProviderId;
  label: string;
  shortLabel: string; // for the concierge's model switcher
  description: string;
  keyEnvVar: string | null;
  modelEnvVar: string | null;
  defaultModel: string | null;
  keyHelpUrl: string | null;
};

export const LLM_PROVIDERS: ProviderInfo[] = [
  {
    id: "demo",
    label: "Demo AI (no key needed)",
    shortLabel: "Demo AI",
    description: "Built-in rules that use your saved restaurants and planner. Runs entirely on your computer.",
    keyEnvVar: null,
    modelEnvVar: null,
    defaultModel: null,
    keyHelpUrl: null,
  },
  {
    id: "claude",
    label: "Claude (Anthropic)",
    shortLabel: "Claude",
    description: "Understands free-form requests. Needs an Anthropic API key.",
    keyEnvVar: "ANTHROPIC_API_KEY",
    modelEnvVar: "ANTHROPIC_MODEL",
    defaultModel: CLAUDE_DEFAULT_MODEL,
    keyHelpUrl: "https://platform.claude.com/settings/keys",
  },
  {
    id: "openai",
    label: "OpenAI",
    shortLabel: "OpenAI",
    description: "Needs an OpenAI API key.",
    keyEnvVar: "OPENAI_API_KEY",
    modelEnvVar: "OPENAI_MODEL",
    defaultModel: OPENAI_DEFAULT_MODEL,
    keyHelpUrl: "https://platform.openai.com/api-keys",
  },
  {
    id: "gemini",
    label: "Gemini (Google)",
    shortLabel: "Gemini",
    description: "Needs a Google AI Studio API key.",
    keyEnvVar: "GEMINI_API_KEY",
    modelEnvVar: "GEMINI_MODEL",
    defaultModel: GEMINI_DEFAULT_MODEL,
    keyHelpUrl: "https://aistudio.google.com/apikey",
  },
];

export function isLlmProviderId(value: unknown): value is LlmProviderId {
  return LLM_PROVIDERS.some((p) => p.id === value);
}

export function getProviderInfo(id: LlmProviderId) {
  return LLM_PROVIDERS.find((p) => p.id === id)!;
}

/** Is there a key for this provider in .env.local? (We only ever say yes/no, never show the key.) */
export function hasServerKey(id: LlmProviderId, env: Record<string, string | undefined> = process.env) {
  const info = getProviderInfo(id);
  return Boolean(info.keyEnvVar && env[info.keyEnvVar]?.trim());
}

/**
 * Returns a ready-to-use client, or null for "demo" / when no key is available.
 */
export function createLlmClient(
  id: LlmProviderId,
  opts: { browserKey?: string | null; env?: Record<string, string | undefined> } = {},
): LlmClient | null {
  const env = opts.env ?? process.env;
  const info = getProviderInfo(id);
  if (!info.keyEnvVar) return null;
  const apiKey = opts.browserKey?.trim() || env[info.keyEnvVar]?.trim();
  if (!apiKey) return null;
  const model = (info.modelEnvVar && env[info.modelEnvVar]?.trim()) || undefined;

  switch (id) {
    case "claude":
      return new ClaudeClient({ apiKey, model });
    case "openai":
      return new OpenAiClient({ apiKey, model });
    case "gemini":
      return new GeminiClient({ apiKey, model });
    default:
      return null;
  }
}

/**
 * Which AI answers this concierge request: the one picked in the concierge's switcher
 * (if it's a real provider id), otherwise the one saved in Settings.
 * `llm` is null for Demo AI, or when the chosen provider has no key yet.
 */
export function resolveConciergeEngine(
  requested: unknown,
  saved: LlmProviderId,
  opts: { browserKey?: string | null; env?: Record<string, string | undefined> } = {},
): { provider: LlmProviderId; llm: LlmClient | null } {
  const provider = isLlmProviderId(requested) ? requested : saved;
  return { provider, llm: createLlmClient(provider, opts) };
}
