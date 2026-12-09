"use client";

import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";

import { AccountMenu } from "@/components/auth/account-menu";
import { AudioToggle } from "@/components/audio-toggle";
import { MadarikMark } from "@/components/madarik-mark";
import { ThemeToggle } from "@/components/theme-toggle";

const DESKTOP_NAV_LINKS = [
  { href: "/", label: "الرئيسية" },
  { href: "/daily", label: "لغز اليوم" },
  { href: "/speed-blitz", label: "التحدّي السريع" },
  { href: "/about", label: "عن مدارك" },
] as const;

function DesktopNavLinksList({
  activePathname,
}: {
  readonly activePathname: string | null;
}) {
  return (
    <nav aria-label="التنقّل الرئيسي" className="ms-4 hidden items-center gap-1 md:flex">
      {DESKTOP_NAV_LINKS.map((item) => {
        const isActive =
          activePathname !== null &&
          (item.href === "/"
            ? activePathname === "/"
            : activePathname.startsWith(item.href));

        return (
          <Link
            key={item.href}
            href={item.href}
            prefetch={item.href === "/" ? undefined : false}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 items-center rounded-md px-3 text-sm leading-relaxed outline-offset-2 motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-ring",
              isActive
                ? "bg-primary/10 font-semibold text-primary"
                : "font-medium text-muted-foreground hover:bg-muted/50 hover:text-foreground",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

function DesktopNavLinks() {
  const pathname = usePathname();
  return <DesktopNavLinksList activePathname={pathname} />;
}

export function SiteHeader({
  accountMenu,
}: {
  readonly accountMenu?: ReactNode;
} = {}) {
  return (
    <header className="pt-safe border-b border-border/70 bg-background">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center gap-1 px-1.5 min-[360px]:px-2.5 sm:h-16 sm:gap-2 sm:px-4">
        <Link
          href="/"
          className="-ms-0.5 inline-flex min-h-11 shrink-0 touch-manipulation items-center gap-1 rounded-md px-1 text-foreground outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring min-[360px]:-ms-1 min-[360px]:gap-1.5 sm:gap-2"
        >
          <MadarikMark className="size-6" />
          <span className="text-lg font-bold leading-snug">مدارك</span>
        </Link>

        <Suspense fallback={<DesktopNavLinksList activePathname={null} />}>
          <DesktopNavLinks />
        </Suspense>

        <Link
          href="/about"
          prefetch={false}
          className="ms-auto hidden min-h-11 min-w-11 shrink-0 items-center justify-center whitespace-nowrap rounded-md px-1 text-xs text-muted-foreground outline-offset-2 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring min-[360px]:inline-flex sm:px-2 sm:text-sm md:hidden"
        >
          عن مدارك
        </Link>

        <div className="ms-auto flex items-center gap-0.5 min-[360px]:ms-0 min-[360px]:gap-1 sm:gap-2 md:ms-auto">
          <AudioToggle />
          <ThemeToggle />
          {accountMenu ?? <AccountMenu />}
        </div>
      </div>
    </header>
  );
}
