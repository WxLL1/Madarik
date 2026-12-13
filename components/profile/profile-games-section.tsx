"use client";

import Link from "next/link";
import { ChevronRightIcon, ZapIcon } from "lucide-react";
import { cn } from "cn";

import { Badge } from "@/components/ui/badge";
import type { ProfileGameBest } from "@/lib/profile/profile-view";

export function ProfileGameBestsSection({
  gameBests,
}: {
  readonly gameBests: readonly ProfileGameBest[];
}) {
  return (
    <section aria-labelledby="profile-games-heading" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="profile-games-heading" className="text-xl font-semibold leading-snug">
          أفضل النتائج في الألعاب
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          سجلّك الشخصي المحفوظ في كل لعبة من ألعاب مدارك.
        </p>
      </div>

      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {gameBests.map((item) => (
          <li
            key={item.game}
            className={cn("flex", item.featured && "sm:col-span-2 lg:col-span-3")}
          >
            <Link
              href={item.href}
              className={cn(
                "flex min-h-11 flex-1 touch-manipulation flex-col gap-2 rounded-xl border p-4 outline-offset-2 motion-safe:transition-[color,background-color,border-color] focus-visible:outline-2 focus-visible:outline-ring",
                item.featured
                  ? "border-primary/45 bg-primary/5 [@media(hover:hover)_and_(pointer:fine)]:hover:border-primary/70 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-primary/10"
                  : "bg-card [@media(hover:hover)_and_(pointer:fine)]:hover:bg-muted/50",
              )}
            >
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "text-base font-semibold leading-snug",
                    item.featured ? "text-primary" : "text-foreground",
                  )}
                >
                  {item.titleBidi ? <bdi>{item.title}</bdi> : item.title}
                </span>
                {item.featured && (
                  <Badge variant="default" className="h-5 px-2 text-xs">
                    <ZapIcon aria-hidden="true" />
                    أسبوعي
                  </Badge>
                )}
                <ChevronRightIcon
                  className="ms-auto size-4 shrink-0 text-primary rtl:-scale-x-100"
                  aria-hidden="true"
                />
              </div>

              {item.hasData && item.primaryMetric !== null ? (
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {item.primaryMetric.prefix}{" "}
                    <bdi className="font-semibold text-foreground tabular-nums">
                      {item.primaryMetric.numberText}
                    </bdi>
                    {item.primaryMetric.suffix !== null
                      ? ` ${item.primaryMetric.suffix}`
                      : null}
                  </p>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.playsText !== null && (
                      <span className="text-xs leading-relaxed text-muted-foreground">
                        الجولات:{" "}
                        <bdi className="font-medium text-foreground tabular-nums">
                          {item.playsText}
                        </bdi>
                      </span>
                    )}
                    {item.detailBadges.map((badge) => (
                      <Badge
                        key={badge.text}
                        variant="secondary"
                        className="h-5 px-2 text-xs"
                      >
                        {badge.bidi ? (
                          <bdi className="tabular-nums">{badge.text}</bdi>
                        ) : (
                          badge.text
                        )}
                      </Badge>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="mt-auto pt-1 text-sm leading-relaxed text-muted-foreground">
                  لم تُسجَّل جولات بعد
                </p>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
