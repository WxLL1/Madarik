"use client";

import Link from "next/link";
import { LayersIcon, RefreshCwIcon, TriangleAlertIcon } from "lucide-react";
import { cn } from "cn";

import { Alert, AlertTitle } from "@/components/ui/alert";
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
import {
  getWordConnectionsFetchMessage,
  type WordConnectionsFetchError,
} from "@/lib/word-connections/fetch-word-connections-next";

export function WordConnectionsSurface({
  children,
  wide = false,
  className,
  ...props
}: React.ComponentProps<"section"> & { readonly wide?: boolean }) {
  return (
    <section
      className={cn(
        "mx-auto flex w-full flex-1 flex-col justify-start gap-4 px-4 py-5 sm:justify-center sm:gap-6 sm:py-8",
        wide ? "max-w-md lg:max-w-5xl" : "max-w-md lg:max-w-xl",
        className,
      )}
      {...props}
    >
      {children}
    </section>
  );
}

export function WordConnectionsLoadingState() {
  return (
    <WordConnectionsSurface wide aria-busy="true" aria-label="الربط اللغوي">
      <div className="flex items-baseline justify-between gap-2">
        <h1 className="text-2xl font-bold leading-snug">الربط اللغوي</h1>
        <Skeleton className="h-6 w-24 rounded-4xl" />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,19rem)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <div className="flex flex-col gap-3">
          <p className="text-sm leading-relaxed text-muted-foreground">
            صنّف الكلمات إلى أربع مجموعات خفية، لكل مجموعة أربع كلمات.
          </p>
          <Skeleton className="h-10 w-full rounded-lg" aria-hidden="true" />
        </div>
        <div className="grid grid-cols-4 gap-2">
          {Array.from({ length: 16 }, (_, index) => (
            <Skeleton key={index} className="h-19 w-full rounded-lg" />
          ))}
        </div>
      </div>
    </WordConnectionsSurface>
  );
}

export function WordConnectionsErrorState({
  fetchError,
  isFetching,
  onRetry,
}: {
  readonly fetchError: WordConnectionsFetchError;
  readonly isFetching: boolean;
  readonly onRetry: () => void;
}) {
  if (fetchError.code === "PUZZLE_UNAVAILABLE") {
    return (
      <WordConnectionsSurface aria-label="الربط اللغوي">
        <h1 className="text-2xl font-bold leading-snug">الربط اللغوي</h1>
        <Empty className="flex-1 border">
          <EmptyHeader>
            <EmptyMedia variant="icon" className="size-12">
              <LayersIcon aria-hidden="true" className="size-6" />
            </EmptyMedia>
            <EmptyTitle className="text-base font-semibold">
              لا توجد ألغاز متاحة حاليًا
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
      </WordConnectionsSurface>
    );
  }

  return (
    <WordConnectionsSurface aria-label="الربط اللغوي">
      <h1 className="text-2xl font-bold leading-snug">الربط اللغوي</h1>
      <Alert variant="destructive">
        <TriangleAlertIcon aria-hidden="true" />
        <AlertTitle>{getWordConnectionsFetchMessage(fetchError.code)}</AlertTitle>
      </Alert>
      <Button
        size="lg"
        className="h-11 min-w-32 self-start"
        onClick={onRetry}
        disabled={isFetching}
      >
        أعد المحاولة
      </Button>
    </WordConnectionsSurface>
  );
}
