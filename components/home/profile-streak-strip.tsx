"use client";

import { Fragment, useEffect, useRef } from "react";
import Link from "next/link";
import {
  AwardIcon,
  CheckCircle2Icon,
  ChevronRightIcon,
  ClockIcon,
  FlameIcon,
  RefreshCwIcon,
  SparklesIcon,
  TriangleAlertIcon,
  UserRoundIcon,
} from "lucide-react";

import { GuestSavePrompt } from "@/components/guest-save-prompt";
import { StreakPushPrompt } from "@/components/push/streak-push-prompt";
import { StreakSummary } from "@/components/streak-summary";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { useRiyadhToday } from "@/lib/daily/use-riyadh-today";
import { resolveProfileStripState } from "@/lib/home/profile-strip";
import { MeFetchError } from "@/lib/hooks/fetch-me";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import { useMe } from "@/lib/hooks/use-me";

/**
 * Home page profile/streak strip (PRD §5.4, §5.8, §5.9, §5.17):
 * - Signed-in users see server-driven identity, cognitive rank + XP progress,
 *   current/best streak, and today's Daily Challenge with its live status.
 * - Guests see the pinned sign-in prompt and a direct /signin?next=/ CTA.
 * - Retryable /api/me failures render an honest Arabic alert with retry.
 */
export function ProfileStreakStrip() {
  const { user, isPending: sessionPending } = useMadarikSession();
  const me = useMe();
  const riyadhToday = useRiyadhToday();

  const meStatus = me.isPending ? "pending" : me.isError ? "error" : "success";
  const meErrorCode = me.error instanceof MeFetchError ? me.error.code : undefined;

  const state = resolveProfileStripState({
    sessionPending,
    user,
    meStatus,
    meData: me.data,
    meErrorCode,
  });

  const challengeViewKeyRef = useRef<string | null>(null);
  const trackedStatus =
    state.kind === "ready"
      ? state.dailyChallenge.status
      : state.kind === "guest"
        ? "guest"
        : null;
  const trackedSignedIn = state.kind === "ready";

  useEffect(() => {
    if (trackedStatus === null || riyadhToday === null) {
      return;
    }
    const key = `${riyadhToday}:${trackedStatus}`;
    if (challengeViewKeyRef.current === key) {
      return;
    }
    challengeViewKeyRef.current = key;
    void import("@/lib/analytics/track-analytics-event").then(
      ({ trackDailyChallengeViewed }) => {
        trackDailyChallengeViewed({
          surface: "home_strip",
          status: trackedStatus,
          signedIn: trackedSignedIn,
          puzzleDate: riyadhToday,
        });
      },
    );
  }, [riyadhToday, trackedSignedIn, trackedStatus]);

  if (state.kind === "loading") {
    return (
      <section
        aria-label="ملخص الحساب والسلسلة"
        aria-busy="true"
        className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <Skeleton className="h-6 w-64 max-w-full" />
        <Skeleton className="h-11 w-32 shrink-0" />
        <p className="sr-only">جارٍ تحميل ملخص الحساب…</p>
      </section>
    );
  }

  if (state.kind === "guest") {
    return (
      <section
        aria-label="ملخص الحساب والسلسلة"
        className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <GuestSavePrompt />
        <Button
          asChild
          variant="outline"
          size="lg"
          className="h-11 shrink-0 self-start sm:self-auto"
        >
          <Link href="/signin?next=/" prefetch={false}>
            تسجيل الدخول
          </Link>
        </Button>
      </section>
    );
  }

  if (state.kind === "error") {
    return (
      <section
        aria-label="ملخص الحساب والسلسلة"
        className="flex flex-col gap-3 rounded-xl border bg-card p-4"
      >
        <Alert variant="destructive">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertTitle>{state.message}</AlertTitle>
        </Alert>
        {state.retryable && (
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-11 min-w-32 self-start"
            disabled={me.isFetching}
            onClick={() => void me.refetch()}
          >
            {me.isFetching ? (
              <Spinner aria-hidden="true" data-icon="inline-start" />
            ) : (
              <RefreshCwIcon aria-hidden="true" data-icon="inline-start" />
            )}
            أعد المحاولة
          </Button>
        )}
      </section>
    );
  }

  return (
    <section
      aria-label="ملخص الحساب والسلسلة"
      className="flex flex-col gap-3 rounded-xl border bg-card p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          <div
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground"
          >
            {state.identity.initial || <UserRoundIcon className="size-4" />}
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span
              dir="auto"
              className="truncate text-base font-semibold leading-snug text-foreground"
            >
              {state.identity.displayName}
            </span>
            <Badge variant="secondary" className="h-6 px-2.5 text-xs">
              <AwardIcon aria-hidden="true" />
              الرتبة: {state.rank.name}
            </Badge>
          </div>
        </div>

        <Link
          href="/profile"
          prefetch={false}
          className="ms-auto -me-2 inline-flex min-h-11 touch-manipulation items-center gap-1 rounded-md px-2 text-sm font-medium text-primary outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring [@media(hover:hover)_and_(pointer:fine)]:hover:underline"
        >
          الملف الشخصي
          <ChevronRightIcon
            className="size-4 shrink-0 rtl:-scale-x-100"
            aria-hidden="true"
          />
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-3 border-t border-border/70 pt-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)_minmax(0,1.4fr)] lg:items-center lg:gap-6">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-1.5 text-xs font-medium leading-relaxed text-muted-foreground">
            <FlameIcon className="size-4 text-primary" aria-hidden="true" />
            <span>السلسلة اليومية</span>
          </div>
          <StreakSummary
            current={state.streak.current}
            best={state.streak.best}
            lastDay={state.streak.lastDay}
            freezesAvailable={state.streak.freezesAvailable}
            timezone={state.timezone}
          />
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium leading-relaxed text-muted-foreground">
              <SparklesIcon className="size-4 text-primary" aria-hidden="true" />
              <span>نقاط الخبرة</span>
            </span>
            <span className="text-xs leading-relaxed text-muted-foreground">
              اليوم:{" "}
              <bdi className="font-medium text-foreground tabular-nums">
                {state.xp.todayText}
              </bdi>{" "}
              / <bdi className="tabular-nums">{state.xp.dailyCapText}</bdi>
            </span>
          </div>

          <div
            role="progressbar"
            aria-label="التقدّم نحو الرتبة التالية"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={state.rank.percent}
            className="h-2 w-full overflow-hidden rounded-full bg-secondary"
          >
            <div
              className="h-full rounded-full bg-primary motion-safe:transition-[width]"
              style={{ width: `${state.rank.percent}%` }}
            />
          </div>

          {state.rank.isMaxRank ? (
            <p className="text-xs leading-relaxed text-muted-foreground">
              أعلى رتبة —{" "}
              <bdi className="font-medium text-foreground tabular-nums">
                {state.rank.currentXpText}
              </bdi>{" "}
              نقطة خبرة
            </p>
          ) : (
            <p className="text-xs leading-relaxed text-muted-foreground">
              <bdi className="font-medium text-foreground tabular-nums">
                {state.rank.currentXpText}
              </bdi>{" "}
              / <bdi className="tabular-nums">{state.rank.targetXpText}</bdi> نقطة حتى
              رتبة {state.rank.nextRankName}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2 border-t border-border/70 pt-3 sm:col-span-2 lg:col-span-1 lg:border-t-0 lg:border-s lg:ps-6 lg:pt-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold leading-snug text-foreground">
              تحدّي اليوم
            </span>
            {state.dailyChallenge.status === "done" ? (
              <Badge
                variant="secondary"
                className="h-6 bg-primary/10 px-2 text-xs text-primary"
              >
                <CheckCircle2Icon aria-hidden="true" />
                <span>
                  مكتمل (
                  <bdi dir="ltr" className="tabular-nums">
                    +{state.dailyChallenge.rewardXpText}
                  </bdi>{" "}
                  نقطة)
                </span>
              </Badge>
            ) : (
              <Badge variant="secondary" className="h-6 px-2 text-xs">
                <ClockIcon aria-hidden="true" />
                <span>
                  اختر أحد التحدّيَين ·{" "}
                  <bdi dir="ltr" className="tabular-nums">
                    +{state.dailyChallenge.rewardXpText}
                  </bdi>{" "}
                  نقطة
                </span>
              </Badge>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            {state.dailyChallenge.choices.map((choice) => (
              <Link
                key={choice.game}
                href={choice.href}
                className="flex min-h-11 touch-manipulation items-center gap-3 rounded-lg bg-muted/40 px-3 py-2 outline-offset-2 motion-safe:transition-[background-color] focus-visible:outline-2 focus-visible:outline-ring [@media(hover:hover)_and_(pointer:fine)]:hover:bg-muted/70"
              >
                <p className="min-w-0 flex-1 text-xs leading-relaxed text-muted-foreground">
                  <span className="font-medium text-foreground">
                    {choice.gameTitleBidi ? (
                      <bdi>{choice.gameTitle}</bdi>
                    ) : (
                      choice.gameTitle
                    )}
                  </span>
                  :{" "}
                  {choice.parts.map((part, index) => (
                    <Fragment key={`${index}-${part.text}`}>
                      {index > 0 ? " " : null}
                      {part.bidi ? (
                        <bdi className="tabular-nums">{part.text}</bdi>
                      ) : (
                        part.text
                      )}
                    </Fragment>
                  ))}
                </p>
                <ChevronRightIcon
                  className="ms-auto size-4 shrink-0 text-primary rtl:-scale-x-100"
                  aria-hidden="true"
                />
              </Link>
            ))}
          </div>
        </div>
      </div>

      {state.streak.current >= 3 ? (
        <StreakPushPrompt currentStreak={state.streak.current} />
      ) : null}
    </section>
  );
}
