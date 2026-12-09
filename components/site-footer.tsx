"use client";

import Link from "next/link";

import { MadarikMark } from "@/components/madarik-mark";
import { MADARIK_DISCLAIMER } from "@/lib/disclaimer";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";

const FOOTER_GAME_LINKS = [
  { href: "/daily", label: "لغز اليوم", bidi: false },
  { href: "/speed-blitz", label: "التحدّي السريع", bidi: false },
  { href: "/word-connections", label: "الربط اللغوي", bidi: false },
  { href: "/matrix", label: "ذاكرة المصفوفة", bidi: false },
  { href: "/sudoku", label: "سودوكو", bidi: false },
  { href: "/logic-grid", label: "الألغاز المنطقية", bidi: false },
  { href: "/n-back", label: "N-Back", bidi: true },
  { href: "/reverse-recall", label: "الاستدعاء العكسي", bidi: false },
  { href: "/roots", label: "شبكة الجذور", bidi: false },
] as const;

export function SiteFooter() {
  const { user } = useMadarikSession();
  const signedIn = user !== null;

  const platformLinks = [
    { href: "/", label: "الصفحة الرئيسية" },
    { href: "/leagues", label: "الأندية الخاصة" },
    ...(signedIn ? [{ href: "/profile", label: "الملف الشخصي" }] : []),
    { href: "/about", label: "عن مدارك" },
  ] as const;

  return (
    <footer className="border-t border-border/70 pb-[calc(4.75rem+env(safe-area-inset-bottom))] md:pb-safe">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:py-8 md:flex-row md:items-start md:justify-between md:gap-10 md:py-10">
        <div className="flex flex-col gap-3 md:max-w-sm">
          <div className="flex items-center gap-2">
            <MadarikMark className="size-5" />
            <span className="text-base font-semibold leading-snug">مدارك</span>
          </div>
          <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">
            {MADARIK_DISCLAIMER}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-[minmax(0,1fr)_auto] md:flex md:gap-12">
          <nav aria-label="روابط الألعاب" className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold leading-snug text-foreground">
              التحدّيات
            </h2>
            <ul className="grid grid-cols-2 gap-x-6 gap-y-0.5 sm:gap-x-8">
              {FOOTER_GAME_LINKS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    prefetch={false}
                    className="inline-flex min-h-11 items-center rounded-md px-1 text-sm leading-relaxed text-muted-foreground underline-offset-4 outline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    {item.bidi ? <bdi>{item.label}</bdi> : item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label="روابط المنصّة" className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold leading-snug text-foreground">
              المنصّة
            </h2>
            <ul className="grid grid-cols-2 gap-x-6 gap-y-0.5 sm:flex sm:flex-col sm:gap-0.5">
              {platformLinks.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    prefetch={false}
                    className="inline-flex min-h-11 items-center rounded-md px-1 text-sm leading-relaxed text-muted-foreground underline-offset-4 outline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </div>
    </footer>
  );
}
