import type { Metadata } from "next";
import Link from "next/link";
import { CompassIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "الصفحة غير موجودة",
  robots: {
    index: false,
    follow: false,
  },
};

export default function NotFound() {
  return (
    <section
      aria-label="الصفحة غير موجودة"
      className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-5 px-4 py-10 text-center"
    >
      <div className="flex size-14 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10 text-primary">
        <CompassIcon className="size-7" aria-hidden="true" />
      </div>

      <div className="flex flex-col items-center gap-2">
        <Badge variant="secondary" className="h-6 px-2.5 text-xs">
          <bdi className="tabular-nums">404</bdi>
        </Badge>
        <h1 className="text-2xl font-bold leading-snug">الصفحة غير موجودة</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          لم نعثر على الصفحة التي طلبتها. ربما تغيّر الرابط أو لم يعد متاحًا.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button asChild size="lg" className="h-11 min-w-40">
          <Link href="/">العودة إلى الرئيسية</Link>
        </Button>
        <Button asChild variant="outline" size="lg" className="h-11 min-w-36">
          <Link href="/daily">لغز اليوم</Link>
        </Button>
      </div>
    </section>
  );
}
