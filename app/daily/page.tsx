import type { Metadata } from "next";

import { DailyScreen } from "@/components/daily/daily-screen";

const DESCRIPTION =
  "لغز ربط الكلمات اليومي المشترك: 16 كلمة في أربع مجموعات خفية، ومحاولة واحدة كل يوم.";

export const metadata: Metadata = {
  title: "لغز اليوم",
  description: DESCRIPTION,
  openGraph: {
    title: "لغز اليوم",
    url: "/daily",
    description: DESCRIPTION,
  },
};

export default function DailyPage() {
  return <DailyScreen />;
}
