"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import type { Toaster } from "@/components/ui/sonner";

const LazyToaster = dynamic(
  () => import("@/components/ui/sonner").then((mod) => mod.Toaster),
  { ssr: false },
);

export function DeferredToaster(props: ComponentProps<typeof Toaster>) {
  return <LazyToaster {...props} />;
}
