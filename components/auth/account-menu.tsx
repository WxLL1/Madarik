"use client";

import { LogOutIcon, UserRoundIcon } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { authClient } from "@/lib/auth-client";
import { ME_QUERY_KEY } from "@/lib/hooks/use-me";
import { clearDailySessionCache } from "@/lib/daily/clear-daily-session-cache";
import { clearLogicSessionCache } from "@/lib/logic/clear-logic-session-cache";
import { clearNBackSessionCache } from "@/lib/n-back/clear-nback-session-cache";
import { clearBlitzSessionCache } from "@/lib/speed-blitz/clear-blitz-session-cache";
import { clearSudokuSessionCache } from "@/lib/sudoku/clear-sudoku-session-cache";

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

/**
 * The header account menu (P1.5). Guest: دخول / إنشاء حساب. Signed-in: a
 * dropdown over الملف الشخصي / تسجيل الخروج — fed by `authClient.useSession()`
 * so the header reacts to auth state without a page reload.
 */
export function AccountMenu() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: session, isPending } = authClient.useSession();
  const [signingOut, setSigningOut] = useState(false);

  const signOut = async () => {
    setSigningOut(true);

    await authClient.signOut();
    // Drop the signed-out account's cached data before navigating so no
    // account's numbers can survive into the guest state.
    queryClient.removeQueries({ queryKey: [ME_QUERY_KEY] });
    clearDailySessionCache(queryClient);
    clearSudokuSessionCache(queryClient);
    clearLogicSessionCache(queryClient);
    clearNBackSessionCache(queryClient);
    clearBlitzSessionCache(queryClient);
    router.replace("/");
    // Server components (this header included) must re-render as guest.
    router.refresh();
  };

  // Reserve the trigger's box during the session fetch: no layout shift, no
  // guest flash before the real state arrives.
  if (isPending) {
    return <Skeleton className="size-8 rounded-full" aria-hidden="true" />;
  }

  const user = session?.user;

  if (!user) {
    return (
      <div className="flex items-center gap-1">
        <Button variant="ghost" asChild className="h-8">
          <Link href="/signin">دخول</Link>
        </Button>
        <Button asChild className="h-8">
          <Link href="/signup">إنشاء حساب</Link>
        </Button>
      </div>
    );
  }

  // The initial of the Arabic display name (first grapheme after trim).
  const initial = [...(user.name ?? "").trim()][0] ?? "";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 aria-expanded:ring-3 aria-expanded:ring-ring/50"
          aria-label="قائمة الحساب"
        >
          {initial || <UserRoundIcon className="size-4" aria-hidden="true" />}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="flex flex-col gap-0.5">
          <span className="truncate font-medium text-foreground">{user.name}</span>
          <span className="truncate font-normal">
            <bdi>{user.email}</bdi>
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem asChild>
            <Link href="/profile">الملف الشخصي</Link>
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={signingOut}
            onSelect={(event) => {
              event.preventDefault();
              void signOut();
            }}
          >
            {signingOut ? (
              <Spinner className="size-4" />
            ) : (
              <LogOutIcon aria-hidden="true" />
            )}
            تسجيل الخروج
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
