import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/api/daily/route";
import { dailyBundlePayloadSchema } from "@/lib/game/daily-bundle";
import { createTestPuzzle } from "@/lib/game/test-fixtures";
import type { Database } from "@/lib/supabase/database.types";

const mocks = vi.hoisted(() => ({
  connection: vi.fn(),
  createSupabaseReadClient: vi.fn(),
  getServerEnv: vi.fn(),
}));

vi.mock("next/server", () => ({
  connection: mocks.connection,
}));

vi.mock("@/lib/supabase.server", () => ({
  createSupabaseReadClient: mocks.createSupabaseReadClient,
}));

vi.mock("@/lib/env.server", () => ({
  getServerEnv: mocks.getServerEnv,
}));

const sampleLogic3 = {
  id: 101,
  size: 3,
  payload: {
    title: "أصدقاء المكتبة",
    categories: [
      { label: "الاسم", items: ["أحمد", "بدر", "سعيد"] },
      { label: "المدينة", items: ["الرياض", "جدة", "مكة"] },
      { label: "الكتاب", items: ["التاريخ", "الأدب", "العلوم"] },
    ],
    clues: [
      {
        text: "أحمد من الرياض",
        relation: { kind: "is" as const, category: 1, item: 0, primary: 0 },
      },
    ],
  },
};

const sampleLogic4 = {
  id: 202,
  size: 4,
  payload: {
    title: "مسابقة الخط",
    categories: [
      { label: "المشارك", items: ["سلمى", "ندى", "هند", "ليلى"] },
      { label: "القلم", items: ["خشب", "معدن", "بوص", "حبر"] },
      { label: "الورق", items: ["أبيض", "عاجي", "رمادي", "بيج"] },
      { label: "الخط", items: ["النسخ", "الرقعة", "الثلث", "الكوفي"] },
    ],
    clues: [
      {
        text: "سلمى تكتب بالنسخ",
        relation: { kind: "is" as const, category: 3, item: 0, primary: 0 },
      },
    ],
  },
};

function createReadClientMock(options?: {
  wordData?: unknown;
  wordError?: { message: string } | null;
  logic3?: unknown[];
  logic4?: unknown[];
  logicError?: { message: string } | null;
}) {
  const from = vi.fn().mockImplementation((table: string) => {
    if (table === "puzzles") {
      return {
        select: () => ({
          eq: () => ({
            eq: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: vi.fn().mockResolvedValue({
                    data:
                      options?.wordData === undefined
                        ? {
                            payload: createTestPuzzle(),
                            publish_date: "2026-12-01",
                          }
                        : options.wordData,
                    error: options?.wordError ?? null,
                  }),
                }),
              }),
            }),
          }),
        }),
      };
    }
    if (table === "logic_puzzles") {
      let requestedSize = 3;
      const chain = {
        select: () => chain,
        eq: (column: string, value: unknown) => {
          if (column === "size") {
            requestedSize = Number(value);
          }
          return chain;
        },
        order: vi.fn().mockImplementation(() =>
          Promise.resolve({
            data:
              options?.logicError != null
                ? null
                : requestedSize === 4
                  ? (options?.logic4 ?? [sampleLogic4])
                  : (options?.logic3 ?? [sampleLogic3]),
            error: options?.logicError ?? null,
          }),
        ),
      };
      return chain;
    }
    throw new Error(`Unexpected table ${table}`);
  });

  mocks.createSupabaseReadClient.mockReturnValue({
    from,
  } as unknown as SupabaseClient<Database>);
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-01T12:00:00.000Z"));
  mocks.connection.mockResolvedValue(undefined);
  mocks.getServerEnv.mockReturnValue({
    MADARIK_LAUNCH_DATE: "2026-11-23",
    BETTER_AUTH_SECRET: "test-secret-012345678901234567890123",
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("GET /api/daily", () => {
  it("returns the 6-stage daily bundle without exposing sudoku or logic solutions", async () => {
    createReadClientMock();

    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("public, max-age=");

    const json = await response.json();
    const parsed = dailyBundlePayloadSchema.parse(json);

    expect(parsed.number).toBe(9);
    expect(parsed.date).toBe("2026-12-01");
    expect(parsed.stages).toHaveLength(6);

    const sudokuStage = parsed.stages.find((stage) => stage.game === "sudoku");
    const logicStage = parsed.stages.find((stage) => stage.game === "logic_grid");
    expect(sudokuStage).toBeDefined();
    expect(logicStage).toBeDefined();
    expect("solution" in (sudokuStage as Record<string, unknown>)).toBe(false);
    expect("solution" in (logicStage as Record<string, unknown>)).toBe(false);
  });

  it("returns 404 when today's word_connections puzzle is missing", async () => {
    createReadClientMock({ wordData: null });

    const response = await GET();
    expect(response.status).toBe(404);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("returns 502 when logic_puzzles query fails", async () => {
    createReadClientMock({ logicError: { message: "db error" } });

    const response = await GET();
    expect(response.status).toBe(502);
  });

  it("pins the daily Logic Grid puzzle via get_or_pin_daily_logic RPC when supported", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: [sampleLogic3],
      error: null,
    });
    const from = vi.fn().mockImplementation((table: string) => {
      if (table === "puzzles") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                eq: () => ({
                  eq: () => ({
                    maybeSingle: vi.fn().mockResolvedValue({
                      data: { payload: createTestPuzzle(), publish_date: "2026-12-01" },
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected table ${table}`);
    });

    mocks.createSupabaseReadClient.mockReturnValue({
      from,
      rpc,
    } as unknown as SupabaseClient<Database>);

    const response = await GET();
    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith(
      "get_or_pin_daily_logic",
      expect.objectContaining({
        p_platform_day: "2026-12-01",
      }),
    );
    const parsed = dailyBundlePayloadSchema.parse(await response.json());
    const logicStage = parsed.stages.find((stage) => stage.game === "logic_grid");
    expect(logicStage?.game === "logic_grid" && logicStage.puzzleId).toBe(101);
  });

  it("keeps today's daily bundle deterministic across BETTER_AUTH_SECRET rotation when MADARIK_GAME_SIGNING_SECRET is set", async () => {
    createReadClientMock();
    mocks.getServerEnv.mockReturnValue({
      MADARIK_LAUNCH_DATE: "2026-11-23",
      BETTER_AUTH_SECRET: "auth-secret-alpha-0123456789012345678901",
      MADARIK_GAME_SIGNING_SECRET: "game-signing-secret-0123456789abcdef01",
    });

    const first = dailyBundlePayloadSchema.parse(await (await GET()).json());

    createReadClientMock();
    mocks.getServerEnv.mockReturnValue({
      MADARIK_LAUNCH_DATE: "2026-11-23",
      BETTER_AUTH_SECRET: "auth-secret-beta-rotated-98765432109876",
      MADARIK_GAME_SIGNING_SECRET: "game-signing-secret-0123456789abcdef01",
    });

    const second = dailyBundlePayloadSchema.parse(await (await GET()).json());
    expect(second).toEqual(first);
  });

  it("does not perform a second DB fallback read in production when the cache helper fails", async () => {
    vi.stubEnv("NODE_ENV", "production");
    createReadClientMock({ wordData: null });

    const response = await GET();
    expect(response.status).toBe(500);
    // In Vitest without Next's cache runtime, `getCachedDailyBundle` fails before touching
    // Supabase; gating the fallback ensures production does not trigger a 2x DB read.
    expect(mocks.createSupabaseReadClient).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
  });
});
