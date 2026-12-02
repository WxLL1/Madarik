"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CircleCheckIcon, DownloadIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  progressImportSummarySchema,
  type ProgressImportRequest,
} from "@/lib/api/import";
import { GamePostError, postGameJson } from "@/lib/api/game-post";
import { buildProgressImportPayload } from "@/lib/progress-import/build-import-payload";
import { hasServerProgress } from "@/lib/progress-import/import-eligibility";
import {
  markImportHandled,
  readImportHandled,
} from "@/lib/progress-import/import-device-marker";
import { useRiyadhToday } from "@/lib/daily/use-riyadh-today";
import { useMe } from "@/lib/hooks/use-me";
import { readLegacyPhase1Snapshot } from "@/lib/progress-import/legacy-phase1-snapshot";
import { ME_QUERY_KEY } from "@/lib/query-keys";

/** A never-firing subscribe used only to expose the hydration boundary as a
 *  snapshot: false on the server, true on the client after hydration. */
function subscribeNoop(onStoreChange: () => void): () => void {
  void onStoreChange;
  return () => undefined;
}

export function ImportOfferContent() {
  const puzzleDate = useRiyadhToday();
  const me = useMe();
  const queryClient = useQueryClient();

  const [dismissed, setDismissed] = useState(false);
  const [failureCode, setFailureCode] = useState<string | null>(null);

  const mounted = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );

  const payload = useMemo<ProgressImportRequest | null>(() => {
    if (!mounted || puzzleDate === null) {
      return null;
    }

    const snapshot = readLegacyPhase1Snapshot();
    if (snapshot === null) {
      return null;
    }

    return buildProgressImportPayload({ today: puzzleDate, snapshot });
  }, [mounted, puzzleDate]);

  const importMutation = useMutation({
    mutationFn: (request: ProgressImportRequest) =>
      postGameJson("/api/import", request, progressImportSummarySchema),
    onSuccess: () => {
      markImportHandled();
      void queryClient.invalidateQueries({ queryKey: [ME_QUERY_KEY] });
      void import("sonner").then(({ toast }) => {
        toast.success("تم استيراد تقدّمك إلى حسابك.");
      });
      setFailureCode(null);
    },
    onError: (error) => {
      if (error instanceof GamePostError) {
        if (error.code === "IMPORT_NOT_ELIGIBLE") {
          markImportHandled();
          setDismissed(true);
          return;
        }
        setFailureCode(error.code);
        return;
      }
      setFailureCode("INTERNAL_ERROR");
    },
  });

  const handleImport = () => {
    if (payload === null) {
      return;
    }
    setFailureCode(null);
    importMutation.mutate(payload);
  };

  const handleSkip = () => {
    markImportHandled();
    setDismissed(true);
  };

  if (
    me.data === undefined ||
    hasServerProgress(me.data) ||
    !mounted ||
    readImportHandled() ||
    dismissed ||
    payload === null
  ) {
    return null;
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border bg-card px-4 py-4">
      <h2 className="flex items-center gap-2 text-lg font-semibold leading-snug">
        <CircleCheckIcon aria-hidden="true" className="size-5" />
        تقدّم محفوظ على هذا الجهاز
      </h2>
      <p className="text-sm leading-relaxed text-muted-foreground">
        وجدنا على هذا الجهاز بيانات لغز اليوم وأفضل مستوى في التدريب وأفضل سلسلة من
        الاستخدام السابق. هل تريد استيرادها إلى حسابك؟
      </p>
      {failureCode !== null && (
        <p className="text-sm leading-relaxed text-destructive" role="alert">
          {getImportFailureMessage(failureCode)}
        </p>
      )}
      <div className="flex flex-wrap justify-start gap-2">
        <Button
          size="lg"
          className="h-11 min-w-32"
          onClick={handleImport}
          disabled={importMutation.isPending}
        >
          <DownloadIcon data-icon="inline-start" />
          {importMutation.isPending ? "جارٍ الاستيراد…" : "استيراد التقدّم"}
        </Button>
        <Button
          variant="outline"
          size="lg"
          className="h-11 min-w-32"
          onClick={handleSkip}
          disabled={importMutation.isPending}
        >
          تخطّي
        </Button>
      </div>
    </div>
  );
}

function getImportFailureMessage(code: string): string {
  if (code === "NETWORK_ERROR") {
    return "تعذّر الاتصال. تحقّق من شبكتك ثم أعد المحاولة.";
  }
  if (code === "RATE_LIMITED") {
    return "محاولات كثيرة جدًا. انتظر قليلًا ثم حاول مرة أخرى.";
  }
  if (code === "INVALID_PAYLOAD") {
    return "تعذّر استيراد البيانات المحفوظة على هذا الجهاز.";
  }
  return "حدث خطأ غير متوقع. حاول مرة أخرى لاحقًا.";
}
