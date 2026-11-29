// Route protection: who gets sent where.

import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { decideAccess, safeNextPath } from "@/lib/auth/access";
import { SESSION_COOKIE, getAllowedEmails, isEmailAllowed, parseAllowedEmails } from "@/lib/auth/config";
import { proxy } from "@/proxy";

const ALLOWED = ["demo@example.com", "you@example.com"];

describe("decideAccess (the rules)", () => {
  it("sends signed-out visitors to /login", () => {
    expect(decideAccess("/", null, ALLOWED)).toEqual({ type: "redirect", to: "/login" });
    expect(decideAccess("/habits", null, ALLOWED)).toEqual({ type: "redirect", to: "/login?next=%2Fhabits" });
  });

  it("lets signed-out visitors see the login page and sign-in endpoints", () => {
    expect(decideAccess("/login", null, ALLOWED)).toEqual({ type: "allow" });
    expect(decideAccess("/api/auth/demo", null, ALLOWED)).toEqual({ type: "allow" });
  });

  it("sends emails that aren't on the list to /blocked", () => {
    expect(decideAccess("/", "blocked@example.com", ALLOWED)).toEqual({ type: "redirect", to: "/blocked" });
    expect(decideAccess("/planner", "blocked@example.com", ALLOWED)).toEqual({ type: "redirect", to: "/blocked" });
    expect(decideAccess("/blocked", "blocked@example.com", ALLOWED)).toEqual({ type: "allow" });
  });

  it("lets allowed emails in, and skips the login page for them", () => {
    expect(decideAccess("/", "demo@example.com", ALLOWED)).toEqual({ type: "allow" });
    expect(decideAccess("/recommendations", "you@example.com", ALLOWED)).toEqual({ type: "allow" });
    expect(decideAccess("/login", "demo@example.com", ALLOWED)).toEqual({ type: "redirect", to: "/" });
  });

  it("protects the new pages and the .ics download, but lets calendar apps reach the token-checked feed", () => {
    expect(decideAccess("/places", null, ALLOWED)).toEqual({ type: "redirect", to: "/login?next=%2Fplaces" });
    expect(decideAccess("/settings", null, ALLOWED)).toEqual({ type: "redirect", to: "/login?next=%2Fsettings" });
    expect(decideAccess("/api/calendar/export", null, ALLOWED).type).toBe("redirect");
    expect(decideAccess("/api/calendar/feed/some-secret-token", null, ALLOWED)).toEqual({ type: "allow" });
    expect(decideAccess("/api/calendar/feedback", null, ALLOWED).type).toBe("redirect");
  });
});

describe("allowed email list", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("ignores spaces and capital letters", () => {
    const list = parseAllowedEmails(" Demo@Example.com , you@example.com,, ");
    expect(list).toEqual(["demo@example.com", "you@example.com"]);
    expect(isEmailAllowed("DEMO@example.com", list)).toBe(true);
    expect(isEmailAllowed("other@example.com", list)).toBe(false);
    expect(isEmailAllowed(null, list)).toBe(false);
  });

  it("allows nobody in real (Supabase) mode if the list is empty", () => {
    vi.stubEnv("AUTH_MODE", "supabase");
    vi.stubEnv("ALLOWED_EMAILS", "");
    expect(getAllowedEmails()).toEqual([]);
  });

  it("only redirects to pages on this site", () => {
    expect(safeNextPath("/habits")).toBe("/habits");
    expect(safeNextPath("https://evil.example.com")).toBe("/");
    expect(safeNextPath("//evil.example.com")).toBe("/");
  });
});

describe("proxy (the real gatekeeper Next.js runs)", () => {
  afterEach(() => vi.unstubAllEnvs());

  const request = (path: string, email?: string) => {
    const req = new NextRequest(new URL(path, "http://localhost:3000"));
    if (email) req.cookies.set(SESSION_COOKIE, email);
    return req;
  };
  const location = (res: Response) => res.headers.get("location");

  it("redirects a signed-out visitor from a protected page to /login", async () => {
    const res = await proxy(request("/habits"));
    expect(res.status).toBe(307);
    expect(location(res)).toBe("http://localhost:3000/login?next=%2Fhabits");
  });

  it("redirects a blocked email to /blocked", async () => {
    vi.stubEnv("ALLOWED_EMAILS", "demo@example.com");
    const res = await proxy(request("/planner", "blocked@example.com"));
    expect(location(res)).toBe("http://localhost:3000/blocked");
  });

  it("lets an allowed email through", async () => {
    vi.stubEnv("ALLOWED_EMAILS", "demo@example.com");
    const res = await proxy(request("/planner", "demo@example.com"));
    expect(location(res)).toBeNull();
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });
});
