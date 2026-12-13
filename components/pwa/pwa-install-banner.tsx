"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { DownloadIcon, SmartphoneIcon, XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { isReturningVisitor } from "@/lib/analytics/first-visit";
import {
  PWA_INSTALL_DISMISSED_KEY,
  PWA_INSTALL_ENGAGED_KEY,
  detectPwaPlatform,
  hasCompletedPwaEngagement,
  readInstallDismissed,
  safeGetLocalStorage,
  writeInstallDismissed,
  type PwaPlatform,
} from "@/lib/pwa/install-state";
import type { PwaGuideVariant } from "./pwa-install-dialog";

interface BeforeInstallPromptEvent extends Event {
  readonly prompt: () => Promise<void>;
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const PwaInstallDialog = dynamic(
  () => import("./pwa-install-dialog").then((mod) => mod.PwaInstallDialog),
  { ssr: false },
);

let activeInstallPrompt: BeforeInstallPromptEvent | null = null;
let hasInstalledInSession = false;
const listeners = new Set<() => void>();

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

let pwaListenersAttached = false;
function ensurePwaListeners() {
  if (pwaListenersAttached || typeof window === "undefined") {
    return;
  }
  pwaListenersAttached = true;

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    activeInstallPrompt = event as BeforeInstallPromptEvent;
    notifyListeners();
  });

  window.addEventListener("appinstalled", () => {
    activeInstallPrompt = null;
    hasInstalledInSession = true;
    notifyListeners();
  });

  window.addEventListener("storage", (event) => {
    if (
      event.key === PWA_INSTALL_DISMISSED_KEY ||
      event.key === PWA_INSTALL_ENGAGED_KEY
    ) {
      notifyListeners();
    }
  });
}

function subscribePwaState(onStoreChange: () => void) {
  ensurePwaListeners();
  listeners.add(onStoreChange);
  const mediaQuery = window.matchMedia("(display-mode: standalone)");
  mediaQuery.addEventListener("change", onStoreChange);
  return () => {
    listeners.delete(onStoreChange);
    mediaQuery.removeEventListener("change", onStoreChange);
  };
}

function checkIsStandalone(): boolean {
  const standaloneQuery = window.matchMedia("(display-mode: standalone)").matches;
  const navigatorWithStandalone = window.navigator as Navigator & {
    standalone?: boolean;
  };
  return (
    hasInstalledInSession ||
    standaloneQuery ||
    navigatorWithStandalone.standalone === true
  );
}

type VisibleBannerState = Exclude<PwaPlatform, "standalone" | "unsupported"> | "hidden";

function getClientBannerState(): VisibleBannerState {
  if (!hasCompletedPwaEngagement() && !isReturningVisitor()) {
    return "hidden";
  }

  let storage: Storage | undefined;
  try {
    storage = safeGetLocalStorage();
  } catch {
    storage = undefined;
  }

  if (readInstallDismissed(storage)) {
    return "hidden";
  }

  const platform = detectPwaPlatform({
    userAgent: window.navigator.userAgent,
    isStandalone: checkIsStandalone(),
    hasInstallPrompt: activeInstallPrompt !== null,
    maxTouchPoints: window.navigator.maxTouchPoints,
  });
  if (platform === "standalone" || platform === "unsupported") {
    return "hidden";
  }
  return platform;
}

function getServerBannerState(): "hidden" {
  return "hidden";
}

function resolveGuideVariant(state: VisibleBannerState): PwaGuideVariant {
  if (state === "ios-safari" || state === "ios-browser") {
    return state;
  }
  return "android-manual";
}

function resolveAnalyticsPlatform(
  state: Exclude<VisibleBannerState, "hidden">,
): "chromium" | "ios_safari" {
  return state === "ios-safari" || state === "ios-browser" ? "ios_safari" : "chromium";
}

function trackPwaAction(
  action: "shown" | "install_clicked" | "accepted" | "dismissed",
  state: Exclude<VisibleBannerState, "hidden">,
): void {
  void import("@/lib/analytics/track-analytics-event").then(
    ({ trackPwaInstallAction }) => {
      trackPwaInstallAction({
        action,
        platform: resolveAnalyticsPlatform(state),
      });
    },
  );
}

function resolveBannerDescription(
  state: Exclude<VisibleBannerState, "hidden">,
): string {
  switch (state) {
    case "android-prompt":
      return "ثبّت التطبيق الآن على شاشتك الرئيسية للوصول المباشر في وضع ملء الشاشة.";
    case "ios-safari":
      return "اضغط زر المشاركة ثم اختر «إضافة إلى الصفحة الرئيسية» لتثبيت التطبيق.";
    case "ios-browser":
      return "افتح مدارك في متصفح سفاري، ثم اختر المشاركة ← «إضافة إلى الصفحة الرئيسية».";
    case "android-manual":
      return "من قائمة المتصفح اختر «تثبيت التطبيق» أو «الإضافة إلى الشاشة الرئيسية».";
  }
}

export function PwaInstallBanner() {
  const bannerState = useSyncExternalStore(
    subscribePwaState,
    getClientBannerState,
    getServerBannerState,
  );
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dismissedInMemory, setDismissedInMemory] = useState(false);
  const shownTrackedRef = useRef(false);

  useEffect(() => {
    if (!dismissedInMemory && bannerState !== "hidden" && !shownTrackedRef.current) {
      shownTrackedRef.current = true;
      trackPwaAction("shown", bannerState);
    }
  }, [bannerState, dismissedInMemory]);

  if (dismissedInMemory || bannerState === "hidden") {
    return null;
  }

  const handleDismiss = () => {
    trackPwaAction("dismissed", bannerState);
    setDismissedInMemory(true);
    try {
      writeInstallDismissed(safeGetLocalStorage());
    } catch {
      // Ignore storage quota or security restrictions in private browsing.
    }
    notifyListeners();
  };

  const handleInstallClick = async () => {
    trackPwaAction("install_clicked", bannerState);

    if (bannerState === "android-prompt" && activeInstallPrompt !== null) {
      const promptEvent = activeInstallPrompt;
      activeInstallPrompt = null;
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice.outcome === "accepted") {
          hasInstalledInSession = true;
          trackPwaAction("accepted", bannerState);
        }
      } catch {
        // Ignore prompt cancellation errors.
      } finally {
        notifyListeners();
      }
      return;
    }

    setDialogOpen(true);
  };

  return (
    <>
      <aside
        aria-label="تثبيت تطبيق مدارك"
        className="flex flex-col gap-3 rounded-xl border border-primary/30 bg-primary/5 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4"
      >
        <div className="flex items-start gap-2.5">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
            <SmartphoneIcon className="size-4" aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-0.5">
            <h2 className="text-sm font-semibold leading-snug sm:text-base">
              ثبّت تطبيق مدارك على جوالك
            </h2>
            <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
              {resolveBannerDescription(bannerState)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:shrink-0 sm:self-center">
          <Button
            type="button"
            size="lg"
            className="h-11 min-w-32"
            onClick={() => void handleInstallClick()}
          >
            <DownloadIcon className="size-4" aria-hidden="true" />
            {bannerState === "android-prompt" ? "تثبيت التطبيق" : "طريقة التثبيت"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11"
            aria-label="إخفاء بطاقة التثبيت"
            onClick={handleDismiss}
          >
            <XIcon className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </aside>

      {dialogOpen && (
        <PwaInstallDialog
          open={dialogOpen}
          variant={resolveGuideVariant(bannerState)}
          onOpenChange={setDialogOpen}
        />
      )}
    </>
  );
}
