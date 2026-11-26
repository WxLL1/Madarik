import type { Metadata } from "next";

import { MatrixScreen } from "@/components/matrix/matrix-screen";

const DESCRIPTION =
  "تدريب بصري ترفيهي قصير: راقب البلاطات المضيئة ثم أعد إنتاجها من ذاكرتك، بلا تسجيل.";

export const metadata: Metadata = {
  title: "ذاكرة المصفوفة",
  description: DESCRIPTION,
  openGraph: {
    title: "ذاكرة المصفوفة",
    url: "/matrix",
    description: DESCRIPTION,
  },
};

export default function MatrixPage() {
  return <MatrixScreen />;
}
