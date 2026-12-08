"use client";

import { useEffect } from "react";
import { RefreshCwIcon, TriangleAlertIcon } from "lucide-react";

import { MadarikMark } from "@/components/madarik-mark";
import { madarikFontSans } from "@/lib/fonts";
import "./globals.css";

function resolvePreferredScheme(): "light" | "dark" {
  try {
    const stored = window.localStorage.getItem("theme");
    if (stored === "dark" || stored === "light") {
      return stored;
    }
  } catch {
    // Ignore storage access errors in restricted contexts.
  }

  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export default function GlobalError({
  error,
  retry,
}: {
  readonly error: unknown;
  readonly retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
    const scheme = resolvePreferredScheme();
    document.documentElement.setAttribute("data-scheme", scheme);
    document.documentElement.style.colorScheme = scheme;
  }, [error]);

  return (
    <html
      lang="ar"
      dir="rtl"
      suppressHydrationWarning
      className={`${madarikFontSans.variable} antialiased`}
    >
      <body className="flex min-h-dvh flex-col overflow-x-clip bg-background text-foreground">
        <title>حدث خطأ غير متوقّع | مدارك</title>
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-5 px-4 py-10 text-center">
          <MadarikMark className="size-8" />

          <div className="flex size-14 items-center justify-center rounded-2xl border border-destructive/25 bg-destructive/10 text-destructive">
            <TriangleAlertIcon className="size-7" aria-hidden="true" />
          </div>

          <div className="flex flex-col gap-2">
            <h1 className="text-2xl font-bold leading-snug">حدث خطأ غير متوقّع</h1>
            <p className="text-sm leading-relaxed text-muted-foreground">
              واجهت الصفحة خللًا أثناء التحميل. يمكنك إعادة المحاولة أو العودة إلى
              الرئيسية.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => retry()}
              className="inline-flex h-11 min-w-36 touch-manipulation items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground outline-none motion-safe:transition-colors hover:bg-primary/85 focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <RefreshCwIcon className="size-4" aria-hidden="true" />
              إعادة المحاولة
            </button>
            {/* Full document navigation guarantees recovery if the root layout errored. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a
              href="/"
              className="inline-flex h-11 min-w-40 touch-manipulation items-center justify-center rounded-lg border border-border bg-background px-4 text-sm font-medium text-foreground outline-none motion-safe:transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              العودة إلى الرئيسية
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
