"use client";

import { useState, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BellIcon, XIcon } from "lucide-react";
import { toast } from "sonner";

import { ArabicCount } from "@/components/arabic-count";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { trackPushOptIn } from "@/lib/analytics/track-analytics-event";
import { publicEnv } from "@/lib/env";
import {
  fetchPushPreferences,
  getBrowserPushPermission,
  readPushPromptDismissed,
  resolveBrowserTimezone,
  subscribeBrowserPush,
  writePushPromptDismissed,
} from "@/lib/push/client-push";
import type { PushPreferencesResponse } from "@/lib/push/push-schemas";
import { PUSH_PREFERENCES_QUERY_KEY } from "@/lib/query-keys";

interface StreakPushPromptProps {
  readonly currentStreak: number;
}

function usePushPromptClientEligibility() {
  return useSyncExternalStore(
    () => () => undefined,
    () => {
      const permission = getBrowserPushPermission();
      const dismissed = readPushPromptDismissed();
      return permission === "default" && !dismissed;
    },
    () => false,
  );
}

/**
 * Gentle, opt-in push reminder banner surfaced strictly after reaching a
 * 3-day streak (`currentStreak >= 3`) for signed-in users whose browser
 * permission is still unset and who have not subscribed or dismissed it.
 */
export function StreakPushPrompt({ currentStreak }: StreakPushPromptProps) {
  const queryClient = useQueryClient();
  const vapidPublicKey = publicEnv.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const browserEligible = usePushPromptClientEligibility();
  const [dismissed, setDismissed] = useState(false);
  const [pending, setPending] = useState(false);

  const shouldQuery =
    currentStreak >= 3 && vapidPublicKey !== null && browserEligible && !dismissed;

  const prefsQuery = useQuery({
    queryKey: [PUSH_PREFERENCES_QUERY_KEY],
    queryFn: fetchPushPreferences,
    enabled: shouldQuery,
    staleTime: 60_000,
  });

  if (!shouldQuery || prefsQuery.isPending || prefsQuery.data?.hasSubscription) {
    return null;
  }

  const handleSubscribe = async () => {
    if (vapidPublicKey === null || pending) {
      return;
    }
    setPending(true);
    const result = await subscribeBrowserPush({
      vapidPublicKey,
      preferredHour: 20,
      timezone: resolveBrowserTimezone(),
      dailyReminderEnabled: true,
      fridayBlitzEnabled: true,
    });
    setPending(false);

    if (!result.ok) {
      toast.error(result.message);
      if (result.reason === "denied") {
        setDismissed(true);
      }
      return;
    }

    queryClient.setQueryData<PushPreferencesResponse>(
      [PUSH_PREFERENCES_QUERY_KEY],
      result.preferences,
    );
    trackPushOptIn({ action: "subscribed", surface: "streak_prompt" });
    toast.success("فُعّل التذكير المسائي بنجاح.");
  };

  const handleDismiss = () => {
    writePushPromptDismissed();
    setDismissed(true);
    trackPushOptIn({ action: "dismissed", surface: "streak_prompt" });
  };

  return (
    <div
      role="region"
      aria-label="تفعيل التذكير اليومي"
      className="flex flex-col gap-3 rounded-xl border border-primary/25 bg-primary/5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-2.5">
        <BellIcon className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
        <p className="text-xs leading-relaxed text-foreground sm:text-sm">
          وصلت سلسلتك إلى <ArabicCount count={currentStreak} unit="day" oblique />! فعّل
          تنبيهًا لطيفًا الساعة <bdi className="tabular-nums">8:00</bdi> مساءً فقط عند عدم
          اللعب، وتذكيرًا بتحدّي الجمعة السريع.
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-2 self-end sm:self-auto">
        <Button
          type="button"
          size="sm"
          className="min-h-11 px-3.5"
          disabled={pending}
          onClick={() => void handleSubscribe()}
        >
          {pending ? <Spinner aria-hidden="true" data-icon="inline-start" /> : null}
          تفعيل التذكير
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11"
          aria-label="إخفاء التذكير"
          onClick={handleDismiss}
        >
          <XIcon className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
