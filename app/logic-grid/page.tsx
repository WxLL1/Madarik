import type { Metadata } from "next";
import { Suspense } from "react";

import {
  LogicPrefetch,
  LogicPrefetchFallback,
} from "@/components/logic-grid/logic-prefetch";
import { LogicScreen } from "@/components/logic-grid/logic-screen";
import { pageOpenGraph } from "@/lib/open-graph";

const DESCRIPTION =
  "الألغاز المنطقية بالعربية الفصحى: اربط الفئات بالاستدلال خطوة بخطوة مع تلميحات فورية للتعارضات.";

export const metadata: Metadata = {
  title: "الألغاز المنطقية",
  description: DESCRIPTION,
  openGraph: pageOpenGraph({
    title: "الألغاز المنطقية",
    description: DESCRIPTION,
    url: "/logic-grid",
  }),
};

export default function LogicGridPage() {
  return (
    <Suspense fallback={<LogicPrefetchFallback />}>
      <LogicPrefetch>
        <LogicScreen />
      </LogicPrefetch>
    </Suspense>
  );
}
