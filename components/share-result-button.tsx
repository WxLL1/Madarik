"use client";

import { Share2Icon } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { trackShareClicked } from "@/lib/analytics/track-analytics-event";
import type { AnalyticsShareTarget } from "@/lib/api/event-schemas";
import type { CivilDate } from "@/lib/game/riyadh-date";

function isShareAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

interface ShareResultButtonProps {
  readonly game: AnalyticsShareTarget;
  readonly buildText: () => string;
  readonly puzzleDate?: CivilDate;
  readonly label?: string;
  readonly variant?: "default" | "outline" | "secondary";
  readonly size?: "default" | "lg";
  readonly className?: string;
}

/**
 * Shared spoiler-free share button across all 8 games and /profile rank
 * milestones (E3.3): emits `share_clicked` per game, prefers Web Share API,
 * and falls back cleanly to clipboard copy with Arabic toast confirmation.
 */
export function ShareResultButton({
  game,
  buildText,
  puzzleDate,
  label = "مشاركة النتيجة",
  variant = "default",
  size = "lg",
  className = "h-11 min-w-36",
}: ShareResultButtonProps) {
  const handleShare = async () => {
    trackShareClicked(game, puzzleDate ? { puzzleDate } : undefined);

    const text = buildText();

    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ text });
        return;
      } catch (error) {
        if (isShareAbort(error)) {
          return;
        }
      }
    }

    try {
      await navigator.clipboard.writeText(text);
      toast.success("نُسِخت نتيجتك.");
    } catch {
      toast.error("تعذّر نسخ النتيجة. حاول مرة أخرى.");
    }
  };

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      className={className}
      onClick={() => void handleShare()}
    >
      <Share2Icon data-icon="inline-start" aria-hidden="true" />
      {label}
    </Button>
  );
}
