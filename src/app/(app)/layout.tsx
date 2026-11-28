// The frame around every protected page: top bar, navigation, points, sign out.
// The "(app)" folder name in brackets groups pages without adding to the URL.

import Link from "next/link";
import { NavLinks } from "@/components/NavLinks";
import { getAppContext } from "@/lib/app-context";
import { getLevel } from "@/lib/points";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const { user, store } = await getAppContext();
  const total = await store.sumPoints(user.id);
  const { current } = getLevel(total);

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 border-b border-stone-200 bg-[#f7f5f2]/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2 font-semibold text-stone-900">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-600 text-white">🌿</span>
            <span className="hidden sm:inline">Daily &amp; Life Hub</span>
          </Link>
          <div className="order-last w-full sm:order-none sm:w-auto sm:flex-1">
            <NavLinks />
          </div>
          <div className="ml-auto flex items-center gap-2">
            <span
              className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 tabular-nums"
              title={`Level: ${current.name}`}
            >
              {current.icon} {total} pts
            </span>
            <span className="hidden text-xs text-stone-500 md:inline">{user.email}</span>
            <form action="/api/auth/signout" method="post">
              <button className="rounded-full px-3 py-1 text-xs font-medium text-stone-500 hover:bg-stone-200/70 hover:text-stone-800">
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
