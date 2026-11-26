import { PuzzleIcon, RefreshCwIcon } from "lucide-react";

import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { DailySurface } from "./daily-surface";

interface DailyEmptyStateProps {
  readonly isRetrying: boolean;
  readonly onRetry: () => void;
}

export function DailyEmptyState({ isRetrying, onRetry }: DailyEmptyStateProps) {
  return (
    <DailySurface aria-label="لغز اليوم">
      <h1 className="text-2xl font-bold leading-snug">لغز اليوم</h1>
      <Empty className="flex-1 border">
        <EmptyHeader>
          <EmptyMedia variant="icon" className="size-12">
            <PuzzleIcon aria-hidden="true" className="size-6" />
          </EmptyMedia>
          <EmptyTitle className="text-base font-semibold">
            لا يوجد لغز لهذا اليوم بعد
          </EmptyTitle>
          <EmptyDescription>
            لغز جديد كل يوم عند منتصف الليل بتوقيت الرياض.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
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
        </EmptyContent>
      </Empty>
    </DailySurface>
  );
}
