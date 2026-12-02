import type { Metadata } from "next";
import { Suspense } from "react";

import {
  WordConnectionsPrefetch,
  WordConnectionsPrefetchFallback,
} from "@/components/word-connections/word-connections-prefetch";
import { WordConnectionsScreen } from "@/components/word-connections/word-connections-screen";
import { pageOpenGraph } from "@/lib/open-graph";

const DESCRIPTION =
  "لعبة الربط اللغوي بالعربية الفصحى: صل 16 كلمة في أربع مجموعات مترابطة دلاليًا في أي وقت.";

export const metadata: Metadata = {
  title: "الربط اللغوي",
  description: DESCRIPTION,
  openGraph: pageOpenGraph({
    title: "الربط اللغوي",
    description: DESCRIPTION,
    url: "/word-connections",
  }),
};

export default function WordConnectionsPage() {
  return (
    <Suspense fallback={<WordConnectionsPrefetchFallback />}>
      <WordConnectionsPrefetch>
        <WordConnectionsScreen />
      </WordConnectionsPrefetch>
    </Suspense>
  );
}
