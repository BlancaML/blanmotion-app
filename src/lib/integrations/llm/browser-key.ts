// Optional: an API key kept only in this browser's storage (never on the server or in the database).
// It's sent along with each concierge request and used for that request only.
// Keys in .env.local are the safer choice; this is a convenience for trying a provider quickly.

export const browserKeyName = (provider: string) => `dlh.llmKey.${provider}`;

export function readBrowserKey(provider: string): string | null {
  try {
    return window.localStorage.getItem(browserKeyName(provider));
  } catch {
    return null;
  }
}
