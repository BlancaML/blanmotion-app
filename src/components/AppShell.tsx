"use client";

// The frame around every signed-in page:
//  • a left sidebar (240px) with the brand, the pages, and Settings + your account at the bottom;
//    on phones it becomes a drawer opened with the ☰ button;
//  • a slim top bar with the page title on the left and alerts + points on the right.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { MAIN_LINKS, NavItem, NavLinks, SETTINGS_LINK, isActive } from "./NavLinks";

function pageTitle(pathname: string) {
  const link = [...MAIN_LINKS, SETTINGS_LINK].find((l) => l.href !== "/" && isActive(pathname, l.href));
  if (pathname === "/") return { section: "Today", detail: null };
  if (!link) return { section: "Daily & Life Hub", detail: null };
  const detail = pathname.endsWith("/edit") ? "Edit" : pathname.endsWith("/digest") ? "Email digest" : null;
  return { section: link.label, href: link.href, detail };
}

/** Your Google profile picture, or your initial if there isn't one (or it fails to load). */
function Avatar({ email, url }: { email: string; url: string | null }) {
  const [broken, setBroken] = useState(false);
  if (url && !broken) {
    return (
      // A plain <img>: Google's picture links change, so there's nothing for Next's image optimiser to cache.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setBroken(true)}
        className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-stone-200"
      />
    );
  }
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-semibold text-emerald-800 uppercase">
      {email.charAt(0)}
    </span>
  );
}

export function AppShell({
  email,
  avatarUrl = null,
  utilities,
  children,
}: {
  email: string;
  avatarUrl?: string | null;
  utilities: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const title = pageTitle(pathname);

  // Close the phone drawer with the Escape key.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const close = () => setOpen(false);

  return (
    <div className="min-h-screen lg:pl-60">
      {/* Dimmed background behind the phone drawer */}
      {open && <div className="fixed inset-0 z-30 bg-stone-900/30 backdrop-blur-[1px] lg:hidden" onClick={close} aria-hidden />}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-60 flex-col border-r border-stone-200 bg-[#fbfaf8] px-3 py-4 transition-transform duration-200 lg:translate-x-0 ${
          open ? "translate-x-0 shadow-xl" : "-translate-x-full"
        }`}
        aria-label="Sidebar"
      >
        <div className="mb-6 flex items-center justify-between px-2">
          <Link href="/" onClick={close} className="flex items-center gap-2.5 font-semibold text-stone-900">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">🌿</span>
            <span className="leading-tight">Daily &amp; Life Hub</span>
          </Link>
          <button type="button" onClick={close} className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-200/60 lg:hidden" aria-label="Close menu">
            ✕
          </button>
        </div>

        <NavLinks onNavigate={close} />

        <div className="mt-auto space-y-3 border-t border-stone-200 pt-3">
          <NavItem link={SETTINGS_LINK} onNavigate={close} />
          <div className="flex items-center gap-2.5 rounded-xl px-3 py-2">
            <Avatar email={email} url={avatarUrl} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-stone-700" title={email}>{email}</p>
              <form action="/api/auth/signout" method="post">
                <button className="text-xs text-stone-500 hover:text-stone-900 hover:underline">Sign out</button>
              </form>
            </div>
          </div>
        </div>
      </aside>

      <header className="sticky top-0 z-20 border-b border-stone-200/80 bg-[#f7f5f2]/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="-ml-1 rounded-lg p-2 text-stone-600 hover:bg-stone-200/60 lg:hidden"
            aria-label="Open menu"
            aria-expanded={open}
          >
            <span aria-hidden className="block text-lg leading-none">☰</span>
          </button>
          <nav aria-label="Breadcrumb" className="min-w-0 flex-1 truncate text-sm">
            {title.detail && title.href ? (
              <>
                <Link href={title.href} className="text-stone-500 hover:text-stone-900">{title.section}</Link>
                <span className="mx-1.5 text-stone-300">/</span>
                <span className="font-medium text-stone-900">{title.detail}</span>
              </>
            ) : (
              <span className="font-medium text-stone-900">{title.section}</span>
            )}
          </nav>
          <div className="flex shrink-0 items-center gap-3">{utilities}</div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">{children}</main>
    </div>
  );
}
