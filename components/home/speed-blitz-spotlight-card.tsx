"use client";

import { Fragment } from "react";
import Link from "next/link";
import { ChevronRightIcon, ZapIcon } from "lucide-react";

import { BidiText } from "@/components/bidi-text";
import { Badge } from "@/components/ui/badge";
import {
  formatHomeGameCardProgress,
  SPEED_BLITZ_HOME_CARD,
} from "@/lib/home/game-cards";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import { useMe } from "@/lib/hooks/use-me";

/**
 * Accent-forward card linking directly to Weekend Speed Blitz above the
 * weekly / XP leaderboards section.
 */
export function SpeedBlitzSpotlightCard() {
  const { user } = useMadarikSession();
  const me = useMe();
  const signedInData = user !== null ? me.data : undefined;
  const progress = formatHomeGameCardProgress("speed_blitz", signedInData);

  return (
    <Link
      href={SPEED_BLITZ_HOME_CARD.href}
      prefetch={false}
      className="flex min-h-11 touch-manipulation flex-col gap-3 rounded-lg border border-primary/45 bg-primary/5 px-4 py-4 outline-offset-2 motion-safe:transition-[color,background-color,border-color] focus-visible:outline-2 focus-visible:outline-ring lg:h-full [@media(hover:hover)_and_(pointer:fine)]:hover:border-primary/70 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-primary/10"
    >
      <div className="flex items-center gap-2">
        <span className="text-2xl font-semibold leading-snug text-primary">
          {SPEED_BLITZ_HOME_CARD.title}
        </span>
        {SPEED_BLITZ_HOME_CARD.badgeNumber !== null &&
        SPEED_BLITZ_HOME_CARD.badgeUnit !== null ? (
          <Badge variant="default" className="tabular-nums">
            <ZapIcon aria-hidden="true" />
            <bdi className="tabular-nums">{SPEED_BLITZ_HOME_CARD.badgeNumber}</bdi>{" "}
            {SPEED_BLITZ_HOME_CARD.badgeUnit}
          </Badge>
        ) : null}
        <ChevronRightIcon
          className="ms-auto size-4 shrink-0 text-primary rtl:-scale-x-100"
          aria-hidden="true"
        />
      </div>

      <p className="leading-relaxed text-muted-foreground">
        <BidiText segments={SPEED_BLITZ_HOME_CARD.descriptionParts} />
      </p>

      {progress !== null ? (
        <p className="mt-auto pt-1 text-xs leading-relaxed text-muted-foreground">
          {progress.prefix}{" "}
          <bdi className="font-medium text-foreground tabular-nums">
            {progress.numberText}
          </bdi>
          {progress.suffix !== null ? ` ${progress.suffix}` : null}
        </p>
      ) : (
        <p className="mt-auto pt-1 text-xs leading-relaxed text-muted-foreground">
          {SPEED_BLITZ_HOME_CARD.formatTag.map((part, index) => (
            <Fragment key={`${index}-${part.text}`}>
              {index > 0 ? " " : null}
              {part.bidi ? <bdi className="tabular-nums">{part.text}</bdi> : part.text}
            </Fragment>
          ))}
        </p>
      )}
    </Link>
  );
}
