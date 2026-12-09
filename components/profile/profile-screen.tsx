"use client";

import { Fragment, useEffect, useRef, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  AwardIcon,
  CheckCircle2Icon,
  ChevronRightIcon,
  ClockIcon,
  FlameIcon,
  LockIcon,
  LogOutIcon,
  RefreshCwIcon,
  SparklesIcon,
  TriangleAlertIcon,
  VibrateIcon,
  Volume2Icon,
  VolumeXIcon,
  ZapIcon,
} from "lucide-react";
import { cn } from "cn";

import { BidiText } from "@/components/bidi-text";
import { MadarikMark } from "@/components/madarik-mark";
import type { SocialProvider } from "@/components/auth/social-buttons";
import { ProfileAccountLifecycle } from "@/components/profile/profile-account-lifecycle";
import { PerformanceDashboard } from "@/components/profile/performance-dashboard";
import { ProfileDisplayNameEditor } from "@/components/profile/profile-display-name-editor";
import { PushRemindersCard } from "@/components/push/push-reminders-card";
import { ImportOffer } from "@/components/progress-import/import-offer";
import { ShareResultButton } from "@/components/share-result-button";
import { StreakSummary } from "@/components/streak-summary";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { trackDailyChallengeViewed } from "@/lib/analytics/track-analytics-event";
import { playPuzzleCue, unlockPuzzleAudio } from "@/lib/audio/puzzle-sound";
import { useRiyadhToday } from "@/lib/daily/use-riyadh-today";
import { publicEnv } from "@/lib/env";
import { buildRankMilestoneShareText } from "@/lib/game/share";
import { resolveProfileIdentity } from "@/lib/home/profile-strip";
import { MeFetchError } from "@/lib/hooks/fetch-me";
import { useMe } from "@/lib/hooks/use-me";
import { useSignOut } from "@/lib/hooks/use-sign-out";
import { formatProfileDate, resolveProfilePageState } from "@/lib/profile/profile-view";
import {
  toggleMadarikHaptics,
  toggleMadarikSound,
  useMadarikHapticsEnabled,
  useMadarikSoundEnabled,
} from "@/lib/store/madarik-store";

export interface ProfileInitialUser {
  readonly name: string;
  readonly email: string;
  readonly createdAtIso: string;
}

interface ProfileScreenProps {
  readonly initialUser: ProfileInitialUser;
  readonly availableProviders?: readonly SocialProvider[];
  readonly linkedProviders?: readonly SocialProvider[];
  readonly initialLifecycleError?: string | null;
}

function subscribeNoop(onStoreChange: () => void): () => void {
  void onStoreChange;
  return () => undefined;
}

function ProfileDevicePreferences() {
  const storeSound = useMadarikSoundEnabled();
  const storeHaptics = useMadarikHapticsEnabled();
  const mounted = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );

  const soundEnabled = mounted ? storeSound : true;
  const hapticsEnabled = mounted ? storeHaptics : true;

  return (
    <section
      aria-labelledby="profile-prefs-heading"
      className="flex flex-col gap-4 rounded-xl border bg-card p-5"
    >
      <div className="flex flex-col gap-1">
        <h2 id="profile-prefs-heading" className="text-xl font-semibold leading-snug">
          تفضيلات التجربة
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          تُحفظ إعدادات الصوت والاهتزاز اللمسي محليًا على هذا الجهاز فقط، وتحترم إعداد
          تقليل الحركة في نظامك.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-background/60 p-3.5">
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            {soundEnabled ? (
              <Volume2Icon
                aria-hidden="true"
                className="mt-0.5 size-5 shrink-0 text-primary"
              />
            ) : (
              <VolumeXIcon
                aria-hidden="true"
                className="mt-0.5 size-5 shrink-0 text-muted-foreground"
              />
            )}
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-semibold leading-snug text-foreground">
                الأصوات التفاعلية
              </span>
              <span className="text-xs leading-relaxed text-muted-foreground">
                تنبيهات هادئة عند التفاعل وإكمال الألغاز.
              </span>
            </div>
          </div>

          <Button
            type="button"
            variant={soundEnabled ? "default" : "outline"}
            size="lg"
            className="h-11 min-w-28 shrink-0"
            aria-pressed={soundEnabled}
            aria-label={
              soundEnabled
                ? "الأصوات التفاعلية: مفعّلة — كتم الأصوات"
                : "الأصوات التفاعلية: مكتومة — تفعيل الأصوات"
            }
            onClick={() => {
              unlockPuzzleAudio();
              const next = toggleMadarikSound();
              if (next) {
                playPuzzleCue("tap");
              }
            }}
          >
            {soundEnabled ? "مفعّلة" : "مكتومة"}
          </Button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-background/60 p-3.5">
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            <VibrateIcon
              aria-hidden="true"
              className={cn(
                "mt-0.5 size-5 shrink-0",
                hapticsEnabled ? "text-primary" : "text-muted-foreground",
              )}
            />
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-semibold leading-snug text-foreground">
                الاهتزاز اللمسي
              </span>
              <span className="text-xs leading-relaxed text-muted-foreground">
                اهتزاز خفيف على الأجهزة الداعمة عند الحسم والأخطاء.
              </span>
            </div>
          </div>

          <Button
            type="button"
            variant={hapticsEnabled ? "default" : "outline"}
            size="lg"
            className="h-11 min-w-28 shrink-0"
            aria-pressed={hapticsEnabled}
            aria-label={
              hapticsEnabled
                ? "الاهتزاز اللمسي: مفعّل — إيقاف الاهتزاز"
                : "الاهتزاز اللمسي: متوقّف — تفعيل الاهتزاز"
            }
            onClick={() => {
              unlockPuzzleAudio();
              const next = toggleMadarikHaptics();
              if (next) {
                playPuzzleCue("conflict");
              }
            }}
          >
            {hapticsEnabled ? "مفعّل" : "متوقّف"}
          </Button>
        </div>
      </div>
    </section>
  );
}

function ProfileLoadingSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-8">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col justify-between gap-4 rounded-xl border bg-card p-5">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-7 w-44 max-w-full" />
          </div>
          <div className="flex flex-col gap-2">
            <Skeleton className="h-2.5 w-full rounded-full" />
            <Skeleton className="h-4 w-56 max-w-full" />
            <Skeleton className="h-11 w-36 rounded-lg" />
          </div>
        </div>
        <div className="flex flex-col justify-between gap-4 rounded-xl border bg-card p-5">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-6 w-52 max-w-full" />
          </div>
          <div className="flex flex-col gap-2">
            <Skeleton className="h-11 w-full rounded-lg" />
            <Skeleton className="h-11 w-full rounded-lg" />
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <Skeleton className="h-6 w-44" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 7 }, (_, index) => (
            <Skeleton key={index} className="h-24 rounded-xl" />
          ))}
          <Skeleton className="h-24 rounded-xl sm:col-span-2 lg:col-span-3" />
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <Skeleton className="h-6 w-36" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 9 }, (_, index) => (
            <Skeleton key={index} className="h-24 rounded-xl" />
          ))}
        </div>
      </div>
      <p className="sr-only">جارٍ تحميل بيانات الملف الشخصي…</p>
    </div>
  );
}

/**
 * Full /profile page (P8.1; PRD §5.4, §5.7–5.10, §5.12–5.16):
 * server-backed rank + XP progress, current/best streak, today's Daily
 * Challenge, per-game bests across all seven games, pinned achievements grid,
 * one-time Phase 1 import offer, and error-safe sign-out.
 */
export function ProfileScreen({
  initialUser,
  availableProviders = [],
  linkedProviders = [],
  initialLifecycleError = null,
}: ProfileScreenProps) {
  const me = useMe();
  const riyadhToday = useRiyadhToday();
  const { signingOut, error: signOutError, signOut } = useSignOut();

  const meStatus = me.isPending ? "pending" : me.isError ? "error" : "success";
  const meErrorCode = me.error instanceof MeFetchError ? me.error.code : undefined;

  const state = resolveProfilePageState({
    sessionName: initialUser.name,
    meStatus,
    meData: me.data,
    meErrorCode,
  });

  const challengeViewKeyRef = useRef<string | null>(null);
  const trackedChallengeStatus =
    state.kind === "ready" ? state.dailyChallenge.status : null;
  useEffect(() => {
    if (trackedChallengeStatus === null || riyadhToday === null) {
      return;
    }
    const key = `${riyadhToday}:${trackedChallengeStatus}`;
    if (challengeViewKeyRef.current === key) {
      return;
    }
    challengeViewKeyRef.current = key;
    trackDailyChallengeViewed({
      surface: "profile",
      status: trackedChallengeStatus,
      signedIn: true,
      puzzleDate: riyadhToday,
    });
  }, [riyadhToday, trackedChallengeStatus]);

  const identity =
    state.kind === "ready"
      ? state.identity
      : resolveProfileIdentity(null, initialUser.name);
  const memberSinceText = formatProfileDate(initialUser.createdAtIso, "long");

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-4 py-10 sm:py-14">
      <section
        aria-label="بيانات الحساب"
        className="flex flex-col gap-4 rounded-xl border bg-card p-5"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <div
              aria-hidden="true"
              className="flex size-14 shrink-0 items-center justify-center rounded-full bg-primary text-xl font-semibold text-primary-foreground"
            >
              {identity.initial || (
                <MadarikMark className="size-6 text-primary-foreground" />
              )}
            </div>

            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1
                  dir="auto"
                  className="truncate text-2xl font-bold leading-snug text-foreground"
                >
                  {identity.displayName}
                </h1>
                {state.kind === "ready" && (
                  <Badge variant="secondary" className="h-6 px-2.5 text-xs">
                    <AwardIcon aria-hidden="true" />
                    الرتبة: {state.rank.name}
                  </Badge>
                )}
              </div>
              <p className="truncate text-sm leading-relaxed text-muted-foreground">
                <bdi>{initialUser.email}</bdi>
              </p>
              {memberSinceText !== null && (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  عضو منذ <bdi>{memberSinceText}</bdi>
                </p>
              )}
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-11 min-w-36 self-start sm:self-center"
            disabled={signingOut}
            onClick={() => void signOut()}
          >
            {signingOut ? (
              <Spinner aria-hidden="true" data-icon="inline-start" />
            ) : (
              <LogOutIcon aria-hidden="true" data-icon="inline-start" />
            )}
            {signingOut ? "جارٍ تسجيل الخروج…" : "تسجيل الخروج"}
          </Button>
        </div>

        {signOutError !== null && (
          <Alert variant="destructive">
            <TriangleAlertIcon aria-hidden="true" />
            <AlertTitle>{signOutError}</AlertTitle>
          </Alert>
        )}

        {state.kind === "ready" && (
          <ProfileDisplayNameEditor
            currentDisplayName={me.data?.profile.displayName ?? null}
          />
        )}
      </section>

      {/* The one-time import offer (PRD §5.6): shown for fresh accounts with Phase 1 local data. */}
      <ImportOffer />

      {state.kind === "loading" ? (
        <ProfileLoadingSkeleton />
      ) : state.kind === "unauthorized" ? (
        <section aria-label="حالة الجلسة" className="flex flex-col gap-3">
          <Alert variant="destructive">
            <TriangleAlertIcon aria-hidden="true" />
            <AlertTitle>{state.message}</AlertTitle>
          </Alert>
          <Button asChild size="lg" className="h-11 min-w-36 self-start">
            <Link href="/signin?next=/profile">تسجيل الدخول</Link>
          </Button>
        </section>
      ) : state.kind === "error" ? (
        <section aria-label="تعذّر تحميل التقدّم" className="flex flex-col gap-3">
          <Alert variant="destructive">
            <TriangleAlertIcon aria-hidden="true" />
            <AlertTitle>{state.message}</AlertTitle>
          </Alert>
          {state.retryable && (
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="h-11 min-w-36 self-start"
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
      ) : (
        <>
          <section
            aria-label="ملخّص الرتبة والسلسلة"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2"
          >
            <div className="flex flex-col justify-between gap-4 rounded-xl border bg-card p-5">
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-medium leading-relaxed text-muted-foreground">
                    <SparklesIcon className="size-4 text-primary" aria-hidden="true" />
                    <span>نقاط الخبرة والرتبة</span>
                  </span>
                  <span className="text-xs leading-relaxed text-muted-foreground">
                    اليوم:{" "}
                    <bdi className="font-medium text-foreground tabular-nums">
                      {state.xp.todayText}
                    </bdi>{" "}
                    / <bdi className="tabular-nums">{state.xp.dailyCapText}</bdi>
                  </span>
                </div>

                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-xl font-bold leading-snug text-foreground">
                    {state.rank.name}
                  </p>
                  <p className="text-sm font-semibold leading-relaxed text-foreground">
                    <bdi className="tabular-nums">{state.xp.totalText}</bdi>{" "}
                    <span className="font-normal text-muted-foreground">نقطة خبرة</span>
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <div
                  role="progressbar"
                  aria-label="التقدّم نحو الرتبة التالية"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={state.rank.percent}
                  className="h-2.5 w-full overflow-hidden rounded-full bg-secondary"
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
                    / <bdi className="tabular-nums">{state.rank.targetXpText}</bdi> نقطة
                    حتى رتبة {state.rank.nextRankName}
                  </p>
                )}

                <ShareResultButton
                  game="profile_rank"
                  label="مشاركة الرتبة"
                  variant="outline"
                  size="default"
                  className="h-11 self-start"
                  buildText={() =>
                    buildRankMilestoneShareText({
                      rankName: state.rank.name,
                      totalXp: me.data?.xp.total ?? 0,
                      siteUrl: publicEnv.NEXT_PUBLIC_SITE_URL,
                    })
                  }
                />
              </div>
            </div>

            <div className="flex flex-col justify-between gap-4 rounded-xl border bg-card p-5">
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-1.5 text-sm font-medium leading-relaxed text-muted-foreground">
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

              <div className="flex flex-col gap-3">
                <Separator className="opacity-70" />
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
                <div className="flex flex-col gap-2">
                  {state.dailyChallenge.choices.map((choice) => (
                    <Link
                      key={choice.game}
                      href={choice.href}
                      className="flex min-h-11 items-center gap-3 rounded-lg bg-muted/40 px-3 py-2 outline-offset-2 motion-safe:transition-[background-color] focus-visible:outline-2 focus-visible:outline-ring [@media(hover:hover)_and_(pointer:fine)]:hover:bg-muted/70"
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
          </section>

          <section
            aria-labelledby="profile-games-heading"
            className="flex flex-col gap-4"
          >
            <div className="flex flex-col gap-1">
              <h2
                id="profile-games-heading"
                className="text-xl font-semibold leading-snug"
              >
                أفضل النتائج في الألعاب
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                سجلّك الشخصي المحفوظ في كل لعبة من ألعاب مدارك.
              </p>
            </div>

            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {state.gameBests.map((item) => (
                <li
                  key={item.game}
                  className={cn("flex", item.featured && "sm:col-span-2 lg:col-span-3")}
                >
                  <Link
                    href={item.href}
                    className={cn(
                      "flex min-h-11 flex-1 touch-manipulation flex-col gap-2 rounded-xl border p-4 outline-offset-2 motion-safe:transition-[color,background-color,border-color] focus-visible:outline-2 focus-visible:outline-ring",
                      item.featured
                        ? "border-primary/45 bg-primary/5 [@media(hover:hover)_and_(pointer:fine)]:hover:border-primary/70 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-primary/10"
                        : "bg-card [@media(hover:hover)_and_(pointer:fine)]:hover:bg-muted/50",
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          "text-base font-semibold leading-snug",
                          item.featured ? "text-primary" : "text-foreground",
                        )}
                      >
                        {item.titleBidi ? <bdi>{item.title}</bdi> : item.title}
                      </span>
                      {item.featured && (
                        <Badge variant="default" className="h-5 px-2 text-xs">
                          <ZapIcon aria-hidden="true" />
                          أسبوعي
                        </Badge>
                      )}
                      <ChevronRightIcon
                        className="ms-auto size-4 shrink-0 text-primary rtl:-scale-x-100"
                        aria-hidden="true"
                      />
                    </div>

                    {item.hasData && item.primaryMetric !== null ? (
                      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
                        <p className="text-sm leading-relaxed text-muted-foreground">
                          {item.primaryMetric.prefix}{" "}
                          <bdi className="font-semibold text-foreground tabular-nums">
                            {item.primaryMetric.numberText}
                          </bdi>
                          {item.primaryMetric.suffix !== null
                            ? ` ${item.primaryMetric.suffix}`
                            : null}
                        </p>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {item.playsText !== null && (
                            <span className="text-xs leading-relaxed text-muted-foreground">
                              الجولات:{" "}
                              <bdi className="font-medium text-foreground tabular-nums">
                                {item.playsText}
                              </bdi>
                            </span>
                          )}
                          {item.detailBadges.map((badge) => (
                            <Badge
                              key={badge.text}
                              variant="secondary"
                              className="h-5 px-2 text-xs"
                            >
                              {badge.bidi ? (
                                <bdi className="tabular-nums">{badge.text}</bdi>
                              ) : (
                                badge.text
                              )}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <p className="mt-auto pt-1 text-sm leading-relaxed text-muted-foreground">
                        لم تُسجَّل جولات بعد
                      </p>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          {me.data !== undefined ? <PerformanceDashboard me={me.data} /> : null}

          <section
            aria-labelledby="profile-achievements-heading"
            className="flex flex-col gap-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-col gap-1">
                <h2
                  id="profile-achievements-heading"
                  className="text-xl font-semibold leading-snug"
                >
                  الإنجازات
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  تُفتح الإنجازات تلقائيًا على الخادم عند استيفاء شروطها.
                </p>
              </div>
              <Badge variant="secondary" className="h-7 px-3 text-sm">
                <AwardIcon aria-hidden="true" />
                <span>
                  <bdi className="tabular-nums">{state.achievements.unlockedCount}</bdi>{" "}
                  / <bdi className="tabular-nums">{state.achievements.totalCount}</bdi>
                </span>
              </Badge>
            </div>

            {state.achievements.totalCount === 0 ? (
              <Empty className="border py-8">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <AwardIcon aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle>لا توجد إنجازات معروضة حاليًا</EmptyTitle>
                  <EmptyDescription>
                    تظهر قائمة الإنجازات هنا فور توفّرها من الخادم.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {state.achievements.items.map((achievement) => (
                  <li
                    key={achievement.key}
                    className={cn(
                      "flex flex-col gap-2 rounded-xl border p-4",
                      achievement.unlocked
                        ? "border-primary/35 bg-primary/5"
                        : "border-border bg-muted/30",
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        {achievement.unlocked ? (
                          <CheckCircle2Icon
                            aria-hidden="true"
                            className="size-5 shrink-0 text-primary"
                          />
                        ) : (
                          <LockIcon
                            aria-hidden="true"
                            className="size-4 shrink-0 text-muted-foreground"
                          />
                        )}
                        <h3
                          className={cn(
                            "text-base font-semibold leading-snug",
                            achievement.unlocked
                              ? "text-foreground"
                              : "text-muted-foreground",
                          )}
                        >
                          <BidiText segments={achievement.titleParts} />
                        </h3>
                      </div>

                      {achievement.unlocked ? (
                        <Badge
                          variant="secondary"
                          className="shrink-0 bg-primary/10 px-2 text-xs text-primary"
                        >
                          مفتوح
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="shrink-0 px-2 text-xs text-muted-foreground"
                        >
                          مقفل
                        </Badge>
                      )}
                    </div>

                    <p
                      className={cn(
                        "text-sm leading-relaxed",
                        achievement.unlocked
                          ? "text-foreground/80"
                          : "text-muted-foreground",
                      )}
                    >
                      <BidiText segments={achievement.descriptionParts} />
                    </p>

                    {achievement.unlocked && achievement.unlockedDateText !== null && (
                      <p className="mt-auto pt-1 text-xs leading-relaxed text-muted-foreground">
                        فُتح في <bdi>{achievement.unlockedDateText}</bdi>
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      <ProfileDevicePreferences />

      <PushRemindersCard />

      <ProfileAccountLifecycle
        availableProviders={availableProviders}
        linkedProviders={linkedProviders}
        initialError={initialLifecycleError}
      />
    </div>
  );
}
