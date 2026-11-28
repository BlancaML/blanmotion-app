import { getCurrentUser } from "@/lib/auth/session";

export const metadata = { title: "Access restricted · Daily & Life Hub" };

export default async function BlockedPage() {
  const user = await getCurrentUser();

  return (
    <main className="flex min-h-screen items-center justify-center bg-stone-100 px-4">
      <div className="w-full max-w-md rounded-3xl border border-stone-200 bg-white p-8 text-center shadow-xl shadow-stone-200/60">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-2xl">
          🔒
        </div>
        <h1 className="text-xl font-semibold text-stone-900">Access restricted</h1>
        <p className="mt-2 text-sm text-stone-500">
          {user ? (
            <>
              <span className="font-medium text-stone-700">{user.email}</span> isn&apos;t on this
              app&apos;s list of allowed accounts.
            </>
          ) : (
            "This account isn't on the list of allowed accounts."
          )}
        </p>
        <p className="mt-1 text-xs text-stone-400">
          This is a private app. Ask the owner to add your email to <code>ALLOWED_EMAILS</code>.
        </p>
        <form action="/api/auth/signout" method="post" className="mt-6">
          <button className="w-full rounded-xl bg-stone-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-stone-700">
            Sign out and use a different account
          </button>
        </form>
      </div>
    </main>
  );
}
