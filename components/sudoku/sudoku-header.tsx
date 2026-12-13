"use client";

import Link from "next/link";
import { Grid3X3Icon, RefreshCwIcon, TriangleAlertIcon } from "lucide-react";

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
import type { SudokuSize } from "@/lib/game/sudoku-core";
import {
  getSudokuFetchMessage,
  type SudokuFetchError,
} from "@/lib/sudoku/fetch-sudoku-next";
import { SudokuSurface } from "./sudoku-surface";

export function SudokuHeader({
  size,
  showNewPuzzle = false,
  onNewPuzzle,
  newPuzzleDisabled = false,
  newPuzzlePending = false,
}: {
  readonly size: SudokuSize;
  readonly showNewPuzzle?: boolean;
  readonly onNewPuzzle?: () => void;
  readonly newPuzzleDisabled?: boolean;
  readonly newPuzzlePending?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold leading-snug">سودوكو</h1>
          <Badge variant="secondary" className="tabular-nums">
            <bdi>
              {size}×{size}
            </bdi>
          </Badge>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <HowToPlayDialog game="sudoku" />
          {(showNewPuzzle || onNewPuzzle !== undefined) && (
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={newPuzzleDisabled || onNewPuzzle === undefined}
              onClick={onNewPuzzle}
              className="h-11 shrink-0 px-3"
            >
              {newPuzzlePending ? (
                <Spinner data-icon="inline-start" aria-hidden="true" />
              ) : (
                <RefreshCwIcon data-icon="inline-start" aria-hidden="true" />
              )}
              لغز جديد
            </Button>
          )}
        </div>
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground">
        املأ كل صف وعمود ومنطقة بالأرقام دون تكرار.
      </p>
    </div>
  );
}

export function SudokuLoadingBody({ size }: { readonly size: SudokuSize }) {
  const keypadColsClass =
    size === 4
      ? "grid-cols-4"
      : size === 6
        ? "grid-cols-3 sm:grid-cols-6"
        : "grid-cols-5";
  const skeletonCount = size === 9 ? 10 : size;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-start lg:gap-8">
      <Skeleton className="aspect-square w-full rounded-lg" aria-hidden="true" />
      <div className="flex flex-col gap-4" aria-hidden="true">
        <div className="grid grid-cols-3 gap-2">
          <Skeleton className="h-11 rounded-lg" />
          <Skeleton className="h-11 rounded-lg" />
          <Skeleton className="h-11 rounded-lg" />
        </div>
        <div className={`grid ${keypadColsClass} gap-2`}>
          {Array.from({ length: skeletonCount }, (_, index) => (
            <Skeleton key={index} className="h-11 rounded-lg" />
          ))}
        </div>
        <Skeleton className="h-11 w-full rounded-lg" />
      </div>
      <p className="sr-only">جارٍ تحميل لغز سودوكو…</p>
    </div>
  );
}

export function SudokuErrorState({
  fetchError,
  selectedSize,
  isFetching,
  onSelectSize4,
  onRetry,
}: {
  readonly fetchError: SudokuFetchError;
  readonly selectedSize: SudokuSize;
  readonly isFetching: boolean;
  readonly onSelectSize4: () => void;
  readonly onRetry: () => void;
}) {
  if (fetchError.code === "PUZZLE_UNAVAILABLE") {
    return (
      <SudokuSurface aria-label="سودوكو">
        <SudokuHeader size={selectedSize} />
        <Empty className="flex-1 border">
          <EmptyHeader>
            <EmptyMedia variant="icon" className="size-12">
              <Grid3X3Icon aria-hidden="true" className="size-6" />
            </EmptyMedia>
            <EmptyTitle className="text-base font-semibold">
              لا توجد ألغاز سودوكو متاحة حاليًا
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
      </SudokuSurface>
    );
  }

  return (
    <SudokuSurface aria-label="سودوكو">
      <SudokuHeader size={selectedSize} />
      <Alert variant="destructive">
        <TriangleAlertIcon aria-hidden="true" />
        <AlertTitle>
          {getSudokuFetchMessage(fetchError.code, fetchError.remainingToNext)}
        </AlertTitle>
      </Alert>
      <div className="flex flex-wrap gap-2">
        {fetchError.code === "ADAPTIVE_LOCKED" && selectedSize !== 4 && (
          <Button size="lg" className="h-11 min-w-32" onClick={onSelectSize4}>
            العودة إلى <bdi className="tabular-nums">4×4</bdi>
          </Button>
        )}
        <Button
          variant={fetchError.code === "ADAPTIVE_LOCKED" ? "outline" : "default"}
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
    </SudokuSurface>
  );
}
