import type { Metadata } from "next";

import { ReverseRecallScreen } from "@/components/reverse-recall/reverse-recall-screen";
import { pageOpenGraph } from "@/lib/open-graph";

const DESCRIPTION =
  "تحدّي الاستدعاء العكسي بالعربية الفصحى: احفظ تسلسل الأرقام وأعد إدخاله بترتيب معكوس مع ازدياد الطول.";

export const metadata: Metadata = {
  title: "الاستدعاء العكسي",
  description: DESCRIPTION,
  openGraph: pageOpenGraph({
    title: "الاستدعاء العكسي",
    description: DESCRIPTION,
    url: "/reverse-recall",
  }),
};

export default function ReverseRecallPage() {
  return <ReverseRecallScreen />;
}
