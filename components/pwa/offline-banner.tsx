"use client";

import { useSyncExternalStore } from "react";
import { WifiOffIcon } from "lucide-react";

function subscribeConnectivity(onStoreChange: () => void) {
  window.addEventListener("online", onStoreChange);
  window.addEventListener("offline", onStoreChange);
  return () => {
    window.removeEventListener("online", onStoreChange);
    window.removeEventListener("offline", onStoreChange);
  };
}

function getConnectivitySnapshot(): boolean {
  return navigator.onLine;
}

function getServerConnectivitySnapshot(): boolean {
  return true;
}

export function OfflineBanner() {
  const isOnline = useSyncExternalStore(
    subscribeConnectivity,
    getConnectivitySnapshot,
    getServerConnectivitySnapshot,
  );

  if (isOnline) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="border-b border-border bg-muted/80 px-4 py-2 text-xs leading-relaxed text-foreground"
    >
      <div className="mx-auto flex w-full max-w-5xl items-center justify-center gap-2 text-center">
        <WifiOffIcon className="size-4 shrink-0 text-primary" aria-hidden="true" />
        <span>
          لا يوجد اتصال بالإنترنت حاليًا — تتطلّب التحدّيات وحفظ التقدّم اتصالًا بالشبكة.
        </span>
      </div>
    </div>
  );
}
