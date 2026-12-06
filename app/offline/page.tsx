import type { Metadata } from "next";
import Link from "next/link";
import { WifiOffIcon } from "lucide-react";

import { OfflineRetryButton } from "@/components/pwa/offline-retry-button";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "غير متصل بالإنترنت",
  robots: {
    index: false,
    follow: false,
  },
};

export default function OfflinePage() {
  return (
    <section className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-5 px-4 py-10 text-center">
      <div className="flex size-14 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10 text-primary">
        <WifiOffIcon className="size-7" aria-hidden="true" />
      </div>

      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold leading-snug">لا يوجد اتصال بالإنترنت</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          تعذّر الاتصال بالشبكة حاليًا. تحقّق من اتصالك بالإنترنت ثم أعد المحاولة لمتابعة
          التحدّيات.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <OfflineRetryButton />
        <Button asChild variant="outline" size="lg" className="h-11 min-w-36">
          <Link href="/">العودة للرئيسية</Link>
        </Button>
      </div>
    </section>
  );
}
