import type { Metadata } from "next";

import { SudokuScreen } from "@/components/sudoku/sudoku-screen";
import { pageOpenGraph } from "@/lib/open-graph";

const DESCRIPTION =
  "سودوكو الصغير بالعربية الفصحى: شبكات 4×4 و6×6 و9×9 متدرّجة، مع تحقّق فوري من التعارضات.";

export const metadata: Metadata = {
  title: "سودوكو الصغير",
  description: DESCRIPTION,
  openGraph: pageOpenGraph({
    title: "سودوكو الصغير",
    description: DESCRIPTION,
    url: "/sudoku",
  }),
};

export default function SudokuPage() {
  return <SudokuScreen />;
}
