"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/", label: "Map", icon: "🗺️" },
  { href: "/report", label: "Report", icon: "＋" },
  { href: "/regs", label: "Rules", icon: "📖" },
];

function active(path: string, href: string) {
  return href === "/" ? path === "/" || path.startsWith("/reports") : path.startsWith(href);
}

// Thumb-reach tabs on phones; plain links in the header on wider screens.
export function BottomTabs() {
  const path = usePathname();
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-[var(--background)] sm:hidden dark:border-zinc-800">
      <div className="grid h-16 grid-cols-3">
        {TABS.map((t) =>
          t.href === "/report" ? (
            <Link key={t.href} href={t.href} className="flex items-center justify-center">
              <span className="flex h-12 items-center gap-1 rounded-full bg-orange-600 px-5 font-bold text-white shadow">
                <span className="text-xl leading-none">{t.icon}</span> {t.label}
              </span>
            </Link>
          ) : (
            <Link
              key={t.href}
              href={t.href}
              className={`flex flex-col items-center justify-center text-xs ${active(path, t.href) ? "font-semibold" : "text-zinc-500"}`}
            >
              <span className="text-lg leading-none">{t.icon}</span>
              {t.label}
            </Link>
          ),
        )}
      </div>
    </nav>
  );
}

export function HeaderLinks() {
  const path = usePathname();
  return (
    <span className="hidden items-center gap-4 sm:flex">
      <Link href="/" className={active(path, "/") ? "font-semibold" : ""}>
        Map
      </Link>
      <Link href="/report" className="rounded-full bg-orange-600 px-3 py-1 font-semibold text-white">
        Report roadkill
      </Link>
      <Link href="/regs" className={active(path, "/regs") ? "font-semibold" : ""}>
        State rules
      </Link>
    </span>
  );
}
