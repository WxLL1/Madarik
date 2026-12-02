import type { Metadata } from "next";
import { Suspense } from "react";

import {
  DailyPrefetch,
  DailyPrefetchFallback,
} from "@/components/daily/daily-prefetch";
import { DailyScreen } from "@/components/daily/daily-screen";
import { pageOpenGraph } from "@/lib/open-graph";

const DESCRIPTION =
  "لغز اليوم المشترك من 6 مراحل متوازنة الصعوبة تجمع ألعاب مدارك الست، يتجدّد عند منتصف الليل بتوقيت الرياض.";

export const metadata: Metadata = {
  title: "لغز اليوم",
  description: DESCRIPTION,
  openGraph: pageOpenGraph({
    title: "لغز اليوم",
    description: DESCRIPTION,
    url: "/daily",
  }),
};

export default function DailyPage() {
  return (
    <Suspense fallback={<DailyPrefetchFallback />}>
      <DailyPrefetch>
        <DailyScreen />
      </DailyPrefetch>
    </Suspense>
  );
}
