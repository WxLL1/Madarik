import type { Metadata } from "next";

import { DailyScreen } from "@/components/daily/daily-screen";
import { pageOpenGraph } from "@/lib/open-graph";

const DESCRIPTION =
  "لغز ربط الكلمات اليومي المشترك: 16 كلمة في أربع مجموعات خفية، ومحاولة واحدة كل يوم.";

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
  return <DailyScreen />;
}
