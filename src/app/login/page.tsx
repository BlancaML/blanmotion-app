import { getAuthMode, getDemoEmails } from "@/lib/auth/config";
import { safeNextPath } from "@/lib/auth/access";

export const metadata = { title: "Sign in · Daily & Life Hub" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next, error } = await searchParams;
  const nextPath = safeNextPath(next);
  const demo = getDemoEmails();
  const isDemo = getAuthMode() === "demo";

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-emerald-50 via-stone-50 to-amber-50 px-4">
      <div className="w-full max-w-md rounded-3xl border border-stone-200 bg-white/90 p-8 shadow-xl shadow-stone-200/60">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-600 text-2xl text-white shadow-md">
            🌿
          </div>
          <h1 className="text-2xl font-semibold text-stone-900">Daily &amp; Life Hub</h1>
          <p className="mt-1 text-sm text-stone-500">Habits, plans and weekly ideas in one calm place.</p>
        </div>

        {error === "restricted" && (
          <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            <p className="font-semibold">🔒 Access restricted</p>
            <p className="mt-0.5 text-xs">That Google account isn&apos;t on this app&apos;s list of allowed emails, so you&apos;ve been signed out. Try another account.</p>
          </div>
        )}
        {error === "google" && (
          <div role="alert" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
            Google sign-in didn&apos;t finish. Please try again.
          </div>
        )}

        {isDemo ? (
          <div className="space-y-3">
            <form action="/api/auth/demo" method="post">
              <input type="hidden" name="account" value="allowed" />
              <input type="hidden" name="next" value={nextPath} />
              <button className="w-full rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow transition hover:bg-emerald-700">
                Sign in with Demo Account (Allowed)
              </button>
            </form>
            <form action="/api/auth/demo" method="post">
              <input type="hidden" name="account" value="blocked" />
              <button className="w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm font-semibold text-stone-700 transition hover:bg-stone-50">
                Test Blocked Email
              </button>
            </form>
            <button
              disabled
              className="flex w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl border border-dashed border-stone-300 px-4 py-3 text-sm text-stone-400"
              title="Set AUTH_MODE=supabase to turn this on"
            >
              <span className="font-bold">G</span> Google sign-in: turn on with AUTH_MODE=supabase
            </button>

            <div className="mt-5 rounded-xl bg-stone-50 p-4 text-xs leading-relaxed text-stone-500">
              <p className="mb-1 font-semibold text-stone-600">🧪 Local demo mode</p>
              <p>
                <code className="text-emerald-700">{demo.allowed}</code> is on the allowed list.{" "}
                <code className="text-red-600">{demo.blocked}</code> is not, so it will see the
                “Access restricted” screen.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {/* A plain link: the server starts Google's sign-in and sends you there. */}
            <a
              href={`/auth/login?next=${encodeURIComponent(nextPath)}`}
              className="flex w-full items-center justify-center gap-3 rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm font-semibold text-stone-800 shadow-sm transition hover:bg-stone-50"
            >
              <svg aria-hidden width="18" height="18" viewBox="0 0 48 48">
                <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.8 6.1C12.3 13.6 17.6 9.5 24 9.5z" />
                <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z" />
                <path fill="#FBBC05" d="M10.4 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.8-6.1C.9 16.6 0 20.2 0 24s.9 7.4 2.6 10.7l7.8-6.1z" />
                <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.8-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.4 2.3-6.4 0-11.7-4.1-13.6-9.9l-7.8 6.1C6.6 42.6 14.6 48 24 48z" />
              </svg>
              Continue with Google
            </a>
            <p className="text-center text-xs text-stone-400">
              Private app: only approved emails can get in. You&apos;ll also be asked to let the planner read your Google calendars (read-only).
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
