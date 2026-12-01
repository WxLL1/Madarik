import { MADARIK_DISCLAIMER } from "@/lib/disclaimer";

import Link from "next/link";

import { MadarikMark } from "@/components/madarik-mark";

export function SiteFooter() {
  return (
    <footer className="border-t border-border/70 pb-safe">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 px-4 py-8">
        <div className="flex items-center gap-2">
          <MadarikMark className="size-5" />
          <span className="text-base font-semibold leading-snug">مدارك</span>
        </div>
        <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">
          {MADARIK_DISCLAIMER}
        </p>
        <Link
          href="/about"
          className="-mx-2 w-fit rounded-md px-2 py-3 text-sm text-muted-foreground underline-offset-4 outline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-ring"
        >
          عن مدارك
        </Link>
      </div>
    </footer>
  );
}
