import type { Metadata, Viewport } from "next";
import { ThemeProvider } from "next-themes";
import { Suspense } from "react";

import { ServerAccountMenu } from "@/components/auth/server-account-menu";
import { ServerSessionBridge } from "@/components/auth/server-session-bridge";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { DirectionProvider } from "@/components/ui/direction";
import { Skeleton } from "@/components/ui/skeleton";
import { DeferredToaster } from "@/components/deferred-toaster";
import { FirstVisitTracker } from "@/components/first-visit-tracker";
import { GuestRunAutoClaimer } from "@/components/guest-run-auto-claimer";
import { MobileBottomNav } from "@/components/pwa/mobile-bottom-nav";
import { OfflineBanner } from "@/components/pwa/offline-banner";
import { ServiceWorkerRegister } from "@/components/pwa/service-worker-register";
import { QueryProvider } from "@/components/query-provider";
import { MADARIK_DISCLAIMER } from "@/lib/disclaimer";
import { publicEnv } from "@/lib/env";
import { madarikFontSans } from "@/lib/fonts";
import { pageOpenGraph } from "@/lib/open-graph";
import {
  MADARIK_THEME_COLOR_DARK,
  MADARIK_THEME_COLOR_LIGHT,
} from "@/lib/pwa/manifest-config";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.NEXT_PUBLIC_SITE_URL),
  applicationName: "مدارك",
  title: {
    default: "مدارك",
    template: "%s | مدارك",
  },
  description: MADARIK_DISCLAIMER,
  appleWebApp: {
    capable: true,
    title: "مدارك",
    statusBarStyle: "default",
  },
  formatDetection: {
    telephone: false,
  },
  openGraph: pageOpenGraph({
    title: "مدارك",
    description: MADARIK_DISCLAIMER,
    url: "/",
  }),
  /* X falls back to the OG title/description/image when the twitter:* tags
   * are absent, so only the card type is pinned here. */
  twitter: {
    card: "summary_large_image",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: MADARIK_THEME_COLOR_LIGHT },
    { media: "(prefers-color-scheme: dark)", color: MADARIK_THEME_COLOR_DARK },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ar"
      dir="rtl"
      suppressHydrationWarning
      className={`${madarikFontSans.variable} antialiased`}
    >
      <body className="flex min-h-dvh flex-col overflow-x-clip">
        <ThemeProvider
          attribute="data-scheme"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <DirectionProvider dir="rtl">
            {/* The provider wraps the whole tree, header included: the account
                menu clears cached account data at sign-out (P2.4). */}
            <QueryProvider>
              <a
                href="#main-content"
                className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:start-3 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-lg focus:border focus:border-ring focus:bg-background focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-foreground focus:shadow-md focus:outline-none focus:ring-3 focus:ring-ring/50"
              >
                تخطّ إلى المحتوى الرئيسي
              </a>
              <Suspense fallback={null}>
                <ServerSessionBridge />
              </Suspense>
              <SiteHeader
                accountMenu={
                  <Suspense
                    fallback={
                      <Skeleton
                        className="h-11 w-24 rounded-md min-[360px]:w-28"
                        aria-hidden="true"
                      />
                    }
                  >
                    <ServerAccountMenu />
                  </Suspense>
                }
              />
              <OfflineBanner />
              <Suspense fallback={null}>
                <GuestRunAutoClaimer />
              </Suspense>
              <main
                id="main-content"
                tabIndex={-1}
                className="flex flex-1 flex-col outline-none"
              >
                {children}
              </main>
              <SiteFooter />
              <MobileBottomNav />
              <DeferredToaster position="bottom-center" />
              <FirstVisitTracker />
              <ServiceWorkerRegister />
            </QueryProvider>
          </DirectionProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
