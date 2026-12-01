import type { Metadata } from "next";

import { NBackScreen } from "@/components/n-back/nback-screen";
import { pageOpenGraph } from "@/lib/open-graph";

const DESCRIPTION =
  "تحدّي N-Back بالعربية الفصحى: راقب تسلسل الحروف العربية خلال جلسة من 24 خطوة، وحدّد التطابق قبل خطوتين أو ثلاث خطوات.";

export const metadata: Metadata = {
  title: "N-Back",
  description: DESCRIPTION,
  openGraph: pageOpenGraph({
    title: "N-Back",
    description: DESCRIPTION,
    url: "/n-back",
  }),
};

export default function NBackPage() {
  return <NBackScreen />;
}
