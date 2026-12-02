"use client";

import { AwardIcon, LogOutIcon, UserRoundIcon } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import {
  formatRankProgressDisplay,
  resolveProfileIdentity,
} from "@/lib/home/profile-strip";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import { useMe } from "@/lib/hooks/use-me";
import { useSignOut } from "@/lib/hooks/use-sign-out";

/**
 * The header account menu (P1.5, polished P8.2).
 * - Guest: دخول / إنشاء حساب with ≥ 44px touch targets sized cleanly for 320px+.
 * - Signed-in: avatar trigger (plus current rank label on sm+) opening a
 *   dropdown with identity, rank + XP progress toward the next rank (PRD §5.8),
 *   /profile navigation, and error-safe sign-out.
 */
export function AccountMenu() {
  const { user, isPending } = useMadarikSession();
  const me = useMe();
  const { signingOut, error: signOutError, clearError, signOut } = useSignOut();

  // Reserve the trigger's 44px box during the session fetch: no layout shift,
  // no guest flash before the real state arrives.
  if (isPending) {
    return <Skeleton className="size-11 rounded-full" aria-hidden="true" />;
  }

  if (!user) {
    return (
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          asChild
          className="h-11 min-w-11 px-2 text-xs sm:px-3 sm:text-sm"
        >
          <Link href="/signin" prefetch={false}>
            دخول
          </Link>
        </Button>
        <Button asChild className="h-11 min-w-11 px-2 text-xs sm:px-3 sm:text-sm">
          <Link href="/signup" prefetch={false}>
            إنشاء حساب
          </Link>
        </Button>
      </div>
    );
  }

  const identity = resolveProfileIdentity(me.data?.profile.displayName, user.name);
  const rankDisplay =
    me.data !== undefined
      ? formatRankProgressDisplay(me.data.rank, me.data.xp.total)
      : null;

  return (
    <DropdownMenu
      modal={false}
      onOpenChange={(open) => {
        if (!open) {
          clearError();
        }
      }}
    >
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-full px-1.5 outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 aria-expanded:ring-3 aria-expanded:ring-ring/50 sm:pe-2.5"
          aria-label={
            rankDisplay !== null
              ? `قائمة الحساب — الرتبة: ${rankDisplay.name}`
              : "قائمة الحساب"
          }
        >
          <span
            aria-hidden="true"
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground"
          >
            {identity.initial || <UserRoundIcon className="size-4" />}
          </span>
          {rankDisplay !== null && (
            <span className="hidden text-xs font-medium leading-relaxed text-foreground sm:inline">
              {rankDisplay.name}
            </span>
          )}
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex flex-col gap-2 px-2 py-2">
            <div className="flex flex-col gap-0.5">
              <span className="truncate text-sm font-semibold leading-relaxed text-foreground">
                {identity.displayName}
              </span>
              <span className="truncate text-xs font-normal leading-relaxed text-muted-foreground">
                <bdi>{user.email}</bdi>
              </span>
            </div>

            {me.isPending ? (
              <Skeleton className="h-9 w-full rounded-md" aria-hidden="true" />
            ) : rankDisplay !== null ? (
              <div className="flex flex-col gap-1.5 rounded-md bg-muted/50 px-2.5 py-2">
                <div className="flex items-center justify-between gap-2 text-xs leading-relaxed">
                  <span className="inline-flex items-center gap-1 font-medium text-foreground">
                    <AwardIcon className="size-3.5 text-primary" aria-hidden="true" />
                    الرتبة: {rankDisplay.name}
                  </span>
                  <span className="font-medium text-foreground">
                    <bdi className="tabular-nums">{rankDisplay.currentXpText}</bdi> نقطة
                  </span>
                </div>

                <div
                  role="progressbar"
                  aria-label="التقدّم نحو الرتبة التالية"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={rankDisplay.percent}
                  className="h-1.5 w-full overflow-hidden rounded-full bg-secondary"
                >
                  <div
                    className="h-full rounded-full bg-primary motion-safe:transition-[width]"
                    style={{ width: `${rankDisplay.percent}%` }}
                  />
                </div>

                {rankDisplay.isMaxRank ? (
                  <p className="text-xs font-normal leading-relaxed text-muted-foreground">
                    أعلى رتبة —{" "}
                    <bdi className="tabular-nums">{rankDisplay.currentXpText}</bdi> نقطة
                    خبرة
                  </p>
                ) : (
                  <p className="text-xs font-normal leading-relaxed text-muted-foreground">
                    <bdi className="tabular-nums">{rankDisplay.currentXpText}</bdi> /{" "}
                    <bdi className="tabular-nums">{rankDisplay.targetXpText}</bdi> نقطة
                    حتى رتبة {rankDisplay.nextRankName}
                  </p>
                )}
              </div>
            ) : null}
          </DropdownMenuLabel>
        </DropdownMenuGroup>

        <DropdownMenuSeparator />

        <DropdownMenuGroup>
          <DropdownMenuItem asChild className="min-h-11">
            <Link href="/profile" prefetch={false}>
              <UserRoundIcon aria-hidden="true" />
              الملف الشخصي
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem
            className="min-h-11"
            disabled={signingOut}
            onSelect={(event) => {
              event.preventDefault();
              void signOut();
            }}
          >
            {signingOut ? (
              <Spinner aria-hidden="true" />
            ) : (
              <LogOutIcon aria-hidden="true" />
            )}
            {signingOut ? "جارٍ تسجيل الخروج…" : "تسجيل الخروج"}
          </DropdownMenuItem>
        </DropdownMenuGroup>

        {signOutError !== null && (
          <p
            role="alert"
            className="px-2 py-1.5 text-xs leading-relaxed text-destructive"
          >
            {signOutError}
          </p>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
