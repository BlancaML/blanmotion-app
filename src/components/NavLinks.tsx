"use client";

// The navigation links (used in the left sidebar). It's a "client component" because it
// needs to know which page you're on (to highlight it), which only the browser knows.

import Link from "next/link";
import { usePathname } from "next/navigation";

export const MAIN_LINKS = [
  { href: "/", label: "Today", icon: "☀️" },
  { href: "/habits", label: "Habits", icon: "✅" },
  { href: "/planner", label: "Planner", icon: "🗓️" },
  { href: "/places", label: "Places", icon: "📍" },
  { href: "/trips", label: "Trips", icon: "✈️" },
  { href: "/recommendations", label: "Ideas", icon: "💡" },
];

export const SETTINGS_LINK = { href: "/settings", label: "Settings", icon: "⚙️" };

export const isActive = (pathname: string, href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

export function NavItem({ link, onNavigate }: { link: (typeof MAIN_LINKS)[number]; onNavigate?: () => void }) {
  const pathname = usePathname();
  const active = isActive(pathname, link.href);
  return (
    <Link
      href={link.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${
        active ? "bg-stone-900 text-white shadow-sm" : "text-stone-600 hover:bg-stone-200/60 hover:text-stone-900"
      }`}
    >
      <span aria-hidden className="w-5 text-center text-base">{link.icon}</span>
      <span className="whitespace-nowrap">{link.label}</span>
    </Link>
  );
}

export function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav aria-label="Main" className="space-y-1">
      {MAIN_LINKS.map((link) => (
        <NavItem key={link.href} link={link} onNavigate={onNavigate} />
      ))}
    </nav>
  );
}
