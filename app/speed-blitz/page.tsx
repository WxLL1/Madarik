import type { Metadata } from "next";
import { Suspense } from "react";

import {
  SpeedBlitzPrefetch,
  SpeedBlitzPrefetchFallback,
} from "@/components/speed-blitz/speed-blitz-prefetch";
import { SpeedBlitzScreen } from "@/components/speed-blitz/speed-blitz-screen";
import { pageOpenGraph } from "@/lib/open-graph";

const DESCRIPTION =
  "التحدّي السريع بالعربية الفصحى: جولة من 90 ثانية عبر أسئلة ذهنية متواصلة مع نظام الكومبو ولوحة الصدارة الأسبوعية.";

export const metadata: Metadata = {
  title: "التحدّي السريع",
  description: DESCRIPTION,
  openGraph: pageOpenGraph({
    title: "التحدّي السريع",
    description: DESCRIPTION,
    url: "/speed-blitz",
  }),
};

export default function SpeedBlitzPage() {
  return (
    <Suspense fallback={<SpeedBlitzPrefetchFallback />}>
      <SpeedBlitzPrefetch>
        <SpeedBlitzScreen />
      </SpeedBlitzPrefetch>
    </Suspense>
  );
}
