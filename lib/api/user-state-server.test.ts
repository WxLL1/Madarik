import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createTestPuzzle } from "@/lib/game/test-fixtures";
import { stubValidServerEnv } from "@/lib/testing/server-env";
import type { Database } from "@/lib/supabase/database.types";

const mocks = vi.hoisted(() => ({
  getCachedLogicBaseCatalog: vi.fn(),
  getCachedLogicPuzzleById: vi.fn(),
  getCachedWordConnectionsPool: vi.fn(),
  createSupabaseReadClient: vi.fn(),
  createSupabaseServiceRoleClient: vi.fn(),
}));

vi.mock("next/cache", () => ({
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
  revalidateTag: vi.fn(),
}));

vi.mock("@/lib/supabase.server", () => ({
  createSupabaseReadClient: mocks.createSupabaseReadClient,
  createSupabaseServiceRoleClient: mocks.createSupabaseServiceRoleClient,
}));

const SAMPLE_LOGIC_PAYLOAD = {
  title: "رحلات العطلة",
  categories: [
    { label: "المسافرون", items: ["خالد", "طارق", "ماجد"] },
    { label: "المدينة", items: ["أبها", "العُلا", "جدة"] },
    { label: "الوسيلة", items: ["القطار", "السيارة", "الطائرة"] },
  ],
  clues: [
    {
      text: "سافر ماجد بالسيارة.",
      relation: { kind: "is" as const, category: 2, item: 1, primary: 2 },
    },
  ],
};

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  stubValidServerEnv();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("E7.1 Postgres RPC & pool pagination wiring", () => {
  it("paginates getCachedWordConnectionsPool past PostgREST's 1,000-row limit", async () => {
    const page1 = Array.from({ length: 1000 }, (_, idx) => ({
      id: `10000000-0000-4000-8000-${String(idx).padStart(12, "0")}`,
      payload: createTestPuzzle(),
    }));
    const page2 = [
      {
        id: "20000000-0000-4000-8000-000000000001",
        payload: createTestPuzzle(),
      },
    ];

    const range = vi
      .fn()
      .mockResolvedValueOnce({ data: page1, error: null })
      .mockResolvedValueOnce({ data: page2, error: null });
    const order = vi.fn().mockReturnValue({ range });
    const or = vi.fn().mockReturnValue({ order });
    const eqStatus = vi.fn().mockReturnValue({ or });
    const eqType = vi.fn().mockReturnValue({ eq: eqStatus });
    const select = vi.fn().mockReturnValue({ eq: eqType });
    const from = vi.fn().mockReturnValue({ select });

    mocks.createSupabaseReadClient.mockReturnValue({
      from,
    } as unknown as SupabaseClient<Database>);

    const { getCachedWordConnectionsPool } = await import("@/lib/api/public-cache");
    const rows = await getCachedWordConnectionsPool("2026-12-08");

    expect(rows).toHaveLength(1001);
    expect(range).toHaveBeenNthCalledWith(1, 0, 999);
    expect(range).toHaveBeenNthCalledWith(2, 1000, 1999);
  });

  it("uses get_user_solved_puzzle_ids RPC in fetchCachedLogicNextForUser and fetchCachedWordConnectionsNextForUser", async () => {
    vi.doMock("@/lib/api/public-cache", () => ({
      getCachedLogicBaseCatalog: mocks.getCachedLogicBaseCatalog,
      getCachedLogicPuzzleById: mocks.getCachedLogicPuzzleById,
      getCachedWordConnectionsPool: mocks.getCachedWordConnectionsPool,
    }));

    const solvedUuid = "11111111-1111-4111-8111-111111111111";
    const unsolvedUuid = "22222222-2222-4222-8222-222222222222";

    mocks.getCachedLogicBaseCatalog.mockResolvedValue([
      { id: 1, size: 3, title: "الأول", solved: false },
      { id: 2, size: 3, title: "الثاني", solved: false },
    ]);
    mocks.getCachedLogicPuzzleById.mockResolvedValue({
      id: 2,
      size: 3,
      payload: SAMPLE_LOGIC_PAYLOAD,
    });
    mocks.getCachedWordConnectionsPool.mockResolvedValue([
      { id: solvedUuid, payload: createTestPuzzle() },
      { id: unsolvedUuid, payload: createTestPuzzle() },
    ]);

    const rpc = vi.fn().mockImplementation((fnName: string) => {
      if (fnName === "get_user_solved_puzzle_ids") {
        return Promise.resolve({
          data: [{ puzzle_id: "1" }, { puzzle_id: solvedUuid }],
          error: null,
        });
      }
      throw new Error(`Unexpected RPC ${fnName}`);
    });
    const client = { rpc } as unknown as SupabaseClient<Database>;

    const { fetchCachedLogicNextForUser, fetchCachedWordConnectionsNextForUser } =
      await import("@/lib/api/user-state-server");

    const logic = await fetchCachedLogicNextForUser({
      client,
      userId: "user-1",
      requestedSize: 3,
      requestedId: null,
    });

    expect(logic.ok).toBe(true);
    if (logic.ok) {
      expect(logic.data.puzzle.id).toBe(2);
      expect(logic.data.catalog).toEqual([
        { id: 1, size: 3, title: "الأول", solved: true },
        { id: 2, size: 3, title: "الثاني", solved: false },
      ]);
    }
    expect(rpc).toHaveBeenCalledWith("get_user_solved_puzzle_ids", {
      p_user: "user-1",
      p_game: "logic_grid",
    });

    const wc = await fetchCachedWordConnectionsNextForUser({
      client,
      userId: "user-1",
      today: "2026-12-08",
    });
    expect(wc?.puzzle.id).toBe(unsolvedUuid);
    expect(wc?.solvedCount).toBe(1);
    expect(wc?.totalCount).toBe(2);
    expect(rpc).toHaveBeenCalledWith("get_user_solved_puzzle_ids", {
      p_user: "user-1",
      p_game: "word_connections",
    });
  });
});
