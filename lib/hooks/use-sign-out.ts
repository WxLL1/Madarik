"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { authClient } from "@/lib/auth-client";
import { clearAllAccountSessionCaches } from "@/lib/hooks/clear-account-caches";
import { clearServerSessionHint } from "@/lib/hooks/server-session-hint";

const SIGN_OUT_ERROR_MESSAGE = "تعذّر تسجيل الخروج. تحقّق من شبكتك ثم أعد المحاولة.";

/**
 * Shared sign-out workflow for the header AccountMenu and /profile page:
 * suppresses Better Auth's delayed signal and awaits an immediate session
 * refetch so `useSession()` flips to `null` BEFORE account caches are cleared
 * (preventing mounted `useMe()`/`useDailyState()` observers from firing
 * unauthenticated 401 requests during teardown), handles errors without
 * trapping the control pending, and refreshes server components to guest.
 */
export function useSignOut() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { refetch: refetchSession } = authClient.useSession();
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const signOut = async (): Promise<boolean> => {
    setSigningOut(true);
    setError(null);

    try {
      const result = await authClient.signOut({}, { disableSignal: true });
      if (result?.error) {
        setError(SIGN_OUT_ERROR_MESSAGE);
        setSigningOut(false);
        return false;
      }
      await refetchSession();
    } catch {
      setError(SIGN_OUT_ERROR_MESSAGE);
      setSigningOut(false);
      return false;
    }

    clearServerSessionHint();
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
