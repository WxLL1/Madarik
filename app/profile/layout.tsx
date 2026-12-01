import type { ReactNode } from "react";

import { Toaster } from "@/components/ui/sonner";

/**
 * Hosts Sonner toasts for /profile (the one-time Phase 1 import success
 * notification in ImportOffer) while keeping the sonner runtime off the home
 * page's initial JS bundle.
 */
export default function ProfileLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <Toaster position="bottom-center" />
    </>
  );
}
