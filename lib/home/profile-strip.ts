import type { MeResponse } from "@/lib/api/me";
import {
  DAILY_PUZZLE_HOME_CARD,
  HOME_GAME_CARDS,
  type HomeGameCardDefinition,
  type HomeGameCardTagPart,
} from "@/lib/home/game-cards";
import {
  getMeFetchMessage,
  isRetryableMeFetchErrorCode,
  type MeFetchErrorCode,
} from "@/lib/hooks/fetch-me";
import { GAME_KEYS, type GameKey } from "@/lib/progression/daily-challenges";
import { DAILY_CHALLENGE_XP, DAILY_XP_CAP } from "@/lib/progression/xp";

const WESTERN_INTEGER_FORMAT = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
});

const ALL_PROFILE_GAME_CARDS: readonly HomeGameCardDefinition[] = [
  DAILY_PUZZLE_HOME_CARD,
  ...HOME_GAME_CARDS,
];

const GAME_CARD_BY_KEY = new Map<GameKey, HomeGameCardDefinition>(
  ALL_PROFILE_GAME_CARDS.map((card) => [card.key, card]),
);

const GAME_KEY_SET = new Set<string>(GAME_KEYS);

export interface ProfileStripIdentity {
  readonly displayName: string;
  readonly initial: string;
}

export interface ProfileStripRankDisplay {
  readonly level: number;
  readonly name: string;
  readonly isMaxRank: boolean;
  readonly currentXpText: string;
  readonly targetXpText: string | null;
  readonly nextRankName: string | null;
  readonly xpToNextText: string | null;
  readonly percent: number;
}

export interface ProfileStripDailyChallengeChoice {
  readonly game: GameKey;
  readonly href: string;
  readonly gameTitle: string;
  readonly gameTitleBidi: boolean;
  readonly parts: readonly HomeGameCardTagPart[];
}

export interface ProfileStripDailyChallengeDisplay {
  readonly game: GameKey;
  readonly href: string;
  readonly gameTitle: string;
  readonly gameTitleBidi: boolean;
  readonly parts: readonly HomeGameCardTagPart[];
  readonly choices: readonly ProfileStripDailyChallengeChoice[];
  readonly status: "pending" | "done";
  readonly rewardXpText: string;
}

export type ProfileStripState =
  | { readonly kind: "loading" }
  | { readonly kind: "guest" }
  | {
      readonly kind: "error";
      readonly code: MeFetchErrorCode;
      readonly message: string;
      readonly retryable: boolean;
    }
  | {
      readonly kind: "ready";
      readonly identity: ProfileStripIdentity;
      readonly timezone: string | null;
      readonly rank: ProfileStripRankDisplay;
      readonly xp: {
        readonly totalText: string;
        readonly todayText: string;
        readonly dailyCapText: string;
      };
      readonly streak: {
        readonly current: number;
        readonly best: number;
        readonly lastDay: string | null;
        readonly freezesAvailable: number;
      };
      readonly dailyChallenge: ProfileStripDailyChallengeDisplay;
    };

export interface ProfileStripInput {
  readonly sessionPending: boolean;
  readonly user: { readonly name?: string | null } | null;
  readonly meStatus: "pending" | "error" | "success";
  readonly meData: MeResponse | undefined;
  readonly meErrorCode?: MeFetchErrorCode;
}

/** Formats a non-negative integer with Western 0-9 digits and comma grouping. */
export function formatWesternInteger(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  return WESTERN_INTEGER_FORMAT.format(safe);
}

/**
 * Resolves the signed-in user's display name and initial grapheme for the
 * home profile strip. Falls back to the session name before an explicit
 * profile row exists, and leaves initial empty when no real name is set.
 */
export function resolveProfileIdentity(
  profileName: string | null | undefined,
  sessionName: string | null | undefined,
): ProfileStripIdentity {
  const trimmedProfile = profileName?.trim() ?? "";
  const trimmedSession = sessionName?.trim() ?? "";
  const resolved = trimmedProfile || trimmedSession;

  if (!resolved) {
    return { displayName: "حسابك", initial: "" };
  }

  return {
    displayName: resolved,
    initial: [...resolved][0] ?? "",
  };
}

/**
 * Formats the signed-in player's current cognitive rank and tier progress
 * (PRD §5.8), clamped to 0–100%.
 */
export function formatRankProgressDisplay(
  rank: MeResponse["rank"],
  totalXp: number,
): ProfileStripRankDisplay {
  const safeTotalXp = Number.isFinite(totalXp) ? Math.max(0, Math.round(totalXp)) : 0;
  const currentXpText = formatWesternInteger(safeTotalXp);

  if (rank.next === null) {
    return {
      level: rank.level,
      name: rank.name,
      isMaxRank: true,
      currentXpText,
      targetXpText: null,
      nextRankName: null,
      xpToNextText: null,
      percent: 100,
    };
  }

  const span = Math.max(1, rank.next.threshold - rank.threshold);
  const progressInTier = Math.max(0, safeTotalXp - rank.threshold);
  const percent = Math.min(100, Math.max(0, Math.round((progressInTier / span) * 100)));
  const remaining = rank.xpToNext ?? Math.max(0, rank.next.threshold - safeTotalXp);

  return {
    level: rank.level,
    name: rank.name,
    isMaxRank: false,
    currentXpText,
    targetXpText: formatWesternInteger(rank.next.threshold),
    nextRankName: rank.next.name,
    xpToNextText: formatWesternInteger(remaining),
    percent,
  };
}

function buildChallengeParts(
  game: GameKey,
  threshold: number | null,
): readonly HomeGameCardTagPart[] {
  switch (game) {
    case "sudoku":
      return [{ text: "حلّ لغزًا واحدًا (أي مقاس مفتوح)" }];
    case "n_back":
      return [
        { text: "أكمل جلسة بدقّة" },
        { text: `${threshold ?? 80}%`, bidi: true },
        { text: "على الأقل" },
      ];
    case "matrix":
      return [
        { text: "صِل إلى المستوى" },
        { text: String(threshold ?? 3), bidi: true },
        { text: "على الأقل في جولة واحدة" },
      ];
    case "reverse_recall":
      return [
        { text: "أكمل تسلسلًا من" },
        { text: String(threshold ?? 5), bidi: true },
        { text: "أرقام" },
      ];
    case "logic_grid":
      return [{ text: "حلّ لغزًا منطقيًا واحدًا" }];
    case "speed_blitz":
      return [
        { text: "احصد" },
        { text: String(threshold ?? 30), bidi: true },
        { text: "نقطة على الأقل في جولة واحدة" },
      ];
    case "daily_puzzle":
      return [{ text: "أنهِ لغز اليوم (فوزًا أو خسارة)" }];
    case "word_connections":
      return [{ text: "حلّ لغزًا في الربط اللغوي" }];
    case "roots":
      return [{ text: "أتمّ جولةً في شبكة الجذور" }];
  }
}

function formatSingleChallengeChoice(choice: {
  readonly game: string;
  readonly threshold: number | null;
}): ProfileStripDailyChallengeChoice {
  const game: GameKey = GAME_KEY_SET.has(choice.game)
    ? (choice.game as GameKey)
    : "daily_puzzle";
  const card = GAME_CARD_BY_KEY.get(game) ?? DAILY_PUZZLE_HOME_CARD;

  return {
    game,
    href: card.href,
    gameTitle: card.title,
    gameTitleBidi: Boolean(card.titleBidi),
    parts: buildChallengeParts(game, choice.threshold),
  };
}

/**
 * Formats today's Riyadh daily challenge choices from /api/me into their
 * game links, Arabic condition parts, and server completion state (PRD §5.9).
 */
export function formatDailyChallengeDisplay(
  challenge: MeResponse["dailyChallenge"],
): ProfileStripDailyChallengeDisplay {
  const rawChoices =
    challenge.choices && challenge.choices.length > 0
      ? challenge.choices
      : [
          {
            game: challenge.game,
            kind: challenge.kind,
            threshold: challenge.threshold,
          },
        ];
  const choices = rawChoices.map(formatSingleChallengeChoice);
  const primary = choices[0];

  return {
    game: primary.game,
    href: primary.href,
    gameTitle: primary.gameTitle,
    gameTitleBidi: primary.gameTitleBidi,
    parts: primary.parts,
    choices,
    status: challenge.status,
    rewardXpText: formatWesternInteger(DAILY_CHALLENGE_XP),
  };
}

/**
 * Pure state machine for the home page's profile/streak strip: keeps loading
 * structural, returns the guest prompt when signed out or unauthorized,
 * surfaces retryable server errors honestly instead of trapping on a skeleton,
 * and formats live /api/me progression when ready.
 */
export function resolveProfileStripState(input: ProfileStripInput): ProfileStripState {
  if (input.sessionPending) {
    return { kind: "loading" };
  }

  if (input.user === null) {
    return { kind: "guest" };
  }

  if (input.meData !== undefined) {
    return {
      kind: "ready",
      identity: resolveProfileIdentity(
        input.meData.profile.displayName,
        input.user.name,
      ),
      timezone: input.meData.profile.timezone,
      rank: formatRankProgressDisplay(input.meData.rank, input.meData.xp.total),
      xp: {
        totalText: formatWesternInteger(input.meData.xp.total),
        todayText: formatWesternInteger(input.meData.xp.today),
        dailyCapText: formatWesternInteger(DAILY_XP_CAP),
      },
      streak: {
        current: input.meData.streak.current,
        best: input.meData.streak.best,
        lastDay: input.meData.streak.lastDay,
        freezesAvailable: input.meData.streak.freezesAvailable,
      },
      dailyChallenge: formatDailyChallengeDisplay(input.meData.dailyChallenge),
    };
  }

  if (input.meStatus === "pending") {
    return { kind: "loading" };
  }

  const code = input.meErrorCode ?? "INTERNAL_ERROR";
  if (code === "UNAUTHORIZED") {
    return { kind: "guest" };
  }

  return {
    kind: "error",
    code,
    message: getMeFetchMessage(code),
    retryable: isRetryableMeFetchErrorCode(code),
  };
}
