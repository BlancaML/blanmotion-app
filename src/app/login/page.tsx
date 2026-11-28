import { getAuthMode, getDemoEmails } from "@/lib/auth/config";
import { safeNextPath } from "@/lib/auth/access";

export const metadata = { title: "Sign in · Daily & Life Hub" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;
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
              title="Coming in Phase 2"
            >
              <span className="font-bold">G</span> Sign in with Google — coming in Phase 2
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
          <p className="text-center text-sm text-stone-500">
            Google sign-in is configured in Phase 2. See README.md.
          </p>
        )}
      </div>
    </main>
  );
}
