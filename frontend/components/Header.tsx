"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Moon, ScanLine, Sun, WifiOff } from "lucide-react";
import { authClient } from "@/lib/auth/client";
import { UserMenu } from "@/components/UserMenu";

const THEME_KEY = "wastevisor_theme";

export function Header() {
  const [isDark, setIsDark] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const pathname = usePathname();
  const { data: session } = authClient.useSession();

  const isAuthPage = pathname.startsWith("/auth");

  useEffect(() => {
    setMounted(true);
    setIsDark(document.documentElement.classList.contains("dark"));
    setIsOffline(!navigator.onLine);

    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  function toggleTheme() {
    const nextDark = !isDark;
    setIsDark(nextDark);
    document.documentElement.classList.toggle("dark", nextDark);
    try {
      window.localStorage.setItem(THEME_KEY, nextDark ? "dark" : "light");
    } catch {
      // Ignore blocked storage
    }
  }

  return (
    <header className="wv-glass sticky top-0 z-30 border-b px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/"
          className="flex min-h-[44px] items-center gap-2.5 text-[var(--ink)]"
          aria-label="WasteVisor Home"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--accent)]">
            <ScanLine className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
          </span>
          <span className="flex flex-col">
            <span className="text-[15px] font-bold tracking-[-0.02em] leading-none">
              WasteVisor
            </span>
            <span className="font-mono-tabular mt-0.5 text-[10px] uppercase tracking-[0.08em] text-[var(--muted)]">
              Know Before You Throw
            </span>
          </span>
        </Link>

        <div className="flex items-center gap-2">
          {mounted && session?.user ? (
            <UserMenu user={session.user} />
          ) : (
            !isAuthPage && (
              <Link
                href="/auth/sign-in"
                className="wv-pressable font-mono-tabular inline-flex h-9 items-center rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 text-[12px] font-medium text-[var(--ink)] hover:border-[var(--accent)]"
              >
                Sign in to sync
              </Link>
            )
          )}

          {isOffline && (
            <span
              role="status"
              className="font-mono-tabular inline-flex items-center gap-1 rounded-full border border-[var(--warning-border)] bg-[var(--warning-surface)] px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.06em] text-[var(--warning)]"
            >
              <WifiOff className="h-3 w-3" strokeWidth={1.6} aria-hidden="true" />
              Offline
            </span>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            className="wv-pressable flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)]"
          >
            {mounted ? (
              isDark ? (
                <Sun className="h-[18px] w-[18px]" strokeWidth={1.6} aria-hidden="true" />
              ) : (
                <Moon className="h-[18px] w-[18px]" strokeWidth={1.6} aria-hidden="true" />
              )
            ) : (
              <span className="h-[18px] w-[18px]" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
