"use client";

import {
  AwardIcon,
  CheckCircle2Icon,
  RotateCcwIcon,
  SparklesIcon,
  TriangleAlertIcon,
  UnlockIcon,
} from "lucide-react";
import Link from "next/link";

import { GuestSavePrompt } from "@/components/guest-save-prompt";
import { LeaderboardPanel } from "@/components/leaderboards/leaderboard-panel";
import { StreakSummary } from "@/components/streak-summary";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  getGamePostMessage,
  isRetryableGamePostErrorCode,
  type GamePostErrorCode,
} from "@/lib/api/game-post";
import type { GameResultSummary } from "@/lib/api/game-result";
import type { MeResponse } from "@/lib/api/me";
import {
  NBACK_MIN_LEADERBOARD_DECISIONS,
  type NBackLevel,
  type NBackPromotionEvaluation,
  type NBackSessionSummary,
} from "@/lib/game/n-back";
import { formatRemainingNBackSessionsPhrase } from "@/lib/n-back/fetch-nback-state";
import { NBACK_PROMOTION_ACCURACY } from "@/lib/progression/adaptive";
import { NBackSurface } from "./nback-surface";

const FALLBACK_ACHIEVEMENT_TITLES: Readonly<Record<string, string>> = {
  first_result: "البداية",
  streak_3: "سلسلة 3",
  streak_7: "سلسلة 7",
  streak_30: "سلسلة 30",
  nback_3back_80: "ثلاثي الأبعاد",
};

function formatAccuracyPercent(accuracy: number): string {
  if (Number.isInteger(accuracy)) {
    return `${accuracy}%`;
  }
  return `${accuracy.toFixed(2).replace(/\.?0+$/, "")}%`;
}

interface NBackResultStateProps {
  readonly summary: NBackSessionSummary;
  readonly signedIn: boolean;
  readonly currentDisplayName?: string | null;
  readonly finishPending: boolean;
  readonly finishFailure?: { readonly code: GamePostErrorCode };
  readonly resultSummary: GameResultSummary | null;
  readonly promotion: NBackPromotionEvaluation | null;
  readonly achievementCatalog?: MeResponse["achievements"];
  readonly onRetryFinish?: () => void;
  readonly onReplay: (level: NBackLevel) => void;
  readonly onBackToStart: () => void;
}

/**
 * Post-session accuracy breakdown and progression result for /n-back
 * (PRD §5.14): shows signal-detection accuracy, server-recorded XP/streak/
 * daily-challenge/achievements and 2→3 promotion for signed-in users, or
 * the pinned sign-in prompt for guests.
 */
export function NBackResultState({
  summary,
  signedIn,
  currentDisplayName,
  finishPending,
  finishFailure,
  resultSummary,
  promotion,
  achievementCatalog,
  onRetryFinish,
  onReplay,
  onBackToStart,
}: NBackResultStateProps) {
  const titleByKey = new Map(
    (achievementCatalog ?? []).map((item) => [item.key, item.title]),
  );

  return (
    <NBackSurface aria-label="نتيجة جلسة N-Back">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold leading-snug">
          نتيجة <bdi>N-Back</bdi>
        </h1>
        <Badge variant="secondary" className="tabular-nums">
          <bdi>{summary.level}-Back</bdi>
        </Badge>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card px-4 py-3">
        <span className="text-sm font-medium leading-relaxed text-muted-foreground">
          دقّة الجلسة
        </span>
        <span className="text-2xl font-bold leading-snug text-foreground">
          <bdi className="tabular-nums">{formatAccuracyPercent(summary.accuracy)}</bdi>
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-lg border bg-card px-3 py-2.5">
          <p className="text-xs leading-relaxed text-muted-foreground">
            إصابات التطابق
          </p>
          <p className="text-base font-semibold leading-relaxed text-foreground">
            <bdi className="tabular-nums">{summary.hits}</bdi>
          </p>
        </div>
        <div className="rounded-lg border bg-card px-3 py-2.5">
          <p className="text-xs leading-relaxed text-muted-foreground">رفض صحيح</p>
          <p className="text-base font-semibold leading-relaxed text-foreground">
            <bdi className="tabular-nums">{summary.correctRejections}</bdi>
          </p>
        </div>
        <div className="rounded-lg border bg-card px-3 py-2.5">
          <p className="text-xs leading-relaxed text-muted-foreground">إخفاق</p>
          <p className="text-base font-semibold leading-relaxed text-foreground">
            <bdi className="tabular-nums">{summary.misses}</bdi>
          </p>
        </div>
        <div className="rounded-lg border bg-card px-3 py-2.5">
          <p className="text-xs leading-relaxed text-muted-foreground">إنذار خاطئ</p>
          <p className="text-base font-semibold leading-relaxed text-foreground">
            <bdi className="tabular-nums">{summary.falseAlarms}</bdi>
          </p>
        </div>
      </div>

      <p className="text-sm leading-relaxed text-muted-foreground">
        الإجابات الصحيحة:{" "}
        <bdi className="tabular-nums font-semibold text-foreground">
          {summary.correct}
        </bdi>{" "}
        من أصل{" "}
        <bdi className="tabular-nums font-semibold text-foreground">
          {summary.decisions}
        </bdi>{" "}
        قرارًا
        {summary.unanswered > 0 ? (
          <>
            {" "}
            (و<bdi className="tabular-nums">{summary.unanswered}</bdi> دون إجابة)
          </>
        ) : null}
        .
      </p>

      {!summary.canRecordResult ? (
        <Alert>
          <CheckCircle2Icon aria-hidden="true" />
          <AlertTitle>
            لم تُسجَّل أي إجابة في هذه الجلسة، لذا لم يُحفظ أي تقدّم أو نقاط خبرة.
          </AlertTitle>
        </Alert>
      ) : signedIn ? (
        <div className="flex flex-col gap-3">
          {finishPending && (
            <p
              role="status"
              className="inline-flex items-center gap-2 text-sm leading-relaxed text-muted-foreground"
            >
              <Spinner aria-hidden="true" />
              جارٍ حفظ نتيجة الجلسة…
            </p>
          )}

          {finishFailure !== undefined && (
            <>
              <Alert variant="destructive">
                <TriangleAlertIcon aria-hidden="true" />
                <AlertTitle>
                  {getGamePostMessage(finishFailure.code)}
                  {finishFailure.code === "UNAUTHORIZED" && (
                    <>
                      {" "}
                      <Link href="/signin?next=/n-back" className="underline">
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
                    أعد الحفظ
                  </Button>
                )}
            </>
          )}

          {resultSummary !== null && (
            <>
              {resultSummary.xp_awarded > 0 ? (
                <p className="text-sm leading-relaxed text-muted-foreground">
                  نقاط الخبرة المكتسبة:{" "}
                  <bdi className="tabular-nums font-semibold text-foreground">
                    +{resultSummary.xp_awarded}
                  </bdi>{" "}
                  نقطة.
                </p>
              ) : resultSummary.base_xp > 0 ? (
                <p className="text-sm leading-relaxed text-muted-foreground">
                  وصلتَ إلى الحدّ اليومي لنقاط الخبرة (
                  <bdi className="tabular-nums">1,000</bdi> نقطة).
                </p>
              ) : null}

              <StreakSummary
                current={resultSummary.streak.current}
                best={resultSummary.streak.best}
              />

              {resultSummary.challenge_credited && (
                <Badge variant="secondary" className="h-7 px-3 text-sm">
                  <SparklesIcon aria-hidden="true" />
                  أكملتَ التحدّي اليومي (+<bdi className="tabular-nums">50</bdi> نقطة)
                </Badge>
              )}

              {resultSummary.new_milestones.map((days) => (
                <Badge key={days} variant="secondary" className="h-7 px-3 text-sm">
                  <SparklesIcon aria-hidden="true" />
                  إنجاز سلسلة <bdi className="tabular-nums">{days}</bdi> أيام
                </Badge>
              ))}

              {resultSummary.new_achievements.map((key) => {
                const label =
                  titleByKey.get(key) ??
                  FALLBACK_ACHIEVEMENT_TITLES[key] ??
                  "إنجاز جديد";
                return (
                  <Badge key={key} variant="secondary" className="h-7 px-3 text-sm">
                    <AwardIcon aria-hidden="true" />
                    إنجاز مفتوح: {label}
                  </Badge>
                );
              })}

              {promotion !== null && promotion.promoted ? (
                <Alert>
                  <UnlockIcon aria-hidden="true" />
                  <AlertTitle>
                    تهانينا! فتحتَ مستوى <bdi className="tabular-nums">3-Back</bdi> بعد
                    إتمام <bdi className="tabular-nums">3</bdi> جلسات بدقة{" "}
                    <bdi className="tabular-nums">{NBACK_PROMOTION_ACCURACY}%</bdi> أو
                    أعلى.
                  </AlertTitle>
                </Alert>
              ) : summary.level === 2 &&
                promotion !== null &&
                promotion.unlockedLevel < 3 ? (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  لفتح <bdi className="tabular-nums">3-Back</bdi>: يتبقّى{" "}
                  <bdi className="tabular-nums">
                    {formatRemainingNBackSessionsPhrase(
                      promotion.sessionsRemainingToPromote,
                    )}
                  </bdi>{" "}
                  من <bdi className="tabular-nums">2-Back</bdi> بدقة{" "}
                  <bdi className="tabular-nums">{NBACK_PROMOTION_ACCURACY}%</bdi> أو
                  أعلى.
                </p>
              ) : null}
            </>
          )}

          {!summary.eligibleForLeaderboard && (
            <p className="text-xs leading-relaxed text-muted-foreground">
              تُحتسب النتيجة في لوحة الصدارة عند اتخاذ{" "}
              <bdi className="tabular-nums">{NBACK_MIN_LEADERBOARD_DECISIONS}</bdi>{" "}
              قرارات على الأقل في الجلسة.
            </p>
          )}
        </div>
      ) : (
        <GuestSavePrompt />
      )}

      <div className="flex flex-wrap justify-center gap-2">
        {signedIn && promotion?.promoted && (
          <Button
            type="button"
            size="lg"
            className="h-11 min-w-32"
            onClick={() => onReplay(3)}
          >
            <UnlockIcon data-icon="inline-start" aria-hidden="true" />
            جرّب <bdi className="tabular-nums">3-Back</bdi>
          </Button>
        )}
        <Button
          type="button"
          variant={signedIn && promotion?.promoted ? "outline" : "default"}
          size="lg"
          className="h-11 min-w-32"
          onClick={() => onReplay(summary.level)}
        >
          <RotateCcwIcon data-icon="inline-start" aria-hidden="true" />
          جلسة جديدة
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="h-11 min-w-32"
          onClick={onBackToStart}
        >
          تغيير المستوى
        </Button>
        <Button asChild variant="outline" size="lg" className="h-11 min-w-32">
          <Link href="/">الصفحة الرئيسية</Link>
        </Button>
      </div>

      <LeaderboardPanel
        game="n_back"
        initialCategory={String(summary.level)}
        currentDisplayName={currentDisplayName}
        signedIn={signedIn}
        deferred={finishPending}
      />
    </NBackSurface>
  );
}
