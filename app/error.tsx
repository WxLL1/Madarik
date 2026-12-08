"use client";

import { useEffect } from "react";
import Link from "next/link";
import { RefreshCwIcon, TriangleAlertIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function ErrorPage({
  error,
  retry,
}: {
  readonly error: unknown;
  readonly retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <section
      aria-label="حدث خطأ غير متوقّع"
      className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-5 px-4 py-10 text-center"
    >
      <div className="flex size-14 items-center justify-center rounded-2xl border border-destructive/25 bg-destructive/10 text-destructive">
        <TriangleAlertIcon className="size-7" aria-hidden="true" />
      </div>

      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold leading-snug">حدث خطأ غير متوقّع</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          تعذّر عرض هذه الصفحة الآن. يمكنك إعادة المحاولة أو العودة إلى الرئيسية.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button
          type="button"
          size="lg"
          className="h-11 min-w-36"
          onClick={() => retry()}
        >
          <RefreshCwIcon data-icon="inline-start" aria-hidden="true" />
          إعادة المحاولة
        </Button>
        <Button asChild variant="outline" size="lg" className="h-11 min-w-40">
          <Link href="/">العودة إلى الرئيسية</Link>
        </Button>
      </div>
    </section>
  );
}
