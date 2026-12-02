"use client";

import dynamic from "next/dynamic";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";

const AccountSignedInMenu = dynamic(
  () => import("./account-signed-in-menu").then((mod) => mod.AccountSignedInMenu),
  {
    loading: () => <Skeleton className="size-11 rounded-full" aria-hidden="true" />,
  },
);

/**
 * The header account menu (P1.5, polished P8.2).
 * - Guest: دخول / إنشاء حساب with ≥ 44px touch targets sized cleanly for 320px+,
 *   without loading Radix DropdownMenu or sign-out/game cache bundles.
 * - Signed-in: dynamically loads AccountSignedInMenu (avatar trigger, rank
 *   dropdown, /profile navigation, and sign-out).
 */
export function AccountMenu() {
  const { user, isPending } = useMadarikSession();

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

  return <AccountSignedInMenu user={user} />;
}
