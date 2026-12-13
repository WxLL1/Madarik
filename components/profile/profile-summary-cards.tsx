"use client";

import { Fragment } from "react";
import Link from "next/link";
import {
  CheckCircle2Icon,
  ChevronRightIcon,
  ClockIcon,
  FlameIcon,
  SparklesIcon,
} from "lucide-react";

import { ShareResultButton } from "@/components/share-result-button";
import { StreakSummary } from "@/components/streak-summary";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { publicEnv } from "@/lib/env";
import { buildRankMilestoneShareText } from "@/lib/game/share";
import type { ProfilePageState } from "@/lib/profile/profile-view";

type ReadyProfileState = Extract<ProfilePageState, { readonly kind: "ready" }>;

interface ProfileSummaryCardsProps {
  readonly state: ReadyProfileState;
  readonly totalXpNumber: number;
}

export function ProfileSummaryCards({
  state,
  totalXpNumber,
}: ProfileSummaryCardsProps) {
  return (
    <section
      aria-label="ملخّص الرتبة والسلسلة"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2"
    >
      <div className="flex flex-col justify-between gap-4 rounded-xl border bg-card p-5">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-sm font-medium leading-relaxed text-muted-foreground">
              <SparklesIcon className="size-4 text-primary" aria-hidden="true" />
              <span>نقاط الخبرة والرتبة</span>
            </span>
            <span className="text-xs leading-relaxed text-muted-foreground">
              اليوم:{" "}
              <bdi className="font-medium text-foreground tabular-nums">
                {state.xp.todayText}
              </bdi>{" "}
              / <bdi className="tabular-nums">{state.xp.dailyCapText}</bdi>
            </span>
          </div>

          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-xl font-bold leading-snug text-foreground">
              {state.rank.name}
            </p>
            <p className="text-sm font-semibold leading-relaxed text-foreground">
              <bdi className="tabular-nums">{state.xp.totalText}</bdi>{" "}
              <span className="font-normal text-muted-foreground">نقطة خبرة</span>
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <div
            role="progressbar"
            aria-label="التقدّم نحو الرتبة التالية"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={state.rank.percent}
            className="h-2.5 w-full overflow-hidden rounded-full bg-secondary"
          >
            <div
              className="h-full rounded-full bg-primary motion-safe:transition-[width]"
              style={{ width: `${state.rank.percent}%` }}
            />
          </div>

          {state.rank.isMaxRank ? (
            <p className="text-xs leading-relaxed text-muted-foreground">
              أعلى رتبة —{" "}
              <bdi className="font-medium text-foreground tabular-nums">
                {state.rank.currentXpText}
              </bdi>{" "}
              نقطة خبرة
            </p>
          ) : (
            <p className="text-xs leading-relaxed text-muted-foreground">
              <bdi className="font-medium text-foreground tabular-nums">
                {state.rank.currentXpText}
              </bdi>{" "}
              / <bdi className="tabular-nums">{state.rank.targetXpText}</bdi> نقطة حتى
              رتبة {state.rank.nextRankName}
            </p>
          )}

          <ShareResultButton
            game="profile_rank"
            label="مشاركة الرتبة"
            variant="outline"
            size="default"
            className="h-11 self-start"
            buildText={() =>
              buildRankMilestoneShareText({
                rankName: state.rank.name,
                totalXp: totalXpNumber,
                siteUrl: publicEnv.NEXT_PUBLIC_SITE_URL,
              })
            }
          />
        </div>
      </div>

      <div className="flex flex-col justify-between gap-4 rounded-xl border bg-card p-5">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-1.5 text-sm font-medium leading-relaxed text-muted-foreground">
            <FlameIcon className="size-4 text-primary" aria-hidden="true" />
            <span>السلسلة اليومية</span>
          </div>
          <StreakSummary
            current={state.streak.current}
            best={state.streak.best}
            lastDay={state.streak.lastDay}
            freezesAvailable={state.streak.freezesAvailable}
            timezone={state.timezone}
          />
        </div>

        <div className="flex flex-col gap-3">
          <Separator className="opacity-70" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold leading-snug text-foreground">
              تحدّي اليوم
            </span>
            {state.dailyChallenge.status === "done" ? (
              <Badge
                variant="secondary"
                className="h-6 bg-primary/10 px-2 text-xs text-primary"
              >
                <CheckCircle2Icon aria-hidden="true" />
                <span>
                  مكتمل (
                  <bdi dir="ltr" className="tabular-nums">
                    +{state.dailyChallenge.rewardXpText}
                  </bdi>{" "}
                  نقطة)
                </span>
              </Badge>
            ) : (
              <Badge variant="secondary" className="h-6 px-2 text-xs">
                <ClockIcon aria-hidden="true" />
                <span>
                  اختر أحد التحدّيَين ·{" "}
                  <bdi dir="ltr" className="tabular-nums">
                    +{state.dailyChallenge.rewardXpText}
                  </bdi>{" "}
                  نقطة
                </span>
              </Badge>
            )}
          </div>
          <div className="flex flex-col gap-2">
            {state.dailyChallenge.choices.map((choice) => (
              <Link
                key={choice.game}
                href={choice.href}
                className="flex min-h-11 items-center gap-3 rounded-lg bg-muted/40 px-3 py-2 outline-offset-2 motion-safe:transition-[background-color] focus-visible:outline-2 focus-visible:outline-ring [@media(hover:hover)_and_(pointer:fine)]:hover:bg-muted/70"
              >
                <p className="min-w-0 flex-1 text-xs leading-relaxed text-muted-foreground">
                  <span className="font-medium text-foreground">
                    {choice.gameTitleBidi ? (
                      <bdi>{choice.gameTitle}</bdi>
                    ) : (
                      choice.gameTitle
                    )}
                  </span>
                  :{" "}
                  {choice.parts.map((part, index) => (
                    <Fragment key={`${index}-${part.text}`}>
                      {index > 0 ? " " : null}
                      {part.bidi ? (
                        <bdi className="tabular-nums">{part.text}</bdi>
                      ) : (
                        part.text
                      )}
                    </Fragment>
                  ))}
                </p>
                <ChevronRightIcon
                  className="ms-auto size-4 shrink-0 text-primary rtl:-scale-x-100"
                  aria-hidden="true"
                />
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
