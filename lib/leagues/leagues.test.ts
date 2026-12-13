import { describe, expect, it } from "vitest";

import {
  buildLeagueInviteShareText,
  buildLeagueJoinUrl,
  buildWhatsAppLeagueInviteUrl,
  buildXLeagueInviteUrl,
  leagueInviteCodeSchema,
  leagueNameSchema,
} from "@/lib/leagues/leagues";

describe("private leagues pure validation and invite builders", () => {
  it("validates MSA club names and blocks Bidi spoofing or English characters", () => {
    expect(leagueNameSchema.parse("  عائلة   السالم 2026 ")).toBe("عائلة السالم 2026");
    expect(leagueNameSchema.safeParse("أ").success).toBe(false);
    expect(leagueNameSchema.safeParse("Family Club").success).toBe(false);
    expect(leagueNameSchema.safeParse("نادي \u202Eتجربة").success).toBe(false);
    expect(leagueNameSchema.safeParse("12345").success).toBe(false);
  });

  it("normalizes and validates invite codes", () => {
    expect(leagueInviteCodeSchema.parse(" mdk48p9r ")).toBe("MDK48P9R");
    expect(leagueInviteCodeSchema.safeParse("ABC").success).toBe(false);
    expect(leagueInviteCodeSchema.safeParse("MDK_48P9").success).toBe(false);
  });

  it("builds RLM-prefixed invite copy and WhatsApp/X share links", () => {
    const url = buildLeagueJoinUrl("https://madarik.app", "mdk48p9r");
    expect(url).toBe("https://madarik.app/leagues?join=MDK48P9R");

    const text = buildLeagueInviteShareText({
      name: "أصدقاء القهوة",
      inviteCode: "mdk48p9r",
      siteUrl: "https://madarik.app",
    });

    const lines = text.split("\n");
    expect(lines).toHaveLength(4);
    for (const line of lines) {
      expect(line.startsWith("\u200F")).toBe(true);
    }
    expect(text).toContain("MDK48P9R");
    expect(text).toContain("utm_source=league_invite");
    expect(buildWhatsAppLeagueInviteUrl(text)).toMatch(/^https:\/\/wa\.me\/\?text=/);
    expect(buildXLeagueInviteUrl(text)).toMatch(
      /^https:\/\/x\.com\/intent\/tweet\?text=/,
    );
  });
});
