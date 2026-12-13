"use client";

import { HeartIcon } from "lucide-react";
import { cn } from "cn";

interface LivesHeartsProps {
  readonly lives: number;
  readonly maxLives: number;
}

/**
 * Accessible remaining-lives indicator pairing a screen-reader counter with
 * filled/hollow hearts (never color-only).
 */
export function LivesHearts({ lives, maxLives }: LivesHeartsProps) {
  return (
    <div>
      <span className="sr-only">
        الأرواح: <bdi>{lives}</bdi> من <bdi>{maxLives}</bdi>
      </span>
      <span className="flex items-center gap-1" aria-hidden="true">
        {Array.from({ length: maxLives }, (_, index) => (
          <HeartIcon
            key={index}
            className={cn(
              "size-4",
              index < lives ? "fill-primary text-primary" : "fill-muted text-border",
            )}
          />
        ))}
      </span>
    </div>
  );
}
