"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { clearServerSessionHint } from "@/lib/hooks/server-session-hint";

const SIGN_OUT_ERROR_MESSAGE = "تعذّر تسجيل الخروج. تحقّق من شبكتك ثم أعد المحاولة.";

/**
 * Shared sign-out workflow for the header AccountMenu and /profile page:
 * lazily imports Better Auth and account cache-clearing helpers only when
 * sign-out is triggered, flips the session hint to `null` BEFORE clearing
 * caches (preventing mounted observers from firing unauthenticated 401
 * requests during teardown), and refreshes server components to guest.
 */
export function useSignOut() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const signOut = async (): Promise<boolean> => {
    setSigningOut(true);
    setError(null);

    try {
      const { authClient } = await import("@/lib/auth-client");
      const result = await authClient.signOut({}, { disableSignal: true });
      if (result?.error) {
        setError(SIGN_OUT_ERROR_MESSAGE);
        setSigningOut(false);
        return false;
      }
    } catch {
      setError(SIGN_OUT_ERROR_MESSAGE);
      setSigningOut(false);
      return false;
    }

    clearServerSessionHint();
    const { clearAllAccountSessionCaches } = await import(
      "@/lib/hooks/clear-account-caches"
    );
    clearAllAccountSessionCaches(queryClient);
    router.replace("/");
    router.refresh();
    return true;
  };

  return {
    signingOut,
    error,
    clearError: () => setError(null),
    signOut,
  };
}
