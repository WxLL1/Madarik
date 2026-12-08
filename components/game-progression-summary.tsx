import type { ReactNode } from "react";
import Link from "next/link";
import {
  AwardIcon,
  RefreshCwIcon,
  SnowflakeIcon,
  SparklesIcon,
  TriangleAlertIcon,
} from "lucide-react";

import { ArabicCount } from "@/components/arabic-count";
import {
  GuestSavePrompt,
  type GuestSavePromptProps,
} from "@/components/guest-save-prompt";
import { StreakSummary } from "@/components/streak-summary";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import {
  getGamePostMessage,
  isRetryableGamePostErrorCode,
  type GamePostErrorCode,
} from "@/lib/api/game-post";
import type { GameResultSummary } from "@/lib/api/game-result";
import type { MeResponse } from "@/lib/api/me";
import { resolveAchievementTitle } from "@/lib/progression/achievements";
import { DAILY_CHALLENGE_XP, DAILY_XP_CAP } from "@/lib/progression/xp";

export interface GameProgressionSummaryProps {
  readonly signedIn: boolean;
  readonly summary: GameResultSummary | null;
  readonly fallbackStreak?: {
    readonly current: number;
    readonly best: number;
    readonly lastDay?: string | null;
    readonly freezesAvailable?: number;
  } | null;
  readonly streakLastDay?: string | null;
  readonly freezesAvailable?: number;
  readonly userTimezone?: string | null;
  readonly streakLoading?: boolean;
  readonly finishPending?: boolean;
  readonly pendingMessage?: string;
  readonly finishFailure?: { readonly code: GamePostErrorCode } | null;
  readonly onRetryFinish?: () => void;
  readonly signInHref?: string;
  readonly showGuestSignInCta?: boolean;
  readonly guestConversion?: Omit<GuestSavePromptProps, "signInHref">;
  readonly achievementCatalog?: MeResponse["achievements"];
  readonly children?: ReactNode;
}

/**
 * Shared post-game progression block across all 8 Madarik game result screens:
 * renders server-computed XP (or daily cap), streak summary, daily challenge
 * credit (`+50`), grammatically inflected streak milestones, unlocked
 * achievements, retryable save errors, or the contextual guest conversion card.
 */
export function GameProgressionSummary({
  signedIn,
  summary,
  fallbackStreak = null,
  streakLastDay,
  freezesAvailable,
  userTimezone = null,
  streakLoading = false,
  finishPending = false,
  pendingMessage = "جارٍ حفظ النتيجة…",
  finishFailure = null,
  onRetryFinish,
  signInHref,
  showGuestSignInCta = true,
  guestConversion,
  achievementCatalog,
  children,
}: GameProgressionSummaryProps) {
  if (!signedIn) {
    if (!showGuestSignInCta || signInHref === undefined) {
      return <GuestSavePrompt {...guestConversion} />;
    }

    return <GuestSavePrompt {...guestConversion} signInHref={signInHref} />;
  }

  const resolvedStreak = fallbackStreak ?? summary?.streak ?? null;
  const hasVisibleContent =
    finishPending ||
    finishFailure !== null ||
    summary !== null ||
    resolvedStreak !== null ||
    streakLoading ||
    children !== undefined;

  if (!hasVisibleContent) {
    return null;
  }

  return (
    <div className="flex flex-col gap-3">
      {finishPending && (
        <p
          role="status"
          className="inline-flex items-center gap-2 text-sm leading-relaxed text-muted-foreground"
        >
          <Spinner aria-hidden="true" />
          {pendingMessage}
        </p>
      )}

      {finishFailure !== null && (
        <div className="flex flex-col gap-2">
          <Alert variant="destructive">
            <TriangleAlertIcon aria-hidden="true" />
            <AlertTitle>
              {getGamePostMessage(finishFailure.code)}
              {finishFailure.code === "UNAUTHORIZED" && signInHref !== undefined && (
                <>
                  {" "}
                  <Link href={signInHref} className="underline">
                    تسجيل الدخول
                  </Link>
                </>
              )}
            </AlertTitle>
          </Alert>
          {onRetryFinish !== undefined &&
            isRetryableGamePostErrorCode(finishFailure.code) && (
              <Button
                type="button"
                size="lg"
                className="h-11 min-w-32 self-start"
                disabled={finishPending}
                onClick={onRetryFinish}
              >
                <RefreshCwIcon data-icon="inline-start" aria-hidden="true" />
                أعد الحفظ
              </Button>
            )}
        </div>
      )}

      {summary !== null && (
        <>
          {summary.xp_awarded > 0 ? (
            <p className="text-sm leading-relaxed text-muted-foreground">
              نقاط الخبرة المكتسبة:{" "}
              <bdi dir="ltr" className="tabular-nums font-semibold text-foreground">
                +{summary.xp_awarded}
              </bdi>{" "}
              نقطة.
            </p>
          ) : summary.base_xp > 0 ? (
            <p className="text-sm leading-relaxed text-muted-foreground">
              وصلتَ إلى الحدّ اليومي لنقاط الخبرة (
              <bdi className="tabular-nums">{DAILY_XP_CAP.toLocaleString("en-US")}</bdi>{" "}
              نقطة).
            </p>
          ) : null}
        </>
      )}

      {resolvedStreak !== null ? (
        <StreakSummary
          current={resolvedStreak.current}
          best={resolvedStreak.best}
          lastDay={
            summary !== null ? null : (streakLastDay ?? fallbackStreak?.lastDay ?? null)
          }
          freezesAvailable={
            summary?.freezes_available ??
            freezesAvailable ??
            fallbackStreak?.freezesAvailable ??
            0
          }
          timezone={userTimezone}
        />
      ) : streakLoading ? (
        <Skeleton className="h-5 w-52" />
      ) : null}

      {summary !== null && (
        <>
          {summary.freeze_used === true && (
            <Badge
              variant="outline"
              className="h-7 border-d1/50 bg-d1-soft px-3 text-sm text-foreground"
            >
              <SnowflakeIcon aria-hidden="true" />
              <span>استُخدِم تجميد واحد لحماية سلسلتك.</span>
            </Badge>
          )}

          {summary.challenge_credited && (
            <Badge variant="secondary" className="h-7 px-3 text-sm">
              <SparklesIcon aria-hidden="true" />
              <span>
                أكملتَ التحدّي اليومي (
                <bdi dir="ltr" className="tabular-nums">
                  +{DAILY_CHALLENGE_XP}
                </bdi>{" "}
                نقطة)
              </span>
            </Badge>
          )}

          {summary.new_milestones.map((days) => (
            <Badge key={days} variant="secondary" className="h-7 px-3 text-sm">
              <SparklesIcon aria-hidden="true" />
              <span>
                إنجاز سلسلة <ArabicCount count={days} unit="day" />
              </span>
            </Badge>
          ))}

          {summary.new_achievements.map((key) => (
            <Badge key={key} variant="secondary" className="h-7 px-3 text-sm">
              <AwardIcon aria-hidden="true" />
              إنجاز مفتوح: {resolveAchievementTitle(key, achievementCatalog)}
            </Badge>
          ))}
        </>
      )}

      {children}
    </div>
  );
}
