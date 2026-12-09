import { z } from "zod";

const RLM = "\u200F";

export const LEAGUE_MAX_MEMBERS = 30;
export const LEAGUE_USER_MAX_COUNT = 10;
export const LEAGUE_INVITE_CODE_REGEX = /^[A-Z0-9]{6,12}$/;

const FORBIDDEN_CONTROL_OR_FORMAT = /[\p{Cf}\p{Cc}]/u;
const ALLOWED_LEAGUE_NAME_CHARS = /^[\u0621-\u063A\u0641-\u064A0-9 ]+$/;
const TWO_ARABIC_LETTERS = /(?:[\u0621-\u063A\u0641-\u064A].*){2}/;

/**
 * Bidi-safe Arabic club name validation (mirroring displayNameSchema safety):
 * rejects control/format characters (`U+202E`, zero-width chars), requires
 * 2..40 characters and at least two Arabic letters with Western digits only.
 */
export const leagueNameSchema = z
  .string()
  .refine(
    (value) => !FORBIDDEN_CONTROL_OR_FORMAT.test(value),
    "اسم النادي يحتوي على رموز تحكّم أو محارف مخفية غير مسموح بها.",
  )
  .transform((value) => value.normalize("NFC").trim().replace(/ +/g, " "))
  .refine((value) => value.length >= 2, "اسم النادي حرفان على الأقل.")
  .refine((value) => value.length <= 40, "اسم النادي 40 محرفًا كحد أقصى.")
  .refine(
    (value) => ALLOWED_LEAGUE_NAME_CHARS.test(value),
    "اسم النادي يجب أن يكون بالعربية الفصحى بالأحرف والأرقام (0-9) والمسافات.",
  )
  .refine(
    (value) => TWO_ARABIC_LETTERS.test(value),
    "اسم النادي يجب أن يتضمّن حرفين عربيين على الأقل.",
  );

export const leagueInviteCodeSchema = z
  .string()
  .trim()
  .transform((value) => value.toUpperCase())
  .refine(
    (value) => LEAGUE_INVITE_CODE_REGEX.test(value),
    "رمز الدعوة غير صالح (6 إلى 12 حرفًا أو رقمًا).",
  );

export const leagueRoleSchema = z.enum(["owner", "member"]);

export const leagueSummarySchema = z.strictObject({
  id: z.uuid(),
  name: z.string().min(2).max(40),
  inviteCode: leagueInviteCodeSchema,
  role: leagueRoleSchema,
  memberCount: z.number().int().min(1).max(LEAGUE_MAX_MEMBERS),
  maxMembers: z.number().int().min(1).max(LEAGUE_MAX_MEMBERS),
  createdAt: z.string().min(1),
});
export type LeagueSummary = z.infer<typeof leagueSummarySchema>;

export const joinLeagueResponseSchema = leagueSummarySchema.extend({
  alreadyMember: z.boolean(),
});
export type JoinLeagueResponse = z.infer<typeof joinLeagueResponseSchema>;

export const listLeaguesResponseSchema = z.strictObject({
  leagues: z.array(leagueSummarySchema),
});
export type ListLeaguesResponse = z.infer<typeof listLeaguesResponseSchema>;

export const createLeagueRequestSchema = z.strictObject({
  name: leagueNameSchema,
});
export const joinLeagueRequestSchema = z.strictObject({
  inviteCode: leagueInviteCodeSchema,
});

export const leagueSpeedBlitzRowSchema = z.strictObject({
  displayName: z.string().min(1),
  isSelf: z.boolean(),
  role: leagueRoleSchema,
  score: z.number().int().min(0).nullable(),
  maxCombo: z.number().int().min(0).nullable(),
  achievedAt: z.string().nullable(),
});
export type LeagueSpeedBlitzRow = z.infer<typeof leagueSpeedBlitzRowSchema>;

export const leagueDailyPuzzleRowSchema = z.strictObject({
  displayName: z.string().min(1),
  isSelf: z.boolean(),
  role: leagueRoleSchema,
  played: z.boolean(),
  stagesPassed: z.number().int().min(0).max(6).nullable(),
  totalMistakes: z.number().int().min(0).nullable(),
  elapsedMs: z.number().int().min(0).nullable(),
  achievedAt: z.string().nullable(),
});
export type LeagueDailyPuzzleRow = z.infer<typeof leagueDailyPuzzleRowSchema>;

export const leagueLeaderboardsResponseSchema = z.strictObject({
  league: leagueSummarySchema,
  speedBlitz: z.array(leagueSpeedBlitzRowSchema),
  dailyPuzzle: z.array(leagueDailyPuzzleRowSchema),
});
export type LeagueLeaderboardsResponse = z.infer<
  typeof leagueLeaderboardsResponseSchema
>;

export const leaveLeagueResponseSchema = z.strictObject({
  left: z.boolean(),
  leagueDeleted: z.boolean(),
});

export function buildLeagueJoinUrl(
  siteUrl: string,
  inviteCode: string,
  options?: { readonly utmSource?: string },
): string {
  const normalizedCode = leagueInviteCodeSchema.parse(inviteCode);
  const trimmed = siteUrl.trim();
  if (trimmed.length === 0) {
    throw new RangeError("siteUrl must not be empty.");
  }

  if (/^https?:\/\//i.test(trimmed)) {
    const url = new URL(trimmed);
    url.pathname = "/leagues";
    url.search = "";
    url.hash = "";
    url.searchParams.set("join", normalizedCode);
    if (options?.utmSource) {
      url.searchParams.set("utm_source", options.utmSource);
    }
    return url.toString();
  }

  const host = trimmed.replace(/\/+$/, "");
  const utm = options?.utmSource
    ? `&utm_source=${encodeURIComponent(options.utmSource)}`
    : "";
  return `${host}/leagues?join=${normalizedCode}${utm}`;
}

export function buildLeagueInviteShareText(input: {
  readonly name: string;
  readonly inviteCode: string;
  readonly siteUrl: string;
}): string {
  const cleanCode = leagueInviteCodeSchema.parse(input.inviteCode);
  const url = buildLeagueJoinUrl(input.siteUrl, cleanCode, {
    utmSource: "league_invite",
  });

  const lines = [
    `انضمّ إلى نادي «${input.name.trim()}» في مدارك!`,
    `رمز الدعوة: ${cleanCode}`,
    "نافِسنا في لغز اليوم والتحدّي السريع الأسبوعي:",
    url,
  ];
  return lines.map((line) => `${RLM}${line}`).join("\n");
}

export function buildWhatsAppLeagueInviteUrl(shareText: string): string {
  return `https://wa.me/?text=${encodeURIComponent(shareText)}`;
}

export function buildXLeagueInviteUrl(shareText: string): string {
  return `https://x.com/intent/tweet?text=${encodeURIComponent(shareText)}`;
}
