"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BarChart3, LogOut } from "lucide-react";
import { authClient } from "@/lib/auth/client";

interface UserMenuProps {
  user: {
    id?: string;
    name?: string | null;
    email?: string | null;
    image?: string | null;
  };
}

export function UserMenu({ user }: UserMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  const displayName = user.name?.trim() || user.email?.split("@")[0] || "User";
  const initial = (displayName[0] || "U").toUpperCase();

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  async function handleSignOut() {
    setIsSigningOut(true);
    try {
      await authClient.signOut();
      setIsOpen(false);
      router.push("/");
      router.refresh();
    } catch {
      setIsSigningOut(false);
    }
  }

  return (
    <div ref={menuRef} className="relative inline-block text-left">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="true"
        aria-label="Open user menu"
        className="wv-pressable flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[13px] font-bold text-[var(--accent)] shadow-xs hover:border-[var(--accent)]"
      >
        {user.image ? (
          <img
            src={user.image}
            alt={displayName}
            className="h-full w-full rounded-full object-cover"
          />
        ) : (
          <span>{initial}</span>
        )}
      </button>

      {isOpen && (
        <div
          role="menu"
          aria-orientation="vertical"
          className="absolute right-0 top-full z-50 mt-2 w-56 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2 shadow-xl animate-in fade-in zoom-in-95 duration-100"
        >
          {/* User Details */}
          <div className="px-3 py-2">
            <p className="truncate text-[13px] font-semibold text-[var(--ink)]">
              {displayName}
            </p>
            {user.email && (
              <p className="truncate text-[11px] text-[var(--muted)]">
                {user.email}
              </p>
            )}
          </div>

          <div className="my-1 border-t border-[var(--border)]" />

          {/* Links */}
          <Link
            href="/impact"
            onClick={() => setIsOpen(false)}
            className="wv-pressable flex w-full items-center gap-2 rounded-xl px-3 py-2 text-[13px] font-medium text-[var(--ink)] hover:bg-[var(--canvas)]"
            role="menuitem"
          >
            <BarChart3 className="h-4 w-4 text-[var(--muted)]" strokeWidth={1.6} aria-hidden="true" />
            Your Impact
          </Link>

          {/* Sign Out */}
          <button
            type="button"
            disabled={isSigningOut}
            onClick={() => void handleSignOut()}
            className="wv-pressable flex w-full items-center gap-2 rounded-xl px-3 py-2 text-[13px] font-medium text-[var(--danger)] hover:bg-[var(--danger-surface)] disabled:opacity-50"
            role="menuitem"
          >
            <LogOut className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
            {isSigningOut ? "Signing out..." : "Sign out"}
          </button>
        </div>
      )}
    </div>
  );
}
