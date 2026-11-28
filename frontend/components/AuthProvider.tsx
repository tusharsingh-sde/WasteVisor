"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { authClient } from "@/lib/auth/client";
import { claimGuestSession } from "@/lib/api";
import { getSessionId } from "@/lib/session";

function SessionClaimWatcher() {
  const { data: session } = authClient.useSession();
  const claimedRef = useRef(false);

  useEffect(() => {
    const user = session?.user;
    if (!user || claimedRef.current) return;

    if (typeof window === "undefined") return;

    const sessionId = getSessionId();
    if (!sessionId) return;

    const claimKey = `wastevisor_claimed_${user.id}_${sessionId}`;
    try {
      if (window.sessionStorage.getItem(claimKey)) {
        return;
      }
    } catch {
      // Ignore storage restrictions
    }

    claimedRef.current = true;
    void claimGuestSession(sessionId).then((res) => {
      if (res) {
        try {
          window.sessionStorage.setItem(claimKey, "true");
        } catch {
          // Ignore storage restrictions
        }
      }
    });
  }, [session?.user]);

  return null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  return (
    <>
      <SessionClaimWatcher />
      {children}
    </>
  );
}
