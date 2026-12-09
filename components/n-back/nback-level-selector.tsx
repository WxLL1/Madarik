"use client";

import { LockIcon } from "lucide-react";
import Link from "next/link";
import { cn } from "cn";

import { Button } from "@/components/ui/button";
import { isNBackLevelUnlocked, NBACK_LEVELS, type NBackLevel } from "@/lib/game/n-back";
import { formatRemainingNBackSessionsPhrase } from "@/lib/n-back/fetch-nback-state";
import { NBACK_PROMOTION_ACCURACY } from "@/lib/progression/adaptive";

interface NBackLevelSelectorProps {
  readonly selectedLevel: NBackLevel;
  readonly unlockedLevel: NBackLevel;
  readonly sessionsRemainingToPromote: number;
  readonly signedIn: boolean;
  readonly statsPending: boolean;
  readonly disabled?: boolean;
  readonly onSelectLevel: (level: NBackLevel) => void;
}

function lockedAriaDetail(
  signedIn: boolean,
  statsPending: boolean,
  remaining: number,
): string {
  if (!signedIn) {
    return "مقفل للضيوف، يتطلب تسجيل الدخول";
  }
  if (statsPending) {
    return "جارٍ التحقّق من حالة الفتح";
  }
  return `مقفل، يتبقّى ${formatRemainingNBackSessionsPhrase(remaining)} من 2-Back بدقة ${NBACK_PROMOTION_ACCURACY}% أو أعلى`;
}

/**
 * Adaptive N-Back level selector (PRD §5.14): 2-Back → 3-Back. Locked 3-Back
 * carries a lock icon, disabled semantics, and explicit remaining-session copy
 * so status never relies on color alone.
 */
export function NBackLevelSelector({
  selectedLevel,
  unlockedLevel,
  sessionsRemainingToPromote,
  signedIn,
  statsPending,
  disabled = false,
  onSelectLevel,
}: NBackLevelSelectorProps) {
  return (
    <div className="flex flex-col gap-2">
      <div role="group" aria-label="مستوى N-Back" className="grid grid-cols-2 gap-2">
        {NBACK_LEVELS.map((level) => {
          const unlocked = isNBackLevelUnlocked(level, unlockedLevel);
          const selected = selectedLevel === level;

          return (
            <Button
              key={level}
              type="button"
              variant={selected ? "default" : "outline"}
              size="lg"
              disabled={disabled || !unlocked}
              aria-pressed={unlocked ? selected : undefined}
              aria-label={
                unlocked
                  ? `مستوى ${level}-Back`
                  : `مستوى ${level}-Back، ${lockedAriaDetail(signedIn, statsPending, sessionsRemainingToPromote)}`
              }
              onClick={() => onSelectLevel(level)}
              className={cn(
                "h-11 justify-center",
                !unlocked && "bg-muted/50 text-muted-foreground",
              )}
            >
              {!unlocked && <LockIcon data-icon="inline-start" aria-hidden="true" />}
              <bdi className="tabular-nums">{level}-Back</bdi>
            </Button>
          );
        })}
      </div>

      {statsPending ? null : !signedIn ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-primary/5 px-3 py-2 text-xs">
          <p className="leading-relaxed text-muted-foreground">
            المستوى <bdi className="tabular-nums">3-Back</bdi> مقفل للضيوف.
          </p>
          <Button asChild variant="outline" size="lg" className="h-11">
            <Link
              href="/signin?next=/n-back"
              prefetch={false}
              onClick={() => {
                void import("@/lib/analytics/track-analytics-event").then(
                  ({ trackAuthCtaClicked }) => {
                    trackAuthCtaClicked({
                      surface: "locked_tier_nback",
                      action: "signin",
                      game: "n_back",
                    });
                  },
                );
              }}
            >
              تسجيل الدخول لفتحه
            </Link>
          </Button>
        </div>
      ) : unlockedLevel < 3 ? (
        <p className="text-xs leading-relaxed text-muted-foreground">
          لفتح <bdi className="tabular-nums">3-Back</bdi>: يتبقّى{" "}
          <bdi className="tabular-nums">
            {formatRemainingNBackSessionsPhrase(sessionsRemainingToPromote)}
          </bdi>{" "}
          من <bdi className="tabular-nums">2-Back</bdi> بدقة{" "}
          <bdi className="tabular-nums">{NBACK_PROMOTION_ACCURACY}%</bdi> أو أعلى.
        </p>
      ) : (
        <p className="text-xs leading-relaxed text-muted-foreground">
          المستوى <bdi className="tabular-nums">3-Back</bdi> مفتوح، ويمكنك دائمًا اختيار{" "}
          <bdi className="tabular-nums">2-Back</bdi>.
        </p>
      )}
    </div>
  );
}
