"use client";

import type { MouseEvent, ReactNode } from "react";
import Link from "next/link";
import { SparklesIcon, TrophyIcon, ZapIcon } from "lucide-react";
import { cn } from "cn";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { AuthCtaSurface } from "@/lib/api/event-schemas";
import type { GameKey } from "@/lib/progression/daily-challenges";

export interface GuestSavePromptProps {
  /** Destination auth link with `?next=` preservation (e.g. `/signin?next=/daily`). */
  readonly signInHref?: string;
  /** Potential base + daily-challenge XP unlocked if this run is saved. */
  readonly potentialXp?: number | null;
  /** Daily-challenge bonus portion included in `potentialXp`, if qualified. */
  readonly challengeBonusXp?: number | null;
  /** Provisional Top-20 weekly Speed Blitz rank unlocked by this run. */
  readonly potentialBlitzRank?: number | null;
  /** Optional concise note (for instance claim availability duration). */
  readonly extraNote?: ReactNode | null;
  /** Set true inside an existing card surface so borders never nest. */
  readonly embedded?: boolean;
  /** Analytics attribution surface for `auth_cta_clicked`. */
  readonly surface?: AuthCtaSurface;
  /** Analytics attribution game when inside a game result screen. */
  readonly game?: GameKey;
  /** Whether clicking the CTA claims a prepared guest run after OAuth. */
  readonly action?: "signin" | "claim_and_signin";
  /** Optional click callback (for persisting signed run proof to sessionStorage). */
  readonly onSignInClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
  readonly className?: string;
}

/**
 * Reusable guest-to-account conversion prompt (PRD §5.6, E3.1):
 * - Bare form on passive surfaces: displays the pinned honest guest notice.
 * - Contextual conversion form on result screens: highlights real potential
 *   XP / Blitz leaderboard rank unlocked by the just-finished run and points
 *   to `/signin?next=<currentPath>` while staying free of forbidden claims.
 */
export function GuestSavePrompt({
  signInHref,
  potentialXp = null,
  challengeBonusXp = null,
  potentialBlitzRank = null,
  extraNote = null,
  embedded = false,
  surface = "result_guest_prompt",
  game,
  action = "signin",
  onSignInClick,
  className,
}: GuestSavePromptProps) {
  const hasContext =
    signInHref !== undefined ||
    (potentialXp !== null && potentialXp > 0) ||
    potentialBlitzRank !== null;

  if (!hasContext) {
    return (
      <p className={cn("text-sm leading-relaxed text-muted-foreground", className)}>
        سجّل الدخول لحفظ تقدّمك ونقاطك والمشاركة في لوحة الصدارة.
      </p>
    );
  }

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    void import("@/lib/analytics/track-analytics-event").then(
      ({ trackAuthCtaClicked }) => {
        trackAuthCtaClicked({
          surface,
          action,
          ...(game !== undefined ? { game } : {}),
        });
      },
    );
    onSignInClick?.(event);
  };

  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-xl bg-primary/5 p-4 text-start",
        embedded ? "" : "border border-primary/25",
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        {potentialXp !== null && potentialXp > 0 && (
          <Badge
            variant="secondary"
            className="h-7 gap-1 bg-primary/15 px-2.5 text-xs font-semibold text-primary tabular-nums"
          >
            <SparklesIcon className="size-3.5" aria-hidden="true" />
            <span>
              +<bdi>{potentialXp}</bdi> نقطة خبرة متاحة للحفظ
            </span>
          </Badge>
        )}

        {challengeBonusXp !== null && challengeBonusXp > 0 && (
          <Badge variant="outline" className="h-7 gap-1 px-2.5 text-xs tabular-nums">
            <ZapIcon className="size-3.5 text-primary" aria-hidden="true" />
            <span>
              تشمل +<bdi>{challengeBonusXp}</bdi> مكافأة تحدّي اليوم
            </span>
          </Badge>
        )}

        {potentialBlitzRank !== null && (
          <Badge variant="outline" className="h-7 gap-1 px-2.5 text-xs tabular-nums">
            <TrophyIcon className="size-3.5 text-primary" aria-hidden="true" />
            <span>
              تأهّل للمركز #<bdi>{potentialBlitzRank}</bdi> أسبوعيًا
            </span>
          </Badge>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <p className="text-sm font-semibold leading-relaxed text-foreground">
          {action === "claim_and_signin"
            ? "احفظ نتيجة هذه الجولة في حسابك"
            : "سجّل الدخول لحفظ تقدّمك"}
        </p>
        <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
          {extraNote ?? "سجّل الدخول لحفظ تقدّمك ونقاطك والمشاركة في لوحة الصدارة."}
        </p>
      </div>

      {signInHref !== undefined && (
        <div>
          <Button asChild variant="default" size="lg" className="h-11 min-w-40">
            <Link href={signInHref} prefetch={false} onClick={handleClick}>
              تسجيل الدخول
            </Link>
          </Button>
        </div>
      )}
    </div>
  );
}
