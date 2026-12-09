"use client";

import { useState } from "react";
import {
  CheckIcon,
  CopyIcon,
  ExternalLinkIcon,
  Share2Icon,
  SwordsIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { trackDuelCreated } from "@/lib/analytics/track-analytics-event";
import {
  createFriendChallengeResponseSchema,
  type CreateFriendChallengeRequest,
  type CreateFriendChallengeResponse,
} from "@/lib/api/friend-challenges-schemas";
import {
  GamePostError,
  getGamePostMessage,
  postGameJson,
} from "@/lib/api/game-post";

interface CreateDuelPanelProps {
  readonly payload: CreateFriendChallengeRequest;
  readonly signedIn: boolean;
  readonly buttonLabel?: string;
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

/**
 * Generates a 7-day shareable friend duel link (`POST /api/challenges`) for
 * Speed Blitz, Word Connections, Sudoku, or Logic Grid and offers 1-tap
 * WhatsApp, X, Web Share, and clipboard copy actions (E9.1).
 */
export function CreateDuelPanel({
  payload,
  signedIn,
  buttonLabel = "تحدَّ صديقًا",
}: CreateDuelPanelProps) {
  const [pending, setPending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [created, setCreated] = useState<CreateFriendChallengeResponse | null>(null);
  const [copied, setCopied] = useState(false);

  const handleCreateDuel = async () => {
    if (pending) {
      return;
    }
    setPending(true);
    setErrorMessage(null);

    try {
      const response = await postGameJson(
        "/api/challenges",
        payload,
        createFriendChallengeResponseSchema,
      );
      setCreated(response);
      trackDuelCreated({ game: payload.game, signedIn });
    } catch (error) {
      const message =
        error instanceof GamePostError
          ? getGamePostMessage(error.code)
          : getGamePostMessage("INTERNAL_ERROR");
      setErrorMessage(message);
    } finally {
      setPending(false);
    }
  };

  const handleCopyUrl = async () => {
    if (created === null) {
      return;
    }
    try {
      await navigator.clipboard.writeText(created.url);
      setCopied(true);
      toast.success("نُسِخ رابط التحدّي.");
      window.setTimeout(() => setCopied(false), 2_000);
    } catch {
      toast.error("تعذّر نسخ الرابط. حاول مرة أخرى.");
    }
  };

  const handleWebShare = async () => {
    if (created === null) {
      return;
    }
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ text: created.shareText });
        return;
      } catch (error) {
        if (isAbortError(error)) {
          return;
        }
      }
    }
    await handleCopyUrl();
  };

  if (created === null) {
    return (
      <div className="flex flex-col gap-2">
        <Button
          type="button"
          variant="secondary"
          size="lg"
          className="h-11 min-w-36 self-start"
          disabled={pending}
          onClick={() => void handleCreateDuel()}
        >
          {pending ? (
            <Spinner aria-hidden="true" data-icon="inline-start" />
          ) : (
            <SwordsIcon aria-hidden="true" data-icon="inline-start" />
          )}
          {pending ? "جارٍ تجهيز رابط التحدّي…" : buttonLabel}
        </Button>

        {errorMessage !== null && (
          <Alert variant="destructive">
            <TriangleAlertIcon aria-hidden="true" />
            <AlertTitle>{errorMessage}</AlertTitle>
          </Alert>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <SwordsIcon className="size-4 shrink-0 text-primary" aria-hidden="true" />
          <span>رابط التحدّي جاهز!</span>
        </div>
        <span className="text-xs leading-relaxed text-muted-foreground">
          صالح لمدة <bdi className="tabular-nums">7</bdi> أيام · اللغز نفسه تمامًا
        </span>
      </div>

      <p
        dir="ltr"
        className="overflow-x-auto rounded-lg border bg-background px-3 py-2 font-mono text-xs text-foreground"
      >
        {created.url}
      </p>

      <div className="flex flex-wrap gap-2">
        <Button asChild size="lg" className="h-11 min-w-28">
          <a href={created.whatsappUrl} target="_blank" rel="noopener noreferrer">
            <ExternalLinkIcon aria-hidden="true" data-icon="inline-start" />
            واتساب
          </a>
        </Button>

        <Button asChild variant="outline" size="lg" className="h-11 min-w-28">
          <a href={created.xUrl} target="_blank" rel="noopener noreferrer">
            <ExternalLinkIcon aria-hidden="true" data-icon="inline-start" />
            منصّة <bdi>X</bdi>
          </a>
        </Button>

        <Button
          type="button"
          variant="outline"
          size="lg"
          className="h-11 min-w-28"
          onClick={() => void handleCopyUrl()}
        >
          {copied ? (
            <CheckIcon aria-hidden="true" data-icon="inline-start" />
          ) : (
            <CopyIcon aria-hidden="true" data-icon="inline-start" />
          )}
          {copied ? "تم النسخ" : "نسخ الرابط"}
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="lg"
          className="h-11 min-w-28"
          onClick={() => void handleWebShare()}
        >
          <Share2Icon aria-hidden="true" data-icon="inline-start" />
          مشاركة
        </Button>
      </div>
    </div>
  );
}
