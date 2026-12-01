import type { ReactNode } from "react";

import { Toaster } from "@/components/ui/sonner";

export default function WordConnectionsLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <>
      {children}
      <Toaster position="bottom-center" />
    </>
  );
}
