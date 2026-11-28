"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Scan } from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Scan", icon: Scan },
  { href: "/impact", label: "Impact", icon: BarChart3 },
] as const;

export function BottomDock() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Primary navigation"
      className="wv-dock-offset pointer-events-none fixed inset-x-0 z-30 flex justify-center px-4"
    >
      <div className="wv-glass pointer-events-auto flex h-14 w-full max-w-[260px] items-center gap-1 rounded-full border p-1.5">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const isActive = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={isActive ? "page" : undefined}
              className={`wv-pressable flex h-11 flex-1 items-center justify-center gap-2 rounded-full text-xs font-medium transition-colors ${
                isActive
                  ? "bg-[var(--ink)] text-[var(--canvas)]"
                  : "text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              <Icon className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
              <span className="font-mono-tabular text-[11px] uppercase tracking-[0.06em]">
                {label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
