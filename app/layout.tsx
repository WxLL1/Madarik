import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Arabic } from "next/font/google";

import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { QueryProvider } from "@/components/query-provider";
import { DirectionProvider } from "@/components/ui/direction";
import { Toaster } from "@/components/ui/sonner";
import { publicEnv } from "@/lib/env";
import "./globals.css";

const fontSans = IBM_Plex_Sans_Arabic({
  variable: "--font-sans",
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const DESCRIPTION =
  "منصّة عربية مجانية للتحدّيات الذهنية اليومية القصيرة، للترفيه لا أكثر.";

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.NEXT_PUBLIC_SITE_URL),
  title: {
    default: "مدارك",
    template: "%s | مدارك",
  },
  description: DESCRIPTION,
  openGraph: {
    type: "website",
    siteName: "مدارك",
    locale: "ar",
    url: "/",
    title: "مدارك",
    description: DESCRIPTION,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ar" dir="rtl" className={`${fontSans.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <DirectionProvider dir="rtl">
          <SiteHeader />
          <main className="flex flex-1 flex-col">
            <QueryProvider>{children}</QueryProvider>
          </main>
          <SiteFooter />
          <Toaster position="bottom-center" />
        </DirectionProvider>
      </body>
    </html>
  );
}
