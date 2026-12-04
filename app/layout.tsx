import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Arabic } from "next/font/google";
import { Suspense } from "react";

import { ServerAccountMenu } from "@/components/auth/server-account-menu";
import { ServerSessionBridge } from "@/components/auth/server-session-bridge";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Skeleton } from "@/components/ui/skeleton";
import { FirstVisitTracker } from "@/components/first-visit-tracker";
import { QueryProvider } from "@/components/query-provider";
import { DirectionProvider } from "@/components/ui/direction";
import { MADARIK_DISCLAIMER } from "@/lib/disclaimer";
import { publicEnv } from "@/lib/env";
import { pageOpenGraph } from "@/lib/open-graph";
import "./globals.css";

const fontSans = IBM_Plex_Sans_Arabic({
  variable: "--font-sans",
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  adjustFontFallback: false,
  fallback: ["Madarik Arabic Fallback", "system-ui", "Tahoma", "sans-serif"],
});

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.NEXT_PUBLIC_SITE_URL),
  title: {
    default: "مدارك",
    template: "%s | مدارك",
  },
  description: MADARIK_DISCLAIMER,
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
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ar" dir="rtl" className={`${fontSans.variable} antialiased`}>
      <body className="flex min-h-dvh flex-col overflow-x-clip">
        <DirectionProvider dir="rtl">
          {/* The provider wraps the whole tree, header included: the account
              menu clears cached account data at sign-out (P2.4). */}
          <QueryProvider>
            <Suspense fallback={null}>
              <ServerSessionBridge />
            </Suspense>
            <SiteHeader
              accountMenu={
                <Suspense
                  fallback={
                    <Skeleton className="size-11 rounded-full" aria-hidden="true" />
                  }
                >
                  <ServerAccountMenu />
                </Suspense>
              }
            />
            <main className="flex flex-1 flex-col">{children}</main>
            <SiteFooter />
            <FirstVisitTracker />
          </QueryProvider>
        </DirectionProvider>
      </body>
    </html>
  );
}
