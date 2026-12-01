"use client";

import { Fragment } from "react";
import Link from "next/link";
import { ChevronRightIcon, ZapIcon } from "lucide-react";
import { cn } from "cn";

import { Badge } from "@/components/ui/badge";
import {
  formatHomeGameCardProgress,
  HOME_GAME_CARDS,
  type HomeGameCardTagPart,
} from "@/lib/home/game-cards";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import { useMe } from "@/lib/hooks/use-me";

function CardFormatLine({ parts }: { readonly parts: readonly HomeGameCardTagPart[] }) {
  return (
    <p className="mt-auto pt-1 text-xs leading-relaxed text-muted-foreground">
      {parts.map((part, index) => (
        <Fragment key={`${index}-${part.text}`}>
          {index > 0 ? " " : null}
          {part.bidi ? <bdi className="tabular-nums">{part.text}</bdi> : part.text}
        </Fragment>
      ))}
    </p>
  );
}

/**
 * Brain Challenge seven-card directory (PRD §5.17, docs/design.md):
 * full-card RTL links on moon-sand surfaces with indigo chevrons, and one
 * dedicated accent-forward indigo card for Weekend Speed Blitz. Signed-in
 * players see their server-recorded best/solve metric once loaded.
 */
export function GameCardsGrid() {
  const { user } = useMadarikSession();
  const me = useMe();
  const signedInData = user !== null ? me.data : undefined;

  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {HOME_GAME_CARDS.map((card) => {
        const progress = formatHomeGameCardProgress(card.key, signedInData);

        return (
          <li key={card.key} className={cn(card.featured && "sm:col-span-2")}>
            <Link
              href={card.href}
              className={cn(
                "flex h-full min-h-11 flex-col gap-2 rounded-lg border px-4 py-4 outline-offset-2 motion-safe:transition-[color,background-color,border-color] focus-visible:outline-2 focus-visible:outline-ring",
                card.featured
                  ? "border-primary/45 bg-primary/5 [@media(hover:hover)_and_(pointer:fine)]:hover:border-primary/70 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-primary/10"
                  : "bg-card [@media(hover:hover)_and_(pointer:fine)]:hover:bg-muted/50",
              )}
            >
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "text-lg font-semibold leading-snug",
                    card.featured ? "text-primary" : "text-foreground",
                  )}
                >
                  {card.titleBidi ? <bdi>{card.title}</bdi> : card.title}
                </span>
                {card.badgeNumber !== null && card.badgeUnit !== null ? (
                  <Badge variant="default" className="tabular-nums">
                    <ZapIcon aria-hidden="true" />
                    <bdi className="tabular-nums">{card.badgeNumber}</bdi>{" "}
                    {card.badgeUnit}
                  </Badge>
                ) : null}
                <ChevronRightIcon
                  className="ms-auto size-4 shrink-0 text-primary rtl:-scale-x-100"
                  aria-hidden="true"
                />
              </div>

              <p className="text-sm leading-relaxed text-muted-foreground">
                {card.description}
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
                <CardFormatLine parts={card.formatTag} />
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
