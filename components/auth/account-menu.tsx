"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { buildAuthHref } from "@/lib/auth-links";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";

export interface AccountHeaderSummary {
  readonly displayName: string | null;
  readonly totalXp: number;
}

const AccountSignedInMenu = dynamic(
  () => import("./account-signed-in-menu").then((mod) => mod.AccountSignedInMenu),
  {
    loading: () => <Skeleton className="size-11 rounded-full" aria-hidden="true" />,
  },
);

/**
 * The header account menu (P1.5, polished P8.2, ?next= context E3.1).
 * - Guest: a single تسجيل الدخول CTA (one unified OAuth screen, E6.1) with a ≥ 44px
 *   touch target, without loading Radix DropdownMenu, sign-out, Zod, or game cache bundles.
 * - Signed-in: dynamically loads AccountSignedInMenu (avatar trigger, rank
 *   dropdown, /profile navigation, and sign-out).
 */
export function AccountMenu({
  initialSummary = null,
}: {
  readonly initialSummary?: AccountHeaderSummary | null;
} = {}) {
  const pathname = usePathname();
  const { user, isPending } = useMadarikSession();

  // Reserve the exact rendered box during the session fetch: no layout shift,
  // no guest flash before the real state arrives.
  if (isPending) {
    return (
      <Skeleton
        className={
          initialSummary !== null ? "size-11 rounded-full" : "h-11 w-28 rounded-md"
        }
        aria-hidden="true"
      />
    );
  }

  if (!user) {
    const signInHref = buildAuthHref("/signin", pathname);
    const trackHeaderClick = () => {
      void import("@/lib/analytics/track-analytics-event").then(
        ({ trackAuthCtaClicked }) => {
          trackAuthCtaClicked({
            surface: "header_signin",
            action: "signin",
          });
        },
      );
    };

    return (
      <Button asChild className="h-11 w-28 px-3 text-sm">
        <Link href={signInHref} prefetch={false} onClick={trackHeaderClick}>
          تسجيل الدخول
        </Link>
      </Button>
    );
  }

  return <AccountSignedInMenu user={user} initialSummary={initialSummary} />;
}
