"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  CheckCircle2Icon,
  Link2Icon,
  ListFilterIcon,
  SearchIcon,
  ShuffleIcon,
  XIcon,
} from "lucide-react";
import { cn } from "cn";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { LogicCatalogItem } from "@/lib/api/logic";
import { LOGIC_XP_REWARD, type LogicGridSize } from "@/lib/game/logic-grid-core";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import { fetchLogicNext } from "@/lib/logic/fetch-logic-next";
import {
  computeLogicCatalogProgress,
  filterLogicCatalog,
  groupLogicCatalogBySize,
  LOGIC_PICKER_PAGE_SIZE,
  normalizeLogicSearchText,
  paginateLogicCatalog,
  type LogicSolvedFilter,
} from "@/lib/logic/logic-catalog-filter";
import { buildLogicNextQueryKey } from "@/lib/logic/use-logic-next";

interface LogicPuzzlePickerProps {
  readonly activePuzzleId: number;
  readonly activePuzzleTitle: string;
  readonly activeSizeFilter: LogicGridSize | null;
  readonly catalog: readonly LogicCatalogItem[];
  readonly signedIn: boolean;
  readonly disabled?: boolean;
  readonly onSelectSizeFilter: (size: LogicGridSize | null) => void;
  readonly onSelectPuzzle: (item: LogicCatalogItem) => void;
  readonly onPickRandom: () => void;
}

const SIZE_FILTER_OPTIONS: readonly {
  readonly value: LogicGridSize | null;
  readonly label: string;
  readonly ariaLabel: string;
}[] = [
  { value: null, label: "الكل", ariaLabel: "الكل — عرض كل الأحجام" },
  { value: 3, label: "3×3", ariaLabel: "3×3 — ألغاز 3 فئات" },
  { value: 4, label: "4×4", ariaLabel: "4×4 — ألغاز 4 فئات" },
];

const SOLVED_FILTER_OPTIONS: readonly {
  readonly value: LogicSolvedFilter;
  readonly label: string;
}[] = [
  { value: "all", label: "الكل" },
  { value: "unsolved", label: "غير المحلولة فقط" },
];

function LogicPuzzleRow({
  item,
  isCurrent,
  signedIn,
  onSelect,
  onPrefetch,
  onOpenDetail,
}: {
  readonly item: LogicCatalogItem;
  readonly isCurrent: boolean;
  readonly signedIn: boolean;
  readonly onSelect: (item: LogicCatalogItem) => void;
  readonly onPrefetch: (item: LogicCatalogItem) => void;
  readonly onOpenDetail: () => void;
}) {
  const xpReward = LOGIC_XP_REWARD[item.size];
  const showSolvedBadge = signedIn && item.solved;

  return (
    <div
      className={cn(
        "flex min-h-11 w-full min-w-0 items-center gap-1 rounded-lg border p-1",
        isCurrent ? "border-primary bg-primary/10" : "bg-card",
      )}
    >
      <button
        type="button"
        aria-current={isCurrent ? "true" : undefined}
        onClick={() => onSelect(item)}
        onMouseEnter={() => onPrefetch(item)}
        onFocus={() => onPrefetch(item)}
        className="flex min-h-11 min-w-0 flex-1 items-center justify-between gap-2.5 rounded-md px-2.5 py-1.5 text-start outline-none motion-safe:transition-colors hover:bg-muted/50 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="wrap-break-word text-sm leading-relaxed font-semibold text-foreground">
            {item.title}
          </span>
          <span className="text-xs leading-relaxed text-muted-foreground">
            <bdi className="tabular-nums">
              {item.size}×{item.size}
            </bdi>{" "}
            — <bdi className="tabular-nums">{xpReward}</bdi> نقطة خبرة
          </span>
        </div>

        {(showSolvedBadge || isCurrent) && (
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
            {showSolvedBadge && (
              <Badge variant="secondary" className="gap-1">
                <CheckCircle2Icon aria-hidden="true" />
                تم حلّه
              </Badge>
            )}
            {isCurrent && <Badge variant="default">الحالي</Badge>}
          </div>
        )}
      </button>

      <Link
        href={`/logic-grid/${item.id}`}
        prefetch={false}
        onClick={onOpenDetail}
        aria-label={`فتح صفحة لغز ${item.title}`}
        title={`فتح صفحة لغز ${item.title}`}
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-offset-2 motion-safe:transition-colors hover:bg-muted/70 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
      >
        <Link2Icon className="size-4" aria-hidden="true" />
      </Link>
    </div>
  );
}

/**
 * Size filter + catalog picker dialog for /logic-grid (PRD §5.13). Lets
 * players switch between 3×3 and 4×4 pools, search by normalized Arabic title,
 * filter unsolved puzzles (when signed in) with progress tracking, paginate long
 * lists, or pick another unsolved puzzle.
 */
export function LogicPuzzlePicker({
  activePuzzleId,
  activePuzzleTitle,
  activeSizeFilter,
  catalog,
  signedIn,
  disabled = false,
  onSelectSizeFilter,
  onSelectPuzzle,
  onPickRandom,
}: LogicPuzzlePickerProps) {
  const searchInputId = useId();
  const queryClient = useQueryClient();
  const { user } = useMadarikSession();
  const userId = user?.id ?? null;
  const [open, setOpen] = useState(false);
  const [dialogSize, setDialogSize] = useState<LogicGridSize | null>(activeSizeFilter);
  const [solvedFilter, setSolvedFilter] = useState<LogicSolvedFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(LOGIC_PICKER_PAGE_SIZE);

  const normalizedQuery = open ? normalizeLogicSearchText(searchQuery) : "";
  const progress = useMemo(
    () =>
      open
        ? computeLogicCatalogProgress(catalog, dialogSize)
        : { solved: 0, total: 0, percent: 0 },
    [open, catalog, dialogSize],
  );
  const filteredCatalog = useMemo(
    () =>
      open
        ? filterLogicCatalog(catalog, {
            size: dialogSize,
            solvedFilter,
            signedIn,
            query: searchQuery,
          })
        : [],
    [open, catalog, dialogSize, solvedFilter, signedIn, searchQuery],
  );
  const paginated = useMemo(
    () => paginateLogicCatalog(filteredCatalog, visibleCount),
    [filteredCatalog, visibleCount],
  );
  const groupedCatalog = useMemo(
    () => (dialogSize === null ? groupLogicCatalogBySize(paginated.items) : null),
    [dialogSize, paginated.items],
  );

  const prefetchTimerRef = useRef<number | null>(null);

  const cancelPendingPrefetch = () => {
    if (prefetchTimerRef.current !== null) {
      window.clearTimeout(prefetchTimerRef.current);
      prefetchTimerRef.current = null;
    }
  };

  useEffect(() => cancelPendingPrefetch, []);

  const prefetchPuzzle = (item: LogicCatalogItem) => {
    cancelPendingPrefetch();
    prefetchTimerRef.current = window.setTimeout(() => {
      prefetchTimerRef.current = null;
      void queryClient.prefetchQuery({
        queryKey: buildLogicNextQueryKey({
          userId,
          size: null,
          puzzleId: item.id,
          round: 0,
        }),
        queryFn: () => fetchLogicNext({ size: null, puzzleId: item.id }),
        staleTime: Infinity,
      });
    }, 150);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    cancelPendingPrefetch();
    if (nextOpen) {
      setDialogSize(activeSizeFilter);
      setSolvedFilter("all");
      setSearchQuery("");
      setVisibleCount(LOGIC_PICKER_PAGE_SIZE);
    }
    setOpen(nextOpen);
  };

  const handleSelectPuzzle = (item: LogicCatalogItem) => {
    cancelPendingPrefetch();
    setOpen(false);
    onSelectPuzzle(item);
  };

  const resetFilters = () => {
    setSearchQuery("");
    setSolvedFilter("all");
    setVisibleCount(LOGIC_PICKER_PAGE_SIZE);
  };

  const onlyUnsolvedExhausted =
    signedIn && solvedFilter === "unsolved" && normalizedQuery.length === 0;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div
          role="group"
          aria-label="تصفية حجم اللغز"
          className="grid grid-cols-3 gap-1.5 sm:min-w-52 sm:flex-1"
        >
          {SIZE_FILTER_OPTIONS.map((option) => {
            const isSelected = activeSizeFilter === option.value;
            return (
              <Button
                key={option.label}
                type="button"
                variant={isSelected ? "default" : "outline"}
                size="lg"
                disabled={disabled}
                aria-pressed={isSelected}
                aria-label={option.ariaLabel}
                onClick={() => onSelectSizeFilter(option.value)}
                className="h-11 min-w-0 px-2"
              >
                {option.value === null ? (
                  option.label
                ) : (
                  <bdi className="tabular-nums">{option.label}</bdi>
                )}
              </Button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <Dialog open={open} onOpenChange={handleOpenChange}>
            <DialogTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="lg"
                disabled={disabled || catalog.length === 0}
                className="h-11 flex-1 sm:flex-initial"
              >
                <ListFilterIcon data-icon="inline-start" aria-hidden="true" />
                اختر لغزًا
              </Button>
            </DialogTrigger>
            <DialogContent
              showCloseButton={false}
              className="flex max-h-[88dvh] flex-col gap-3 overflow-hidden sm:max-w-lg"
            >
              <DialogHeader className="shrink-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-col gap-1">
                    <DialogTitle>اختيار لغز منطقي</DialogTitle>
                    <DialogDescription className="leading-relaxed">
                      اختر أي لغز من القائمة للبدء فورًا، مع عرض نقاط الخبرة لكل حجم.
                    </DialogDescription>
                  </div>
                  <DialogClose asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="إغلاق"
                      className="h-11 w-11 shrink-0"
                    >
                      <XIcon aria-hidden="true" />
                    </Button>
                  </DialogClose>
                </div>
              </DialogHeader>

              {signedIn && progress.total > 0 && (
                <div className="flex shrink-0 flex-col gap-1.5 rounded-lg border bg-muted/40 px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs leading-relaxed">
                    <span className="font-medium text-foreground">
                      حللت <bdi className="tabular-nums">{progress.solved}</bdi> من{" "}
                      <bdi className="tabular-nums">{progress.total}</bdi>
                    </span>
                    <span className="text-muted-foreground">
                      <bdi className="tabular-nums">{progress.percent}%</bdi>
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label="تقدّم حل الألغاز"
                    aria-valuemin={0}
                    aria-valuemax={progress.total}
                    aria-valuenow={progress.solved}
                    className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
                  >
                    <div
                      className="h-full rounded-full bg-primary motion-safe:transition-[width] motion-safe:duration-200"
                      style={{ width: `${progress.percent}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex shrink-0 flex-col gap-2">
                <div className="relative flex items-center">
                  <label htmlFor={searchInputId} className="sr-only">
                    ابحث عن لغز بالعنوان
                  </label>
                  <SearchIcon
                    aria-hidden="true"
                    className="pointer-events-none absolute start-3 size-4 text-muted-foreground"
                  />
                  <Input
                    id={searchInputId}
                    type="text"
                    inputMode="search"
                    value={searchQuery}
                    onChange={(event) => {
                      setSearchQuery(event.target.value);
                      setVisibleCount(LOGIC_PICKER_PAGE_SIZE);
                    }}
                    placeholder="ابحث بعنوان اللغز…"
                    className="h-11 ps-9 pe-11 text-base md:text-sm"
                  />
                  {searchQuery.length > 0 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="مسح البحث"
                      onClick={() => {
                        setSearchQuery("");
                        setVisibleCount(LOGIC_PICKER_PAGE_SIZE);
                      }}
                      className="absolute end-0 h-11 w-11 text-muted-foreground hover:text-foreground"
                    >
                      <XIcon aria-hidden="true" />
                    </Button>
                  )}
                </div>

                <div
                  role="group"
                  aria-label="تصفية قائمة الألغاز"
                  className="grid grid-cols-3 gap-1.5"
                >
                  {SIZE_FILTER_OPTIONS.map((option) => {
                    const isSelected = dialogSize === option.value;
                    return (
                      <Button
                        key={`dialog-${option.label}`}
                        type="button"
                        variant={isSelected ? "default" : "outline"}
                        size="lg"
                        aria-pressed={isSelected}
                        aria-label={option.ariaLabel}
                        onClick={() => {
                          setDialogSize(option.value);
                          setVisibleCount(LOGIC_PICKER_PAGE_SIZE);
                        }}
                        className="h-11 min-w-0 px-2"
                      >
                        {option.value === null ? (
                          option.label
                        ) : (
                          <bdi className="tabular-nums">{option.label}</bdi>
                        )}
                      </Button>
                    );
                  })}
                </div>

                {signedIn && (
                  <div
                    role="group"
                    aria-label="تصفية الألغاز حسب حالة الحل"
                    className="grid grid-cols-2 gap-1.5"
                  >
                    {SOLVED_FILTER_OPTIONS.map((option) => {
                      const isSelected = solvedFilter === option.value;
                      return (
                        <Button
                          key={option.value}
                          type="button"
                          variant={isSelected ? "default" : "outline"}
                          size="lg"
                          aria-pressed={isSelected}
                          onClick={() => {
                            setSolvedFilter(option.value);
                            setVisibleCount(LOGIC_PICKER_PAGE_SIZE);
                          }}
                          className="h-11 min-w-0 px-2 text-xs sm:text-sm"
                        >
                          {option.label}
                        </Button>
                      );
                    })}
                  </div>
                )}
              </div>

              <p
                role="status"
                aria-live="polite"
                className="shrink-0 text-xs leading-relaxed text-muted-foreground"
              >
                {filteredCatalog.length === 0 ? (
                  "لا توجد نتائج مطابقة للتصفية الحالية."
                ) : (
                  <>
                    عرض <bdi className="tabular-nums">{paginated.items.length}</bdi> من
                    أصل <bdi className="tabular-nums">{paginated.totalCount}</bdi>
                  </>
                )}
              </p>

              <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pe-1">
                {filteredCatalog.length === 0 ? (
                  <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed px-4 py-6 text-center">
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {onlyUnsolvedExhausted
                        ? "أتممت حلّ جميع الألغاز ضمن هذا النطاق."
                        : "لا توجد ألغاز مطابقة لبحثك."}
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="lg"
                      onClick={resetFilters}
                      className="h-11 px-4"
                    >
                      {onlyUnsolvedExhausted ? "عرض كل الألغاز" : "إعادة ضبط التصفية"}
                    </Button>
                  </div>
                ) : groupedCatalog !== null ? (
                  groupedCatalog.map((group) => (
                    <div
                      key={group.size}
                      className="mt-2 flex flex-col gap-1.5 first:mt-0"
                    >
                      <h3 className="text-xs leading-snug font-semibold text-muted-foreground">
                        ألغاز{" "}
                        <bdi className="tabular-nums">
                          {group.size}×{group.size}
                        </bdi>
                      </h3>
                      <div className="flex flex-col gap-2">
                        {group.items.map((item) => (
                          <LogicPuzzleRow
                            key={item.id}
                            item={item}
                            isCurrent={item.id === activePuzzleId}
                            signedIn={signedIn}
                            onSelect={handleSelectPuzzle}
                            onPrefetch={prefetchPuzzle}
                            onOpenDetail={() => setOpen(false)}
                          />
                        ))}
                      </div>
                    </div>
                  ))
                ) : (
                  paginated.items.map((item) => (
                    <LogicPuzzleRow
                      key={item.id}
                      item={item}
                      isCurrent={item.id === activePuzzleId}
                      signedIn={signedIn}
                      onSelect={handleSelectPuzzle}
                      onPrefetch={prefetchPuzzle}
                      onOpenDetail={() => setOpen(false)}
                    />
                  ))
                )}

                {paginated.hasMore && (
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={() =>
                      setVisibleCount((current) => current + LOGIC_PICKER_PAGE_SIZE)
                    }
                    className="h-11 w-full shrink-0"
                  >
                    عرض المزيد (متبقٍ{" "}
                    <bdi className="tabular-nums">{paginated.remainingCount}</bdi>)
                  </Button>
                )}
              </div>

              <DialogFooter className="shrink-0">
                <Button
                  type="button"
                  size="lg"
                  className="h-11"
                  onClick={() => {
                    setOpen(false);
                    onPickRandom();
                  }}
                >
                  <ShuffleIcon data-icon="inline-start" aria-hidden="true" />
                  لغز آخر عشوائي
                </Button>
                <DialogClose asChild>
                  <Button type="button" variant="outline" size="lg" className="h-11">
                    إغلاق
                  </Button>
                </DialogClose>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={disabled}
            onClick={onPickRandom}
            aria-label={`لغز آخر غير ${activePuzzleTitle}`}
            className="h-11 flex-1 sm:flex-initial"
          >
            <ShuffleIcon data-icon="inline-start" aria-hidden="true" />
            لغز آخر
          </Button>
        </div>
      </div>
    </div>
  );
}
