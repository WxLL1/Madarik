"use client";

import { useId, useRef, useState } from "react";
import Link from "next/link";
import { RefreshCwIcon, TriangleAlertIcon, TrophyIcon } from "lucide-react";
import { cn } from "cn";

import { BidiText } from "@/components/bidi-text";
import { GuestSavePrompt } from "@/components/guest-save-prompt";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import type { LeaderboardGame } from "@/lib/api/leaderboards";
import {
  getLeaderboardFetchMessage,
  isRetryableLeaderboardFetchErrorCode,
  LeaderboardFetchError,
} from "@/lib/hooks/fetch-leaderboard";
import { useLeaderboard, useLeaderboardMe } from "@/lib/hooks/use-leaderboard";
import {
  formatLeaderboardMetric,
  GAME_LEADERBOARD_CONFIGS,
  resolveInitialLeaderboardCategory,
} from "@/lib/leaderboards/game-leaderboard";

interface LeaderboardPanelProps {
  readonly game: LeaderboardGame;
  /** Optional starting category tab (falls back to the game's first category). */
  readonly initialCategory?: string | null;
  readonly currentDisplayName?: string | null;
  readonly signedIn: boolean;
  /** Suppresses the guest prompt flash until auth session state settles. */
  readonly sessionPending?: boolean;
  readonly deferred?: boolean;
  /** Use "embedded" inside Dialogs so panel framing never nests inside modals. */
  readonly variant?: "card" | "embedded";
  /** Omit the panel heading/subtitle when rendered under DialogTitle/Description. */
  readonly showHeader?: boolean;
  /** Render the guest prompt + sign-in block (disable when shown once externally). */
  readonly showGuestPrompt?: boolean;
  /** Render the sign-in button under GuestSavePrompt (disable when adjacent). */
  readonly showSignInCta?: boolean;
  /** Override the ?next= target on the sign-in CTA (defaults to config.route). */
  readonly signInNext?: string;
  /** Semantic heading tag for the panel header (defaults to "h2"). */
  readonly headingAs?: "h2" | "h3" | "h4";
  readonly className?: string;
}

interface LeaderboardBodyProps {
  readonly game: LeaderboardGame;
  readonly category: string | null;
  readonly signedIn: boolean;
  readonly deferred: boolean;
  readonly variant: "card" | "embedded";
  readonly emptyMessage: string;
}

function getUnrankedPrompt(game: LeaderboardGame): string {
  switch (game) {
    case "speed_blitz":
      return "لم تسجّل نتيجة في التحدّي السريع هذا الأسبوع بعد.";
    case "weekly_xp":
      return "أنهِ أي تحدٍّ هذا الأسبوع لتظهر نقاطك في ترتيب الأسبوع.";
    case "xp":
      return "أنهِ أي تحدٍّ لتبدأ جمع نقاط الخبرة.";
  }
}

function LeaderboardBody({
  game,
  category,
  signedIn,
  deferred,
  variant,
  emptyMessage,
}: LeaderboardBodyProps) {
  const board = useLeaderboard(game, category, { enabled: !deferred });
  const leaderboardMe = useLeaderboardMe({ enabled: signedIn && !deferred });
  const errorCode = board.isError
    ? board.error instanceof LeaderboardFetchError
      ? board.error.code
      : ("INTERNAL_ERROR" as const)
    : null;
  const rows = board.data?.rows ?? [];
  const selfPosition = signedIn ? (leaderboardMe.data?.boards[game] ?? null) : null;
  const selfMetric =
    selfPosition !== null && selfPosition.selfValue !== null
      ? formatLeaderboardMetric(game, selfPosition.selfValue)
      : null;

  const isWaitingForData = (deferred && board.data === undefined) || board.isPending;

  const liveStatusMessage = isWaitingForData
    ? "جارٍ تحميل لوحة الصدارة"
    : errorCode !== null
      ? getLeaderboardFetchMessage(errorCode)
      : rows.length === 0
        ? emptyMessage
        : `تم عرض ${rows.length} نتائج في لوحة الصدارة.`;

  return (
    <div className="flex flex-col gap-2">
      <div className="sr-only" aria-live="polite">
        {liveStatusMessage}
      </div>

      {isWaitingForData ? (
        <div className="flex flex-col gap-2" aria-hidden="true">
          <Skeleton className="h-11 w-full rounded-lg" />
          <Skeleton className="h-11 w-full rounded-lg" />
          <Skeleton className="h-11 w-full rounded-lg" />
          <Skeleton className="h-11 w-full rounded-lg" />
        </div>
      ) : errorCode !== null ? (
        <div className="flex flex-col gap-2">
          <Alert variant="destructive">
            <TriangleAlertIcon aria-hidden="true" />
            <AlertTitle>{getLeaderboardFetchMessage(errorCode)}</AlertTitle>
          </Alert>
          {isRetryableLeaderboardFetchErrorCode(errorCode) && (
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="h-11 min-w-32 touch-manipulation self-start"
              disabled={board.isFetching}
              onClick={() => void board.refetch()}
            >
              {board.isFetching ? (
                <Spinner aria-hidden="true" data-icon="inline-start" />
              ) : (
                <RefreshCwIcon aria-hidden="true" data-icon="inline-start" />
              )}
              أعد المحاولة
            </Button>
          )}
        </div>
      ) : rows.length === 0 ? (
        <Empty className={cn("py-6", variant === "embedded" && "border")}>
          <EmptyHeader>
            <EmptyMedia className="mb-0 text-muted-foreground [&_svg]:size-5">
              <TrophyIcon aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle className="text-base font-semibold">لا نتائج بعد</EmptyTitle>
            <EmptyDescription>{emptyMessage}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ol
          className={cn(
            "flex flex-col divide-y divide-border/70",
            variant === "embedded"
              ? "overflow-hidden rounded-lg border bg-background"
              : "border-y border-border/70",
          )}
        >
          {rows.map((row, index) => {
            const rank = index + 1;
            const isSelf =
              signedIn &&
              selfPosition !== null &&
              selfPosition.isInTop20 &&
              selfPosition.selfRowIndex === index;
            const metric = formatLeaderboardMetric(game, row.value);

            return (
              <li
                key={`${rank}-${row.displayName}-${row.achievedAt}`}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 text-sm leading-relaxed",
                  isSelf
                    ? "bg-primary/10 text-foreground"
                    : variant === "embedded"
                      ? "bg-background"
                      : "bg-transparent",
                )}
              >
                <span className="w-7 shrink-0 text-center font-bold text-foreground">
                  <bdi className="tabular-nums">{rank}</bdi>
                </span>
                <span
                  dir="auto"
                  className={cn(
                    "min-w-0 flex-1 truncate text-foreground",
                    isSelf ? "font-semibold" : "font-medium",
                  )}
                >
                  {row.displayName}
                </span>
                {isSelf && (
                  <Badge variant="secondary" className="shrink-0">
                    أنت
                  </Badge>
                )}
                <span className="shrink-0 text-sm font-semibold text-foreground">
                  {metric.standaloneText !== null ? (
                    metric.standaloneText
                  ) : (
                    <>
                      {metric.prefix ? (
                        <span className="text-xs font-normal text-muted-foreground">
                          {metric.prefix}{" "}
                        </span>
                      ) : null}
                      {metric.numberText !== null ? (
                        <bdi className="tabular-nums">{metric.numberText}</bdi>
                      ) : null}
                      {metric.suffix ? (
                        <>
                          {" "}
                          <span className="text-xs font-normal text-muted-foreground">
                            {metric.suffix}
                          </span>
                        </>
                      ) : null}
                    </>
                  )}
                </span>
              </li>
            );
          })}
        </ol>
      )}

      {signedIn &&
      !isWaitingForData &&
      errorCode === null &&
      selfPosition !== null &&
      !selfPosition.isInTop20 ? (
        selfPosition.selfRank !== null && selfMetric !== null ? (
          <div className="mt-1 flex flex-col gap-1 rounded-lg border border-primary/25 bg-primary/8 px-3 py-2.5 text-xs leading-relaxed text-foreground">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">
                رتبتك:{" "}
                <bdi dir="ltr" className="tabular-nums font-bold text-primary">
                  #{selfPosition.selfRank}
                </bdi>{" "}
                من أصل <bdi className="tabular-nums">{selfPosition.totalPlayers}</bdi>
              </span>
              <span className="font-semibold">
                {selfMetric.standaloneText !== null ? (
                  selfMetric.standaloneText
                ) : (
                  <>
                    {selfMetric.prefix !== null ? `${selfMetric.prefix} ` : null}
                    {selfMetric.numberText !== null && (
                      <bdi className="tabular-nums">{selfMetric.numberText}</bdi>
                    )}
                    {selfMetric.suffix !== null ? ` ${selfMetric.suffix}` : null}
                  </>
                )}
              </span>
            </div>
            {selfPosition.gapToTop20 !== null ? (
              <p className="text-muted-foreground">
                تحتاج إلى{" "}
                <bdi className="tabular-nums font-semibold text-foreground">
                  {selfPosition.gapToTop20}
                </bdi>{" "}
                نقطة لدخول قائمة أفضل <bdi className="tabular-nums">20</bdi>.
              </p>
            ) : null}
          </div>
        ) : rows.length > 0 ? (
          <p className="mt-1 rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
            {getUnrankedPrompt(game)}
          </p>
        ) : null
      ) : null}
    </div>
  );
}

/**
 * DB-backed top-20 leaderboard view (PRD §5.11, docs/design.md): neutral
 * rows, rank distinction via ink weight and position (never medal hues),
 * soft indigo tint on the signed-in player's row, and ungated category tabs
 * for multi-tier games. Guests see the board with the pinned sign-in prompt.
 */
export function LeaderboardPanel({
  game,
  initialCategory,
  signedIn,
  sessionPending = false,
  deferred = false,
  variant = "card",
  showHeader = true,
  showGuestPrompt = true,
  showSignInCta = true,
  signInNext,
  headingAs = "h2",
  className,
}: LeaderboardPanelProps) {
  const config = GAME_LEADERBOARD_CONFIGS[game];
  const HeadingTag = headingAs;
  const baseId = useId();
  const categoryTabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(() =>
    resolveInitialLeaderboardCategory(game, initialCategory),
  );
  const categories = config.categories;
  const activeCategory =
    categories !== null
      ? (categories.find((option) => option.value === selectedCategory)?.value ??
        config.defaultCategory ??
        categories[0]?.value ??
        null)
      : null;

  const handleCategoryTabKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    if (categories === null || categories.length === 0) {
      return;
    }
    const count = categories.length;
    let nextIndex: number | null = null;
    if (event.key === "ArrowLeft") {
      nextIndex = (index + 1) % count;
    } else if (event.key === "ArrowRight") {
      nextIndex = (index - 1 + count) % count;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = count - 1;
    }
    if (nextIndex === null) {
      return;
    }
    event.preventDefault();
    const nextOption = categories[nextIndex];
    if (!nextOption) {
      return;
    }
    setSelectedCategory(nextOption.value);
    categoryTabRefs.current[nextIndex]?.focus();
  };

  return (
    <section
      aria-label={config.title}
      className={cn(
        "flex flex-col gap-3",
        variant === "card" && "rounded-xl border bg-card p-4",
        className,
      )}
    >
      {showHeader && (
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2">
            <HeadingTag className="text-base font-semibold leading-snug text-foreground">
              {config.title}
            </HeadingTag>
            {config.badgeLabel ? (
              <Badge variant="secondary" className="text-xs">
                {config.badgeLabel}
              </Badge>
            ) : null}
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            <BidiText segments={config.subtitleParts} />
          </p>
        </div>
      )}

      {categories !== null && activeCategory !== null ? (
        <div className="flex flex-col gap-2">
          <div
            role="tablist"
            aria-label="فئات لوحة الصدارة"
            className="flex w-full items-center gap-1 rounded-lg bg-muted p-1 text-muted-foreground"
          >
            {categories.map((option, index) => {
              const isSelected = option.value === activeCategory;
              return (
                <button
                  key={option.value}
                  ref={(node) => {
                    categoryTabRefs.current[index] = node;
                  }}
                  type="button"
                  role="tab"
                  id={`${baseId}-tab-${option.value}`}
                  aria-selected={isSelected}
                  aria-controls={`${baseId}-panel-${option.value}`}
                  tabIndex={isSelected ? 0 : -1}
                  onClick={() => setSelectedCategory(option.value)}
                  onKeyDown={(event) => handleCategoryTabKeyDown(event, index)}
                  className={cn(
                    "inline-flex min-h-11 flex-1 touch-manipulation items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap select-none outline-none motion-safe:transition-[background-color,color,box-shadow] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
                    isSelected
                      ? "bg-background text-foreground shadow-sm"
                      : "text-foreground/75 [@media(hover:hover)_and_(pointer:fine)]:hover:text-foreground",
                  )}
                >
                  {option.isBidi ? (
                    <bdi className="tabular-nums">{option.label}</bdi>
                  ) : (
                    option.label
                  )}
                </button>
              );
            })}
          </div>

          <div
            role="tabpanel"
            id={`${baseId}-panel-${activeCategory}`}
            aria-labelledby={`${baseId}-tab-${activeCategory}`}
            className="pt-1"
          >
            <LeaderboardBody
              game={game}
              category={activeCategory}
              signedIn={signedIn}
              deferred={deferred}
              variant={variant}
              emptyMessage={config.emptyMessage}
            />
          </div>
        </div>
      ) : (
        <LeaderboardBody
          game={game}
          category={null}
          signedIn={signedIn}
          deferred={deferred}
          variant={variant}
          emptyMessage={config.emptyMessage}
        />
      )}

      {showGuestPrompt ? (
        sessionPending ? (
          <div className="flex flex-col gap-2 pt-1" aria-hidden="true">
            <Skeleton className="h-5 w-64" />
            {showSignInCta && <Skeleton className="h-11 w-36" />}
          </div>
        ) : !signedIn ? (
          <div className="flex flex-col gap-2 pt-1">
            <GuestSavePrompt />
            {showSignInCta && (
              <Button
                asChild
                variant="outline"
                size="lg"
                className="h-11 touch-manipulation self-start"
              >
                <Link
                  href={`/signin?next=${signInNext ?? config.route}`}
                  prefetch={false}
                >
                  تسجيل الدخول
                </Link>
              </Button>
            )}
          </div>
        ) : null
      ) : null}
    </section>
  );
}
