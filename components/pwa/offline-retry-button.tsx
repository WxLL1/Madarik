"use client";

import { RefreshCwIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

export function OfflineRetryButton() {
  return (
    <Button
      type="button"
      size="lg"
      className="h-11 min-w-36"
      onClick={() => window.location.reload()}
    >
      <RefreshCwIcon className="size-4" aria-hidden="true" />
      إعادة المحاولة
    </Button>
  );
}
