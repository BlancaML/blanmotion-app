"use client";

// The navigation menu. It's a "client component" because it needs to know
// which page you're on (to highlight it), which only the browser knows.

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Today", icon: "☀️" },
  { href: "/habits", label: "Habits", icon: "✅" },
  { href: "/planner", label: "Planner", icon: "🗓️" },
  { href: "/recommendations", label: "Weekly ideas", icon: "💡" },
];

export function NavLinks() {
  const pathname = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto">
      {LINKS.map((link) => {
        const active = link.href === "/" ? pathname === "/" : pathname.startsWith(link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
              active ? "bg-stone-900 text-white" : "text-stone-600 hover:bg-stone-200/70"
            }`}
          >
            <span aria-hidden>{link.icon}</span>
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
