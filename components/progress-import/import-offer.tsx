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
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import { ME_QUERY_KEY, useMe } from "@/lib/hooks/use-me";
import { readLegacyPhase1Snapshot } from "@/lib/progress-import/legacy-phase1-snapshot";

/** A never-firing subscribe used only to expose the hydration boundary as a
 *  snapshot: false on the server, true on the client after hydration. */
function subscribeNoop(onStoreChange: () => void): () => void {
  void onStoreChange;
  return () => undefined;
}

/**
 * The one-time import offer (PRD §5.6): when a signed-in user lands here with
 * an account that holds no progress and a device that carries Phase 1 local
 * data, they are offered to import it — best streak, matrix best, finished
 * daily records within 90 days. Everything is zod-validated on the way in,
 * the server re-verifies eligibility, and the offer runs once per device: an
 * import, or an explicit skip, marks the device and it is never asked again.
 * No transient failure ever marks the device.
 */
export function ImportOffer() {
  const puzzleDate = useRiyadhToday();
  const { user, isPending: sessionPending } = useMadarikSession();
  const me = useMe();
  const queryClient = useQueryClient();

  const [dismissed, setDismissed] = useState(false);
  const [failureCode, setFailureCode] = useState<string | null>(null);

  /* True only after hydration (the server snapshot stays false): the device
   * marker and the local snapshot are browser facts and must not render
   * during prerender. useSyncExternalStore makes the gate itself
   * hydration-safe — no setState-in-effect cascade. */
  const mounted = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );

  const payload = useMemo<ProgressImportRequest | null>(() => {
    if (!mounted || puzzleDate === null) {
      return null;
    }

    /* The Phase 1 snapshot comes from the device's legacy staging copy (the
     * store no longer persists progress). Read once per offer: the import is
     * a one-time bridge of Phase 1 data, not a live view. */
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
          // The account already holds progress: nothing to import, and the
          // device must never be asked again.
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
    sessionPending ||
    user === null ||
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
