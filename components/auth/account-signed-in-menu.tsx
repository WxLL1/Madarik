"use client";

import { useState } from "react";
import { AwardIcon, LogOutIcon, UserRoundIcon } from "lucide-react";
import Link from "next/link";

import type { AccountHeaderSummary } from "@/components/auth/account-menu";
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
import type { SessionHintUser } from "@/lib/hooks/server-session-hint";
import { useMe } from "@/lib/hooks/use-me";
import { useSignOut } from "@/lib/hooks/use-sign-out";
import { getRankProgress } from "@/lib/progression/ranks";

interface AccountSignedInMenuProps {
  readonly user: SessionHintUser;
  readonly initialSummary?: AccountHeaderSummary | null;
}

export function AccountSignedInMenu({
  user,
  initialSummary = null,
}: AccountSignedInMenuProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const me = useMe({ enabled: menuOpen });
  const { signingOut, error: signOutError, clearError, signOut } = useSignOut();

  const identity = resolveProfileIdentity(
    me.data?.profile.displayName ?? initialSummary?.displayName,
    user.name,
  );
  const rankProgress =
    me.data?.rank ??
    (initialSummary !== null ? getRankProgress(initialSummary.totalXp) : null);
  const totalXp = me.data?.xp.total ?? initialSummary?.totalXp ?? 0;
  const rankDisplay =
    rankProgress !== null ? formatRankProgressDisplay(rankProgress, totalXp) : null;

  return (
    <DropdownMenu
      modal={false}
      onOpenChange={(open) => {
        setMenuOpen(open);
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
            <span
              className="truncate text-sm font-semibold leading-relaxed text-foreground"
              dir="auto"
            >
              {identity.displayName}
            </span>

            {rankDisplay === null && me.isPending ? (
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
