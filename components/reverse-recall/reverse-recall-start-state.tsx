"use client";

import { PlayIcon, RefreshCwIcon, TriangleAlertIcon } from "lucide-react";

import { GuestSavePrompt } from "@/components/guest-save-prompt";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import {
  REVERSE_RECALL_LIVES,
  REVERSE_RECALL_MAX_LENGTH,
  REVERSE_RECALL_START_LENGTH,
} from "@/lib/game/reverse-recall";
import {
  getMeFetchMessage,
  isRetryableMeFetchErrorCode,
  type MeFetchErrorCode,
} from "@/lib/hooks/fetch-me";
import { ReverseRecallSurface } from "./reverse-recall-surface";

interface ReverseRecallStartStateProps {
  readonly bestLength: number;
  readonly plays: number;
  readonly signedIn: boolean;
  readonly statsPending: boolean;
  readonly statsErrorCode: MeFetchErrorCode | null;
  readonly isRetryingStats: boolean;
  readonly starting?: boolean;
  readonly startErrorMessage?: string | null;
  readonly onRetryStats: () => void;
  readonly onStart: () => void;
}

const DEMO_SEQUENCE = [4, 7, 2] as const;
const DEMO_REVERSED = [2, 7, 4] as const;

/**
 * Rules, LTR sequence demonstration, and entry point for /reverse-recall
 * (PRD §5.15). Signed-in players see their server-recorded best length and
 * play count; guests start immediately and see the pinned sign-in prompt.
 */
export function ReverseRecallStartState({
  bestLength,
  plays,
  signedIn,
  statsPending,
  statsErrorCode,
  isRetryingStats,
  starting = false,
  startErrorMessage = null,
  onRetryStats,
  onStart,
}: ReverseRecallStartStateProps) {
  return (
    <ReverseRecallSurface wide aria-label="الاستدعاء العكسي">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold leading-snug sm:text-3xl">
          الاستدعاء العكسي
        </h1>
        <p className="leading-relaxed text-muted-foreground">
          تحدٍّ ترفيهي قصير: احفظ تسلسل الأرقام المعروض، ثم أعد إدخاله بالترتيب المعكوس.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,21rem)] lg:items-start lg:gap-10">
        <div className="flex flex-col gap-5">
          {signedIn ? (
            statsPending ? (
              <Skeleton className="h-6 w-64" aria-hidden="true" />
            ) : statsErrorCode !== null ? (
              <div className="flex flex-col gap-2">
                <Alert variant="destructive">
                  <TriangleAlertIcon aria-hidden="true" />
                  <AlertTitle>{getMeFetchMessage(statsErrorCode)}</AlertTitle>
                </Alert>
                {isRetryableMeFetchErrorCode(statsErrorCode) && (
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    className="h-11 min-w-32 self-start"
                    disabled={isRetryingStats}
                    onClick={onRetryStats}
                  >
                    {isRetryingStats ? (
                      <Spinner aria-hidden="true" data-icon="inline-start" />
                    ) : (
                      <RefreshCwIcon aria-hidden="true" data-icon="inline-start" />
                    )}
                    أعد المحاولة
                  </Button>
                )}
              </div>
            ) : plays > 0 ? (
              <p className="text-sm leading-relaxed text-muted-foreground">
                عدد الجلسات المكتملة:{" "}
                <bdi className="tabular-nums font-semibold text-foreground">
                  {plays}
                </bdi>
                ، وأفضل طول سُجّل لك:{" "}
                <bdi className="tabular-nums font-semibold text-foreground">
                  {bestLength}
                </bdi>{" "}
                أرقام.
              </p>
            ) : null
          ) : (
            <GuestSavePrompt />
          )}

          <ol className="flex list-decimal flex-col gap-2 ps-5 text-sm leading-relaxed">
            <li>
              يبدأ التسلسل بطول{" "}
              <bdi className="tabular-nums">{REVERSE_RECALL_START_LENGTH}</bdi> أرقام،
              ويرتفع برقم واحد مع كل إجابة صحيحة حتى{" "}
              <bdi className="tabular-nums">{REVERSE_RECALL_MAX_LENGTH}</bdi> أرقام.
            </li>
            <li>
              يظهر التسلسل لمدة قصيرة (<bdi className="tabular-nums">0.6</bdi> ثانية لكل
              رقم بحدّ أدنى <bdi className="tabular-nums">1.5</bdi> ثانية) ثم يُخفى.
            </li>
            <li>
              أعد إدخال الأرقام بالترتيب العكسي عبر لوحة الأرقام أو مفاتيح الأرقام في
              لوحة المفاتيح.
            </li>
            <li>
              الإجابة الخاطئة تخصم روحًا من أصل{" "}
              <bdi className="tabular-nums">{REVERSE_RECALL_LIVES}</bdi> أرواح، ويعاد
              الطول نفسه بتسلسل جديد.
            </li>
            <li>
              عند نفاد الأرواح تنتهي الجلسة، ويُحفظ أعلى طول وصلتَ إليه في حسابك عند تسجيل
              الدخول.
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

        <div
          aria-hidden="true"
          className="flex flex-col gap-3 rounded-xl border bg-card p-5"
        >
          <div className="flex flex-col gap-2">
            <p className="text-xs font-medium leading-relaxed text-muted-foreground">
              التسلسل المعروض
            </p>
            <div dir="ltr" className="grid grid-cols-3 gap-2">
              {DEMO_SEQUENCE.map((digit, index) => (
                <div
                  key={`demo-seq-${index}`}
                  className="flex flex-col items-center justify-center rounded-lg border border-border bg-background py-2"
                >
                  <span className="text-xs leading-relaxed text-muted-foreground">
                    <bdi className="tabular-nums">{index + 1}</bdi>
                  </span>
                  <span className="text-2xl font-bold leading-snug text-foreground">
                    <bdi className="tabular-nums">{digit}</bdi>
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <p className="text-xs font-medium leading-relaxed text-muted-foreground">
              الإدخال العكسي المطلوب
            </p>
            <div dir="ltr" className="grid grid-cols-3 gap-2">
              {DEMO_REVERSED.map((digit, index) => (
                <div
                  key={`demo-rev-${index}`}
                  className="flex flex-col items-center justify-center rounded-lg border border-primary bg-primary/10 py-2"
                >
                  <span className="text-xs leading-relaxed text-muted-foreground">
                    <bdi className="tabular-nums">{index + 1}</bdi>
                  </span>
                  <span className="text-2xl font-bold leading-snug text-foreground">
                    <bdi className="tabular-nums">{digit}</bdi>
                  </span>
                </div>
              ))}
            </div>
          </div>

          <p className="text-center text-xs leading-relaxed text-muted-foreground">
            مثال توضيحي: يبدأ الإدخال من الرقم الأخير في التسلسل وصولًا إلى الأول.
          </p>
        </div>
      </div>
    </ReverseRecallSurface>
  );
}
