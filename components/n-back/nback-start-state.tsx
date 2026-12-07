"use client";

import { PlayIcon, RefreshCwIcon, TriangleAlertIcon } from "lucide-react";
import { cn } from "cn";

import { GuestSavePrompt } from "@/components/guest-save-prompt";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import {
  NBACK_SESSION_STEPS,
  NBACK_STEP_DURATION_MS,
  type NBackLevel,
} from "@/lib/game/n-back";
import {
  getNBackStateFetchMessage,
  type NBackStateFetchErrorCode,
} from "@/lib/n-back/fetch-nback-state";
import {
  NBACK_PROMOTION_ACCURACY,
  NBACK_PROMOTION_SESSIONS,
} from "@/lib/progression/adaptive";
import { NBackLevelSelector } from "./nback-level-selector";
import { NBackSurface } from "./nback-surface";

interface NBackStartStateProps {
  readonly selectedLevel: NBackLevel;
  readonly unlockedLevel: NBackLevel;
  readonly sessionsRemainingToPromote: number;
  readonly plays: number;
  readonly bestScore: number;
  readonly signedIn: boolean;
  readonly statsPending: boolean;
  readonly stateErrorCode: NBackStateFetchErrorCode | null;
  readonly isRetryingState: boolean;
  readonly starting?: boolean;
  readonly startErrorMessage?: string | null;
  readonly onRetryState: () => void;
  readonly onSelectLevel: (level: NBackLevel) => void;
  readonly onStart: () => void;
}

const DEMO_SEQUENCE_2: readonly string[] = ["أ", "ب", "أ"];
const DEMO_SEQUENCE_3: readonly string[] = ["أ", "ب", "س", "أ"];

/**
 * Rules, level selection, and entry point for /n-back (PRD §5.14). Signed-in
 * players see their server unlock ceiling and progress toward 3-Back; guests
 * see 2-Back open immediately and the pinned sign-in prompt.
 */
export function NBackStartState({
  selectedLevel,
  unlockedLevel,
  sessionsRemainingToPromote,
  plays,
  bestScore,
  signedIn,
  statsPending,
  stateErrorCode,
  isRetryingState,
  starting = false,
  startErrorMessage = null,
  onRetryState,
  onSelectLevel,
  onStart,
}: NBackStartStateProps) {
  const demoSequence = selectedLevel === 3 ? DEMO_SEQUENCE_3 : DEMO_SEQUENCE_2;
  const stepSeconds = Math.round(NBACK_STEP_DURATION_MS / 1000);

  return (
    <NBackSurface wide aria-label="N-Back">
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-2xl font-bold leading-snug sm:text-3xl">
            <bdi>N-Back</bdi>
          </h1>
          <Badge variant="secondary" className="tabular-nums">
            <bdi>{selectedLevel}-Back</bdi>
          </Badge>
        </div>
        <p className="leading-relaxed text-muted-foreground">
          تدريب ترفيهي قصير: راقب تسلسل الحروف العربية، وحدّد هل يطابق الحرف الحالي ما
          سبقه.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,21rem)] lg:items-start lg:gap-10">
        <div className="flex flex-col gap-5">
          {signedIn ? (
            statsPending ? (
              <Skeleton className="h-6 w-64" aria-hidden="true" />
            ) : stateErrorCode !== null ? (
              <div className="flex flex-col gap-2">
                <Alert variant="destructive">
                  <TriangleAlertIcon aria-hidden="true" />
                  <AlertTitle>{getNBackStateFetchMessage(stateErrorCode)}</AlertTitle>
                </Alert>
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  className="h-11 min-w-32 self-start"
                  disabled={isRetryingState}
                  onClick={onRetryState}
                >
                  {isRetryingState ? (
                    <Spinner aria-hidden="true" data-icon="inline-start" />
                  ) : (
                    <RefreshCwIcon aria-hidden="true" data-icon="inline-start" />
                  )}
                  أعد المحاولة
                </Button>
              </div>
            ) : plays > 0 ? (
              <p className="text-sm leading-relaxed text-muted-foreground">
                عدد الجلسات المكتملة:{" "}
                <bdi className="tabular-nums font-semibold text-foreground">
                  {plays}
                </bdi>
                ، وأفضل دقة سُجّلت لك:{" "}
                <bdi className="tabular-nums font-semibold text-foreground">
                  {bestScore}%
                </bdi>
                .
              </p>
            ) : null
          ) : (
            <GuestSavePrompt />
          )}

          <NBackLevelSelector
            selectedLevel={selectedLevel}
            unlockedLevel={unlockedLevel}
            sessionsRemainingToPromote={sessionsRemainingToPromote}
            signedIn={signedIn}
            statsPending={statsPending}
            onSelectLevel={onSelectLevel}
          />

          <ol className="flex list-decimal flex-col gap-2 ps-5 text-sm leading-relaxed">
            <li>
              تتكوّن الجلسة من <bdi className="tabular-nums">{NBACK_SESSION_STEPS}</bdi>{" "}
              خطوة، ويعرض كل حرف لمدة{" "}
              {stepSeconds === 2 ? (
                "ثانيتين"
              ) : (
                <>
                  <bdi className="tabular-nums">{stepSeconds}</bdi> ثوانٍ
                </>
              )}
              .
            </li>
            <li>
              في أول{" "}
              {selectedLevel === 2 ? (
                "خطوتين"
              ) : (
                <>
                  <bdi className="tabular-nums">3</bdi> خطوات
                </>
              )}{" "}
              للتهيئة، راقب الحروف واحفظ ترتيبها فقط.
            </li>
            <li>
              بعد التهيئة، اختر «متطابق» أو «غير متطابق» قبل انتهاء الوقت (أو اضغط{" "}
              <bdi className="tabular-nums">1</bdi> و
              <bdi className="tabular-nums">2</bdi> من لوحة المفاتيح).
            </li>
            <li>
              تحقيق دقة <bdi className="tabular-nums">{NBACK_PROMOTION_ACCURACY}%</bdi>{" "}
              أو أعلى في <bdi className="tabular-nums">{NBACK_PROMOTION_SESSIONS}</bdi>{" "}
              جلسات من <bdi className="tabular-nums">2-Back</bdi> يفتح مستوى{" "}
              <bdi className="tabular-nums">3-Back</bdi> عند تسجيل الدخول.
            </li>
          </ol>

          {startErrorMessage && (
            <Alert variant="destructive">
              <TriangleAlertIcon aria-hidden="true" />
              <AlertTitle>{startErrorMessage}</AlertTitle>
            </Alert>
          )}

          <Button
            type="button"
            size="lg"
            className="h-11 min-w-36 self-start"
            disabled={starting}
            onClick={onStart}
          >
            {starting ? (
              <Spinner aria-hidden="true" data-icon="inline-start" />
            ) : (
              <PlayIcon data-icon="inline-start" aria-hidden="true" />
            )}
            {starting ? "جارٍ البدء…" : "ابدأ الجلسة"}
          </Button>
        </div>

        <div className="flex flex-col items-center gap-3 rounded-xl border bg-card p-5">
          <div
            aria-hidden="true"
            className={cn(
              "grid w-full gap-2",
              selectedLevel === 3 ? "grid-cols-4" : "grid-cols-3",
            )}
          >
            {demoSequence.map((letter, index) => {
              const isTargetDemo = index === 0 || index === demoSequence.length - 1;
              return (
                <div
                  key={`${index}-${letter}`}
                  className={cn(
                    "flex flex-col items-center justify-center rounded-lg border py-2.5",
                    isTargetDemo
                      ? "border-primary bg-primary/10 text-foreground"
                      : "border-border bg-background text-muted-foreground",
                  )}
                >
                  <span className="text-xs leading-relaxed text-muted-foreground">
                    <bdi className="tabular-nums">{index + 1}</bdi>
                  </span>
                  <span className="text-2xl font-bold leading-snug">{letter}</span>
                </div>
              );
            })}
          </div>
          <p className="text-center text-xs leading-relaxed text-muted-foreground">
            مثال توضيحي: في الخطوة{" "}
            <bdi className="tabular-nums">{demoSequence.length}</bdi> يظهر الحرف نفسه
            الذي ظهر قبل{" "}
            {selectedLevel === 2 ? (
              "خطوتين"
            ) : (
              <>
                <bdi className="tabular-nums">3</bdi> خطوات
              </>
            )}
            ، لذا الإجابة «متطابق».
          </p>
        </div>
      </div>
    </NBackSurface>
  );
}
