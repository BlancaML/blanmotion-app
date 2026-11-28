// Auth settings, read from environment variables (see .env.example).

export const SESSION_COOKIE = "dlh_demo_session";

export type AuthMode = "demo" | "supabase";

export function getAuthMode(): AuthMode {
  return process.env.AUTH_MODE === "supabase" ? "supabase" : "demo";
}

/** Turn "a@x.com, B@Y.com" into ["a@x.com", "b@y.com"]. */
export function parseAllowedEmails(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function getAllowedEmails(): string[] {
  const fromEnv = parseAllowedEmails(process.env.ALLOWED_EMAILS);
  if (fromEnv.length > 0) return fromEnv;
  // Demo mode falls back to the demo account so the app works out of the box.
  // Real (Supabase) mode with no list allows nobody — safer to fail closed.
  return getAuthMode() === "demo" ? [getDemoEmails().allowed] : [];
}

export function isEmailAllowed(email: string | null | undefined, allowed: string[]): boolean {
  if (!email) return false;
  return allowed.includes(email.trim().toLowerCase());
}

export function getDemoEmails() {
  return {
    allowed: (process.env.DEMO_ALLOWED_EMAIL ?? "demo@example.com").toLowerCase(),
    blocked: (process.env.DEMO_BLOCKED_EMAIL ?? "blocked@example.com").toLowerCase(),
  };
}
