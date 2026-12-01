import { z } from "zod";

import { getGameProgress, type MeResponse } from "@/lib/api/me";
import { DAILY_PUZZLE_HOME_CARD, HOME_GAME_CARDS } from "@/lib/home/game-cards";
import {
  formatDailyChallengeDisplay,
  formatRankProgressDisplay,
  formatWesternInteger,
  resolveProfileIdentity,
  type ProfileStripDailyChallengeDisplay,
  type ProfileStripIdentity,
  type ProfileStripRankDisplay,
} from "@/lib/home/profile-strip";
import {
  getMeFetchMessage,
  isRetryableMeFetchErrorCode,
  type MeFetchErrorCode,
} from "@/lib/hooks/fetch-me";
import type { GameKey } from "@/lib/progression/daily-challenges";
import { DAILY_XP_CAP } from "@/lib/progression/xp";

const LONG_DATE_FORMAT = new Intl.DateTimeFormat("ar-u-nu-latn", {
  dateStyle: "long",
});

const MEDIUM_DATE_FORMAT = new Intl.DateTimeFormat("ar-u-nu-latn", {
  dateStyle: "medium",
});

const sudokuUnlockedSchema = z.object({
  "6": z.boolean().optional(),
  "9": z.boolean().optional(),
});

const nBackUnlockedSchema = z.object({
  level: z.number().int().min(2).max(3).optional(),
});

export interface ProfileGameBestMetric {
  readonly prefix: string;
  readonly numberText: string;
  readonly suffix: string | null;
}

export interface ProfileGameBestBadge {
  readonly text: string;
  readonly bidi: boolean;
}

export interface ProfileGameBest {
  readonly game: GameKey;
  readonly href: string;
  readonly title: string;
  readonly titleBidi: boolean;
  readonly featured: boolean;
  readonly hasData: boolean;
  readonly primaryMetric: ProfileGameBestMetric | null;
  readonly playsText: string | null;
  readonly detailBadges: readonly ProfileGameBestBadge[];
}

export interface ProfileBidiSegment {
  readonly text: string;
  readonly bidi: boolean;
}

const BIDI_TOKEN_PATTERN =
  /([0-9]+-[A-Za-z]+|[A-Za-z]+(?:-[A-Za-z0-9]+)*|[0-9]+(?:[×.,][0-9]+)*%?)/g;

/**
 * Splits Arabic text into plain segments and isolated bidi tokens (`3-Back`,
 * `6×6`, `80%`, bare numbers) so mixed LTR/numeric tokens inside RTL sentences
 * render in natural order when wrapped in `<bdi>`.
 */
export function splitArabicBidiTokens(text: string): readonly ProfileBidiSegment[] {
  if (!text) {
    return [];
  }

  const segments: ProfileBidiSegment[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(BIDI_TOKEN_PATTERN)) {
    const token = match[0];
    const start = match.index ?? 0;
    if (start > lastIndex) {
      segments.push({ text: text.slice(lastIndex, start), bidi: false });
    }
    segments.push({ text: token, bidi: true });
    lastIndex = start + token.length;
  }

  if (lastIndex < text.length) {
    segments.push({ text: text.slice(lastIndex), bidi: false });
  }

  return segments;
}

export interface ProfileAchievementItem {
  readonly key: string;
  readonly title: string;
  readonly titleParts: readonly ProfileBidiSegment[];
  readonly description: string;
  readonly descriptionParts: readonly ProfileBidiSegment[];
  readonly unlocked: boolean;
  readonly unlockedDateText: string | null;
}

export interface ProfileAchievementsSummary {
  readonly unlockedCount: number;
  readonly totalCount: number;
  readonly items: readonly ProfileAchievementItem[];
}

export type ProfilePageState =
  | { readonly kind: "loading" }
  | { readonly kind: "unauthorized"; readonly message: string }
  | {
      readonly kind: "error";
      readonly code: MeFetchErrorCode;
      readonly message: string;
      readonly retryable: boolean;
    }
  | {
      readonly kind: "ready";
      readonly identity: ProfileStripIdentity;
      readonly rank: ProfileStripRankDisplay;
      readonly xp: {
        readonly totalText: string;
        readonly todayText: string;
        readonly dailyCapText: string;
      };
      readonly streak: {
        readonly current: number;
        readonly best: number;
      };
      readonly dailyChallenge: ProfileStripDailyChallengeDisplay;
      readonly gameBests: readonly ProfileGameBest[];
      readonly achievements: ProfileAchievementsSummary;
    };

export interface ProfilePageInput {
  readonly sessionName: string | null | undefined;
  readonly meStatus: "pending" | "error" | "success";
  readonly meData: MeResponse | undefined;
  readonly meErrorCode?: MeFetchErrorCode;
}

/**
 * Formats an ISO date or timestamp using Western digits (`ar-u-nu-latn`),
 * returning null for invalid inputs so corrupted timestamps never crash UI.
 */
export function formatProfileDate(
  isoDate: string | null | undefined,
  style: "long" | "medium" = "long",
): string | null {
  if (!isoDate) {
    return null;
  }
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return style === "medium"
    ? MEDIUM_DATE_FORMAT.format(date)
    : LONG_DATE_FORMAT.format(date);
}

function buildGameBestForRow(
  game: GameKey,
  row: MeResponse["progress"][number] | undefined,
): Pick<ProfileGameBest, "hasData" | "primaryMetric" | "playsText" | "detailBadges"> {
  if (row === undefined || row.plays <= 0) {
    return {
      hasData: false,
      primaryMetric: null,
      playsText: null,
      detailBadges: [],
    };
  }

  const playsText = formatWesternInteger(row.plays);

  switch (game) {
    case "daily_puzzle":
      return {
        hasData: true,
        primaryMetric: {
          prefix: "أفضل نتيجة يومية:",
          numberText: `${Math.min(6, row.bestScore)}/6`,
          suffix: "مراحل",
        },
        playsText,
        detailBadges: [],
      };
    case "word_connections":
      return {
        hasData: true,
        primaryMetric: {
          prefix: "الألغاز المحلولة:",
          numberText: formatWesternInteger(row.solves),
          suffix: null,
        },
        playsText,
        detailBadges: [],
      };
    case "matrix":
      if (row.bestLevel <= 0) {
        return {
          hasData: true,
          primaryMetric: {
            prefix: "الجولات المسجّلة:",
            numberText: playsText,
            suffix: null,
          },
          playsText: null,
          detailBadges: [],
        };
      }
      return {
        hasData: true,
        primaryMetric: {
          prefix: "أفضل مستوى:",
          numberText: formatWesternInteger(row.bestLevel),
          suffix: null,
        },
        playsText,
        detailBadges: [],
      };
    case "sudoku": {
      const parsedUnlocks = sudokuUnlockedSchema.safeParse(row.unlocked);
      const unlockedSix = parsedUnlocks.success && parsedUnlocks.data["6"] === true;
      const unlockedNine = parsedUnlocks.success && parsedUnlocks.data["9"] === true;
      const detailBadges: ProfileGameBestBadge[] = [
        { text: "4×4", bidi: true },
        ...(unlockedSix ? [{ text: "6×6", bidi: true }] : []),
        ...(unlockedNine ? [{ text: "9×9", bidi: true }] : []),
      ];

      return {
        hasData: true,
        primaryMetric: {
          prefix: "الألغاز المحلولة:",
          numberText: formatWesternInteger(row.solves),
          suffix: null,
        },
        playsText: row.plays > row.solves ? playsText : null,
        detailBadges,
      };
    }
    case "logic_grid":
      return {
        hasData: true,
        primaryMetric: {
          prefix: "الألغاز المحلولة:",
          numberText: formatWesternInteger(row.solves),
          suffix: null,
        },
        playsText: row.plays > row.solves ? playsText : null,
        detailBadges: [],
      };
    case "n_back": {
      const parsedUnlocks = nBackUnlockedSchema.safeParse(row.unlocked);
      const unlockedLevel =
        parsedUnlocks.success && parsedUnlocks.data.level === 3 ? 3 : 2;
      return {
        hasData: true,
        primaryMetric: {
          prefix: "أفضل دقّة:",
          numberText: `${Math.min(100, Math.max(0, row.bestScore))}%`,
          suffix: null,
        },
        playsText,
        detailBadges: [{ text: `${unlockedLevel}-Back`, bidi: true }],
      };
    }
    case "reverse_recall":
      if (row.bestLength <= 0) {
        return {
          hasData: true,
          primaryMetric: {
            prefix: "الجولات المسجّلة:",
            numberText: playsText,
            suffix: null,
          },
          playsText: null,
          detailBadges: [],
        };
      }
      return {
        hasData: true,
        primaryMetric: {
          prefix: "أفضل طول:",
          numberText: formatWesternInteger(row.bestLength),
          suffix: row.bestLength >= 11 ? "رقمًا" : "أرقام",
        },
        playsText,
        detailBadges: [],
      };
    case "speed_blitz":
      return {
        hasData: true,
        primaryMetric: {
          prefix: "أفضل نتيجة شخصية:",
          numberText: formatWesternInteger(row.bestScore),
          suffix: "نقطة",
        },
        playsText,
        detailBadges: [],
      };
  }
}

/**
 * Formats per-game personal bests across all seven canonical games (PRD §5.17,
 * §5.12–5.16), returning honest unplayed entries when no runs exist.
 */
export function formatProfileGameBests(
  progress: readonly MeResponse["progress"][number][],
): readonly ProfileGameBest[] {
  const meSlice: Pick<MeResponse, "progress"> = { progress: [...progress] };

  return [DAILY_PUZZLE_HOME_CARD, ...HOME_GAME_CARDS].map((card) => {
    const row = getGameProgress(meSlice as MeResponse, card.key);
    const formatted = buildGameBestForRow(card.key, row);

    return {
      game: card.key,
      href: card.href,
      title: card.title,
      titleBidi: Boolean(card.titleBidi),
      featured: card.featured,
      ...formatted,
    };
  });
}

/**
 * Formats the server achievement catalog and unlock timestamps (PRD §5.10)
 * for the profile achievements grid.
 */
export function formatProfileAchievements(
  achievements: MeResponse["achievements"],
): ProfileAchievementsSummary {
  const items: ProfileAchievementItem[] = achievements.map((item) => ({
    key: item.key,
    title: item.title,
    titleParts: splitArabicBidiTokens(item.title),
    description: item.description,
    descriptionParts: splitArabicBidiTokens(item.description),
    unlocked: item.unlockedAt !== null,
    unlockedDateText: formatProfileDate(item.unlockedAt, "medium"),
  }));

  return {
    unlockedCount: items.filter((item) => item.unlocked).length,
    totalCount: items.length,
    items,
  };
}

/**
 * Pure state machine for the /profile screen: displays cached server state as
 * soon as `meData` arrives, keeps initial load structural, handles expired
 * sessions (`UNAUTHORIZED`) honestly, and exposes retryable errors cleanly.
 */
export function resolveProfilePageState(input: ProfilePageInput): ProfilePageState {
  if (input.meData !== undefined) {
    return {
      kind: "ready",
      identity: resolveProfileIdentity(
        input.meData.profile.displayName,
        input.sessionName,
      ),
      rank: formatRankProgressDisplay(input.meData.rank, input.meData.xp.total),
      xp: {
        totalText: formatWesternInteger(input.meData.xp.total),
        todayText: formatWesternInteger(input.meData.xp.today),
        dailyCapText: formatWesternInteger(DAILY_XP_CAP),
      },
      streak: {
        current: input.meData.streak.current,
        best: input.meData.streak.best,
      },
      dailyChallenge: formatDailyChallengeDisplay(input.meData.dailyChallenge),
      gameBests: formatProfileGameBests(input.meData.progress),
      achievements: formatProfileAchievements(input.meData.achievements),
    };
  }

  if (input.meStatus === "pending") {
    return { kind: "loading" };
  }

  const code = input.meErrorCode ?? "INTERNAL_ERROR";
  if (code === "UNAUTHORIZED") {
    return {
      kind: "unauthorized",
      message: getMeFetchMessage("UNAUTHORIZED"),
    };
  }

  return {
    kind: "error",
    code,
    message: getMeFetchMessage(code),
    retryable: isRetryableMeFetchErrorCode(code),
  };
}
