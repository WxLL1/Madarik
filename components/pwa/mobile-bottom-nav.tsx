"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDaysIcon, HomeIcon, UserRoundIcon, ZapIcon } from "lucide-react";
import { cn } from "cn";

import { useMadarikSession } from "@/lib/hooks/use-madarik-session";

function MobileBottomNavContent({
  activePathname,
}: {
  readonly activePathname: string | null;
}) {
  const { user } = useMadarikSession();

  const accountHref = user !== null ? "/profile" : "/signin?next=/profile";
  const accountActive =
    activePathname !== null &&
    (activePathname.startsWith("/profile") ||
      activePathname.startsWith("/signin") ||
      activePathname.startsWith("/signup") ||
      activePathname.startsWith("/complete-profile"));

  const items = [
    {
      href: "/",
      label: "الرئيسية",
      ariaLabel: "الرئيسية",
      active: activePathname === "/",
      icon: HomeIcon,
    },
    {
      href: "/daily",
      label: "لغز اليوم",
      ariaLabel: "لغز اليوم",
      active: activePathname !== null && activePathname.startsWith("/daily"),
      icon: CalendarDaysIcon,
    },
    {
      href: "/speed-blitz",
      label: "السريع",
      ariaLabel: "السريع — التحدّي السريع",
      active: activePathname !== null && activePathname.startsWith("/speed-blitz"),
      icon: ZapIcon,
    },
    {
      href: accountHref,
      label: "حسابي",
      ariaLabel: "حسابي — الملف الشخصي",
      active: accountActive,
      icon: UserRoundIcon,
    },
  ] as const;

  return (
    <nav
      aria-label="التنقّل السريع للجوال"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border/80 bg-background/95 pb-safe backdrop-blur-sm md:hidden"
    >
      <ul className="mx-auto grid w-full max-w-md grid-cols-4 gap-1 px-2 py-1">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <li key={item.label} className="flex">
              <Link
                href={item.href}
                prefetch={item.href === "/" ? undefined : false}
                aria-label={item.ariaLabel}
                aria-current={item.active ? "page" : undefined}
                className={cn(
                  "flex min-h-12 w-full touch-manipulation flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-xs leading-relaxed outline-offset-2 motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                  item.active
                    ? "bg-primary/10 font-semibold text-primary"
                    : "font-medium text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                )}
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function MobileBottomNavActive() {
  const pathname = usePathname();
  return <MobileBottomNavContent activePathname={pathname} />;
}

export function MobileBottomNav() {
  return (
    <Suspense fallback={<MobileBottomNavContent activePathname={null} />}>
      <MobileBottomNavActive />
    </Suspense>
  );
}
