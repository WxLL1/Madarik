import type { Metadata } from "next";

import { MatrixScreen } from "@/components/matrix/matrix-screen";
import { pageOpenGraph } from "@/lib/open-graph";

const DESCRIPTION =
  "تدريب بصري ترفيهي قصير: راقب البلاطات المضيئة ثم أعد إنتاجها من ذاكرتك، بلا تسجيل.";

export const metadata: Metadata = {
  title: "ذاكرة المصفوفة",
  description: DESCRIPTION,
  openGraph: pageOpenGraph({
    title: "ذاكرة المصفوفة",
    description: DESCRIPTION,
    url: "/matrix",
  }),
};

export default function MatrixPage() {
  return <MatrixScreen />;
}
