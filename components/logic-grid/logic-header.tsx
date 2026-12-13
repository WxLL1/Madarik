"use client";

import Link from "next/link";
import { PuzzleIcon, RefreshCwIcon, TriangleAlertIcon } from "lucide-react";

import { HowToPlayDialog } from "@/components/how-to-play-dialog";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import type { LogicGridSize } from "@/lib/game/logic-grid-core";
import {
  getLogicFetchMessage,
  type LogicFetchError,
} from "@/lib/logic/fetch-logic-next";
import { LogicSurface } from "./logic-surface";

export function LogicHeader({
  title,
  size,
  headingAs = "h1",
  showGuide = true,
}: {
  readonly title?: string;
  readonly size?: LogicGridSize;
  readonly headingAs?: "h1" | "h2";
  readonly showGuide?: boolean;
}) {
  const Heading = headingAs;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Heading className="text-2xl font-bold leading-snug">
            الألغاز المنطقية
          </Heading>
          {size !== undefined && (
            <Badge variant="secondary" className="tabular-nums">
              <bdi>
                {size}×{size}
              </bdi>
            </Badge>
          )}
        </div>
        {showGuide && <HowToPlayDialog game="logic_grid" />}
      </div>
      {title !== undefined ? (
        <p className="text-sm font-medium leading-relaxed text-foreground">
          {title} — استنتج الارتباط الصحيح بين كل فئة والأخرى.
        </p>
      ) : (
        <p className="text-sm leading-relaxed text-muted-foreground">
          اربط عناصر كل فئة بالاستدلال من المعطيات دون تعارض.
        </p>
      )}
    </div>
  );
}

export function LogicLoadingBody() {
  return (
    <>
      <div className="grid grid-cols-3 gap-2 sm:max-w-sm" aria-hidden="true">
        <Skeleton className="h-11 rounded-lg" />
        <Skeleton className="h-11 rounded-lg" />
        <Skeleton className="h-11 rounded-lg" />
      </div>
      <div
        className="grid min-h-80 grid-cols-1 gap-5 lg:min-h-[42rem] lg:grid-cols-[minmax(0,21rem)_minmax(0,1fr)] lg:items-start lg:gap-6"
        aria-hidden="true"
      >
        <Skeleton className="h-72 w-full rounded-xl" />
        <div className="flex flex-col gap-4">
          <Skeleton className="h-80 w-full rounded-xl" />
          <Skeleton className="h-80 w-full rounded-xl" />
          <Skeleton className="h-80 w-full rounded-xl" />
        </div>
      </div>
      <p className="sr-only">جارٍ تحميل اللغز المنطقي…</p>
    </>
  );
}

export function LogicErrorState({
  fetchError,
  hideHeading,
  selectedPuzzleId,
  isFetching,
  onRetry,
  onPickRandom,
}: {
  readonly fetchError: LogicFetchError;
  readonly hideHeading: boolean;
  readonly selectedPuzzleId: number | null;
  readonly isFetching: boolean;
  readonly onRetry: () => void;
  readonly onPickRandom: () => void;
}) {
  if (fetchError.code === "PUZZLE_UNAVAILABLE") {
    return (
      <LogicSurface aria-label="الألغاز المنطقية">
        {!hideHeading && <LogicHeader />}
        <Empty className="flex-1 border">
          <EmptyHeader>
            <EmptyMedia variant="icon" className="size-12">
              <PuzzleIcon aria-hidden="true" className="size-6" />
            </EmptyMedia>
            <EmptyTitle className="text-base font-semibold">
              لا توجد ألغاز منطقية متاحة حاليًا
            </EmptyTitle>
            <EmptyDescription>
              حاول تحديث الصفحة أو العودة لاحقًا للتمرين.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <div className="flex flex-wrap justify-center gap-2">
              <Button
                size="lg"
                className="h-11 min-w-32"
                onClick={onRetry}
                disabled={isFetching}
              >
                {isFetching ? (
                  <Spinner aria-hidden="true" data-icon="inline-start" />
                ) : (
                  <RefreshCwIcon data-icon="inline-start" aria-hidden="true" />
                )}
                أعد المحاولة
              </Button>
              <Button asChild variant="outline" size="lg" className="h-11 min-w-32">
                <Link href="/">الصفحة الرئيسية</Link>
              </Button>
            </div>
          </EmptyContent>
        </Empty>
      </LogicSurface>
    );
  }

  return (
    <LogicSurface aria-label="الألغاز المنطقية">
      {!hideHeading && <LogicHeader />}
      <Alert variant="destructive">
        <TriangleAlertIcon aria-hidden="true" />
        <AlertTitle>{getLogicFetchMessage(fetchError.code)}</AlertTitle>
      </Alert>
      <div className="flex flex-wrap gap-2">
        {selectedPuzzleId !== null && (
          <Button size="lg" className="h-11 min-w-32" onClick={onPickRandom}>
            عرض لغز متاح
          </Button>
        )}
        <Button
          variant={selectedPuzzleId !== null ? "outline" : "default"}
          size="lg"
          className="h-11 min-w-32"
          onClick={onRetry}
          disabled={isFetching}
        >
          {isFetching ? (
            <Spinner aria-hidden="true" data-icon="inline-start" />
          ) : (
            <RefreshCwIcon data-icon="inline-start" aria-hidden="true" />
          )}
          أعد المحاولة
        </Button>
      </div>
    </LogicSurface>
  );
}
