import type { ReactNode } from "react";

import { Toaster } from "@/components/ui/sonner";

/**
 * The daily segment hosts the app's only toast producer (the result screen's
 * share feedback), so the sonner runtime ships with /daily alone and stays off
 * the other routes' first-load JS (M10.3 budget pass).
 */
export default function DailyLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <Toaster position="bottom-center" />
    </>
  );
}
