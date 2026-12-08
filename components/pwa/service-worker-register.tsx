"use client";

import { useEffect, useRef, useState } from "react";
import { RefreshCwIcon, XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

/**
 * Registers the PWA service worker in production builds without interrupting
 * active gameplay: detects waiting updates via `updatefound`, surfaces a
 * non-intrusive Arabic refresh banner, and activates on user confirmation.
 */
export function ServiceWorkerRegister() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [applyingUpdate, setApplyingUpdate] = useState(false);
  const waitingWorkerRef = useRef<ServiceWorker | null>(null);
  const userRequestedUpdateRef = useRef(false);
  const reloadingRef = useRef(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") {
      return;
    }
    if (!("serviceWorker" in navigator)) {
      return;
    }

    let cancelled = false;
    let activeRegistration: ServiceWorkerRegistration | null = null;
    let installingWorker: ServiceWorker | null = null;

    const surfaceWaitingWorker = (worker: ServiceWorker | null) => {
      if (cancelled || worker === null) {
        return;
      }
      waitingWorkerRef.current = worker;
      setUpdateAvailable(true);
    };

    const handleInstallingStateChange = () => {
      if (
        installingWorker !== null &&
        installingWorker.state === "installed" &&
        navigator.serviceWorker.controller !== null
      ) {
        surfaceWaitingWorker(activeRegistration?.waiting ?? installingWorker);
      }
    };

    const handleUpdateFound = () => {
      if (activeRegistration === null) {
        return;
      }
      if (installingWorker !== null) {
        installingWorker.removeEventListener(
          "statechange",
          handleInstallingStateChange,
        );
      }
      installingWorker = activeRegistration.installing;
      if (installingWorker !== null) {
        installingWorker.addEventListener("statechange", handleInstallingStateChange);
      }
    };

    const handleControllerChange = () => {
      if (!userRequestedUpdateRef.current || reloadingRef.current) {
        return;
      }
      reloadingRef.current = true;
      window.location.reload();
    };

    navigator.serviceWorker.addEventListener(
      "controllerchange",
      handleControllerChange,
    );

    const register = async () => {
      try {
        if (cancelled) return;
        const registration = await navigator.serviceWorker.register("/sw.js", {
          scope: "/",
          updateViaCache: "none",
        });
        if (cancelled) return;

        activeRegistration = registration;
        registration.addEventListener("updatefound", handleUpdateFound);

        if (
          registration.waiting !== null &&
          navigator.serviceWorker.controller !== null
        ) {
          surfaceWaitingWorker(registration.waiting);
        }
      } catch {
        // Ignore registration errors in restricted or private browser contexts.
      }
    };

    if (document.readyState === "complete") {
      void register();
    } else {
      window.addEventListener("load", register, { once: true });
    }

    return () => {
      cancelled = true;
      window.removeEventListener("load", register);
      navigator.serviceWorker.removeEventListener(
        "controllerchange",
        handleControllerChange,
      );
      if (activeRegistration !== null) {
        activeRegistration.removeEventListener("updatefound", handleUpdateFound);
      }
      if (installingWorker !== null) {
        installingWorker.removeEventListener(
          "statechange",
          handleInstallingStateChange,
        );
      }
    };
  }, []);

  if (!updateAvailable) {
    return null;
  }

  const handleApplyUpdate = () => {
    const waiting = waitingWorkerRef.current;
    if (waiting === null) {
      setUpdateAvailable(false);
      return;
    }
    userRequestedUpdateRef.current = true;
    setApplyingUpdate(true);
    waiting.postMessage({ type: "SKIP_WAITING" });
  };

  return (
    <aside
      role="status"
      aria-live="polite"
      aria-label="تحديث جديد متاح"
      className="fixed inset-x-4 bottom-20 z-50 mx-auto flex max-w-sm items-center justify-between gap-3 rounded-xl border border-primary/30 bg-card px-3.5 py-2.5 shadow-lg sm:inset-x-auto sm:bottom-5 sm:end-5"
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold leading-snug text-foreground">
          تحديث جديد متاح
        </p>
        <p className="text-xs leading-relaxed text-muted-foreground">
          أعد تحميل الصفحة للحصول على أحدث إصدار من مدارك.
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <Button
          type="button"
          size="sm"
          className="min-h-11 px-3"
          disabled={applyingUpdate}
          onClick={handleApplyUpdate}
        >
          <RefreshCwIcon className="size-4" aria-hidden="true" />
          تحديث
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11"
          aria-label="تأجيل التحديث"
          onClick={() => setUpdateAvailable(false)}
        >
          <XIcon className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </aside>
  );
}
