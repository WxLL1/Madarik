"use client";

import { useId, useState, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BellIcon,
  BellOffIcon,
  CheckIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { cn } from "cn";
import { toast } from "sonner";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { trackPushOptIn } from "@/lib/analytics/track-analytics-event";
import { publicEnv } from "@/lib/env";
import {
  fetchPushPreferences,
  formatArabicPushHour,
  getBrowserPushPermission,
  resolveBrowserTimezone,
  subscribeBrowserPush,
  unsubscribeBrowserPush,
  updatePushPreferencesRequest,
} from "@/lib/push/client-push";
import type { PushPreferencesResponse } from "@/lib/push/push-schemas";
import { PUSH_PREFERENCES_QUERY_KEY } from "@/lib/query-keys";

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

function useBrowserPushPermission() {
  return useSyncExternalStore(
    () => () => undefined,
    () => getBrowserPushPermission(),
    () => "default" as const,
  );
}

/**
 * Opt-in Web Push notification management panel on `/profile`: lets signed-in
 * users subscribe, pick their preferred reminder hour, toggle daily and Friday
 * Speed Blitz reminders, or unsubscribe cleanly (E9.3).
 */
export function PushRemindersCard() {
  const baseId = useId();
  const queryClient = useQueryClient();
  const browserPermission = useBrowserPushPermission();
  const vapidPublicKey = publicEnv.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

  const prefsQuery = useQuery({
    queryKey: [PUSH_PREFERENCES_QUERY_KEY],
    queryFn: fetchPushPreferences,
    staleTime: 60_000,
  });

  const [pendingAction, setPendingAction] = useState<
    "subscribe" | "save" | "unsubscribe" | null
  >(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [draftHour, setDraftHour] = useState<number | null>(null);
  const [draftDaily, setDraftDaily] = useState<boolean | null>(null);
  const [draftFriday, setDraftFriday] = useState<boolean | null>(null);

  const prefs = prefsQuery.data;
  const effectiveHour = draftHour ?? prefs?.preferredHour ?? 20;
  const effectiveDaily = draftDaily ?? prefs?.dailyReminderEnabled ?? true;
  const effectiveFriday = draftFriday ?? prefs?.fridayBlitzEnabled ?? true;
  const effectiveTimezone = prefs?.timezone ?? resolveBrowserTimezone();

  const handleEnablePush = async () => {
    if (vapidPublicKey === null || pendingAction !== null) {
      return;
    }

    setPendingAction("subscribe");
    setErrorMessage(null);
    const timezone = resolveBrowserTimezone();
    const res = await subscribeBrowserPush({
      vapidPublicKey,
      preferredHour: effectiveHour,
      timezone,
      dailyReminderEnabled: effectiveDaily,
      fridayBlitzEnabled: effectiveFriday,
    });
    setPendingAction(null);

    if (!res.ok) {
      setErrorMessage(res.message);
      return;
    }

    queryClient.setQueryData<PushPreferencesResponse>(
      [PUSH_PREFERENCES_QUERY_KEY],
      res.preferences,
    );
    setDraftHour(null);
    setDraftDaily(null);
    setDraftFriday(null);
    trackPushOptIn({ action: "subscribed", surface: "profile" });
    toast.success("فُعّلت تنبيهات مدارك بنجاح.");
  };

  const handleSavePreferences = async () => {
    if (pendingAction !== null) {
      return;
    }

    setPendingAction("save");
    setErrorMessage(null);
    try {
      const updated = await updatePushPreferencesRequest({
        preferredHour: effectiveHour,
        timezone: resolveBrowserTimezone(),
        dailyReminderEnabled: effectiveDaily,
        fridayBlitzEnabled: effectiveFriday,
      });
      queryClient.setQueryData<PushPreferencesResponse>(
        [PUSH_PREFERENCES_QUERY_KEY],
        updated,
      );
      setDraftHour(null);
      setDraftDaily(null);
      setDraftFriday(null);
      trackPushOptIn({ action: "updated", surface: "profile" });
      toast.success("حُفظت تفضيلات التنبيهات.");
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "تعذّر حفظ التفضيلات الآن.",
      );
    } finally {
      setPendingAction(null);
    }
  };

  const handleDisablePush = async () => {
    if (pendingAction !== null) {
      return;
    }

    setPendingAction("unsubscribe");
    setErrorMessage(null);
    try {
      await unsubscribeBrowserPush();
      await queryClient.invalidateQueries({
        queryKey: [PUSH_PREFERENCES_QUERY_KEY],
      });
      trackPushOptIn({ action: "unsubscribed", surface: "profile" });
      toast.success("أُوقفت التنبيهات على هذا الجهاز.");
    } catch {
      setErrorMessage("تعذّر إيقاف التنبيهات الآن.");
    } finally {
      setPendingAction(null);
    }
  };

  return (
    <section
      aria-labelledby={`${baseId}-heading`}
      className="flex flex-col gap-4 rounded-xl border bg-card p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BellIcon className="size-4 shrink-0 text-primary" aria-hidden="true" />
          <h2
            id={`${baseId}-heading`}
            className="text-base font-semibold leading-snug text-foreground"
          >
            تنبيهات التذكير الذكي
          </h2>
        </div>

        {prefs?.hasSubscription ? (
          <Badge variant="secondary" className="bg-primary/10 text-xs text-primary">
            <CheckIcon aria-hidden="true" />
            مفعّلة
          </Badge>
        ) : (
          <Badge variant="outline" className="text-xs text-muted-foreground">
            غير مفعّلة
          </Badge>
        )}
      </div>

      <p className="text-sm leading-relaxed text-muted-foreground">
        نُرسل تنبيهًا لطيفًا فقط إذا لم تُنهِ أي تحدٍّ في يومك الحالي، مع تذكير إضافي
        لانطلاق تحدّي الجمعة السريع.
      </p>

      {prefsQuery.isPending ? (
        <div className="flex flex-col gap-2" aria-busy="true">
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-48" />
        </div>
      ) : vapidPublicKey === null ? (
        <p className="rounded-lg border border-border/70 bg-muted/30 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
          خدمة التنبيهات غير مهيّأة على هذا الخادم حاليًا.
        </p>
      ) : browserPermission === "unsupported" ? (
        <p className="rounded-lg border border-border/70 bg-muted/30 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
          هذا المتصفح لا يدعم إشعارات الويب. على <bdi>iOS</bdi> يلزم إضافة مدارك إلى
          الشاشة الرئيسية أولًا.
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          {browserPermission === "denied" ? (
            <Alert variant="destructive">
              <TriangleAlertIcon aria-hidden="true" />
              <AlertTitle>إذن الإشعارات محظور في المتصفح</AlertTitle>
              <AlertDescription>
                فعّل الإشعارات لموقع مدارك من إعدادات المتصفح ثم أعد المحاولة.
              </AlertDescription>
            </Alert>
          ) : null}

          {errorMessage !== null ? (
            <Alert variant="destructive">
              <TriangleAlertIcon aria-hidden="true" />
              <AlertTitle>{errorMessage}</AlertTitle>
            </Alert>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${baseId}-hour`}>الساعة المفضّلة للتذكير</Label>
              <select
                id={`${baseId}-hour`}
                value={effectiveHour}
                onChange={(event) => setDraftHour(Number(event.target.value))}
                disabled={pendingAction !== null}
                className="h-11 rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {HOURS.map((hour) => {
                  const formatted = formatArabicPushHour(hour);
                  return (
                    <option key={hour} value={hour}>
                      {formatted.numberText} {formatted.suffix}
                    </option>
                  );
                })}
              </select>
              <span className="text-xs text-muted-foreground">
                المنطقة الزمنية:{" "}
                <bdi dir="ltr" className="font-mono">
                  {effectiveTimezone}
                </bdi>
              </span>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium text-foreground">
                أنواع التنبيهات
              </span>

              <button
                type="button"
                role="switch"
                aria-checked={effectiveDaily}
                disabled={pendingAction !== null}
                onClick={() => setDraftDaily(!effectiveDaily)}
                className={cn(
                  "flex min-h-11 touch-manipulation items-center justify-between gap-2 rounded-lg border px-3 py-2 text-start text-xs font-medium outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
                  effectiveDaily
                    ? "border-primary/40 bg-primary/8 text-foreground"
                    : "border-border bg-background text-muted-foreground",
                )}
              >
                <span>تذكير لغز اليوم عند عدم اللعب</span>
                <span className="shrink-0 font-semibold text-primary">
                  {effectiveDaily ? "مفعّل" : "متوقف"}
                </span>
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={effectiveFriday}
                disabled={pendingAction !== null}
                onClick={() => setDraftFriday(!effectiveFriday)}
                className={cn(
                  "flex min-h-11 touch-manipulation items-center justify-between gap-2 rounded-lg border px-3 py-2 text-start text-xs font-medium outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
                  effectiveFriday
                    ? "border-primary/40 bg-primary/8 text-foreground"
                    : "border-border bg-background text-muted-foreground",
                )}
              >
                <span>تذكير تحدّي الجمعة السريع</span>
                <span className="shrink-0 font-semibold text-primary">
                  {effectiveFriday ? "مفعّل" : "متوقف"}
                </span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {!prefs?.hasSubscription || browserPermission !== "granted" ? (
              <Button
                type="button"
                size="lg"
                className="h-11"
                disabled={pendingAction !== null || browserPermission === "denied"}
                onClick={() => void handleEnablePush()}
              >
                {pendingAction === "subscribe" ? (
                  <Spinner aria-hidden="true" data-icon="inline-start" />
                ) : (
                  <BellIcon aria-hidden="true" data-icon="inline-start" />
                )}
                تفعيل التنبيهات
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  size="lg"
                  className="h-11"
                  disabled={pendingAction !== null}
                  onClick={() => void handleSavePreferences()}
                >
                  {pendingAction === "save" ? (
                    <Spinner aria-hidden="true" data-icon="inline-start" />
                  ) : (
                    <CheckIcon aria-hidden="true" data-icon="inline-start" />
                  )}
                  حفظ التفضيلات
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  className="h-11 text-destructive hover:bg-destructive/10 hover:text-destructive"
                  disabled={pendingAction !== null}
                  onClick={() => void handleDisablePush()}
                >
                  {pendingAction === "unsubscribe" ? (
                    <Spinner aria-hidden="true" data-icon="inline-start" />
                  ) : (
                    <BellOffIcon aria-hidden="true" data-icon="inline-start" />
                  )}
                  إيقاف التنبيهات
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
