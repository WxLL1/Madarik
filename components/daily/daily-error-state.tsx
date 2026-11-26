import { RefreshCwIcon, TriangleAlertIcon } from "lucide-react";

import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  getDailyFetchMessage,
  type DailyFetchErrorCode,
} from "@/lib/daily/fetch-daily";
import { DailySurface } from "./daily-surface";

interface DailyErrorStateProps {
  readonly code: Exclude<DailyFetchErrorCode, "DAILY_PUZZLE_NOT_FOUND">;
  readonly isRetrying: boolean;
  readonly onRetry: () => void;
}

export function DailyErrorState({ code, isRetrying, onRetry }: DailyErrorStateProps) {
  return (
    <DailySurface aria-label="لغز اليوم">
      <h1 className="text-2xl font-bold leading-snug">لغز اليوم</h1>
      <Alert variant="destructive">
        <TriangleAlertIcon aria-hidden="true" />
        <AlertTitle>{getDailyFetchMessage(code)}</AlertTitle>
      </Alert>
      <Button
        size="lg"
        className="h-11 min-w-32"
        onClick={onRetry}
        disabled={isRetrying}
      >
        {isRetrying ? (
          <Spinner aria-hidden="true" data-icon="inline-start" />
        ) : (
          <RefreshCwIcon data-icon="inline-start" />
        )}
        أعد المحاولة
      </Button>
    </DailySurface>
  );
}
