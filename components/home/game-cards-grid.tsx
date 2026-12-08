"use client";

import { Fragment } from "react";
import Link from "next/link";
import { ChevronRightIcon } from "lucide-react";

import { BidiText } from "@/components/bidi-text";
import {
  BRAIN_CHALLENGE_CARDS,
  formatHomeGameCardProgress,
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
 * Brain Challenge six-card directory (`الربط اللغوي` first, followed by the
 * five always-available puzzles) on clean moon-sand cards.
 */
export function GameCardsGrid() {
  const { user } = useMadarikSession();
  const me = useMe();
  const signedInData = user !== null ? me.data : undefined;

  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {BRAIN_CHALLENGE_CARDS.map((card) => {
        const progress = formatHomeGameCardProgress(card.key, signedInData);

        return (
          <li key={card.key} className="flex">
            <Link
              href={card.href}
              prefetch={false}
              className="flex min-h-11 flex-1 touch-manipulation flex-col gap-2 rounded-lg border bg-card px-4 py-4 outline-offset-2 motion-safe:transition-[color,background-color,border-color] focus-visible:outline-2 focus-visible:outline-ring [@media(hover:hover)_and_(pointer:fine)]:hover:bg-muted/50"
            >
              <div className="flex items-center gap-2">
                <span className="text-lg font-semibold leading-snug text-foreground">
                  {card.titleBidi ? <bdi>{card.title}</bdi> : card.title}
                </span>
                <ChevronRightIcon
                  className="ms-auto size-4 shrink-0 text-primary rtl:-scale-x-100"
                  aria-hidden="true"
                />
              </div>

              <p className="text-sm leading-relaxed text-muted-foreground">
                <BidiText segments={card.descriptionParts} />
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
