"use client";

import { AwardIcon, CheckCircle2Icon, LockIcon } from "lucide-react";
import { cn } from "cn";

import { BidiText } from "@/components/bidi-text";
import { Badge } from "@/components/ui/badge";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import type { ProfileAchievementsSummary } from "@/lib/profile/profile-view";

export function ProfileAchievementsSection({
  achievements,
}: {
  readonly achievements: ProfileAchievementsSummary;
}) {
  return (
    <section
      aria-labelledby="profile-achievements-heading"
      className="flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col gap-1">
          <h2
            id="profile-achievements-heading"
            className="text-xl font-semibold leading-snug"
          >
            الإنجازات
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            تُفتح الإنجازات تلقائيًا على الخادم عند استيفاء شروطها.
          </p>
        </div>
        <Badge variant="secondary" className="h-7 px-3 text-sm">
          <AwardIcon aria-hidden="true" />
          <span>
            <bdi className="tabular-nums">{achievements.unlockedCount}</bdi> /{" "}
            <bdi className="tabular-nums">{achievements.totalCount}</bdi>
          </span>
        </Badge>
      </div>

      {achievements.totalCount === 0 ? (
        <Empty className="border py-8">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <AwardIcon aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>لا توجد إنجازات معروضة حاليًا</EmptyTitle>
            <EmptyDescription>
              تظهر قائمة الإنجازات هنا فور توفّرها من الخادم.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {achievements.items.map((achievement) => (
            <li
              key={achievement.key}
              className={cn(
                "flex flex-col gap-2 rounded-xl border p-4",
                achievement.unlocked
                  ? "border-primary/35 bg-primary/5"
                  : "border-border bg-muted/30",
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  {achievement.unlocked ? (
                    <CheckCircle2Icon
                      aria-hidden="true"
                      className="size-5 shrink-0 text-primary"
                    />
                  ) : (
                    <LockIcon
                      aria-hidden="true"
                      className="size-4 shrink-0 text-muted-foreground"
                    />
                  )}
                  <h3
                    className={cn(
                      "text-base font-semibold leading-snug",
                      achievement.unlocked
                        ? "text-foreground"
                        : "text-muted-foreground",
                    )}
                  >
                    <BidiText segments={achievement.titleParts} />
                  </h3>
                </div>

                {achievement.unlocked ? (
                  <Badge
                    variant="secondary"
                    className="shrink-0 bg-primary/10 px-2 text-xs text-primary"
                  >
                    مفتوح
                  </Badge>
                ) : (
                  <Badge
                    variant="outline"
                    className="shrink-0 px-2 text-xs text-muted-foreground"
                  >
                    مقفل
                  </Badge>
                )}
              </div>

              <p
                className={cn(
                  "text-sm leading-relaxed",
                  achievement.unlocked ? "text-foreground/80" : "text-muted-foreground",
                )}
              >
                <BidiText segments={achievement.descriptionParts} />
              </p>

              {achievement.unlocked && achievement.unlockedDateText !== null && (
                <p className="mt-auto pt-1 text-xs leading-relaxed text-muted-foreground">
                  فُتح في <bdi>{achievement.unlockedDateText}</bdi>
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
