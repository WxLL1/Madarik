import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/api/daily/route";
import {
  dailyVerifyResponseSchema,
  POST as postVerify,
} from "@/app/api/games/daily/verify/route";
import {
  clearDailySudokuCacheForTests,
  verifyDailySudokuSolution,
} from "@/lib/api/daily-server";
import { buildDailyStagePlan } from "@/lib/game/daily-bundle";
import * as sudokuGenerator from "@/lib/game/sudoku-generator";
import { createTestPuzzle } from "@/lib/game/test-fixtures";
import type { Database } from "@/lib/supabase/database.types";

function solveSudokuForTest(givens: readonly number[], size: 4 | 6): number[] {
  const grid = [...givens];
  const boxRows = 2;
  const boxCols = size === 4 ? 2 : 3;
  const canPlace = (index: number, candidate: number) => {
    const row = Math.floor(index / size);
    const col = index % size;
    const boxRowStart = Math.floor(row / boxRows) * boxRows;
    const boxColStart = Math.floor(col / boxCols) * boxCols;
    for (let i = 0; i < size; i += 1) {
      if (grid[row * size + i] === candidate || grid[i * size + col] === candidate) {
        return false;
      }
    }
    for (let dr = 0; dr < boxRows; dr += 1) {
      for (let dc = 0; dc < boxCols; dc += 1) {
        if (grid[(boxRowStart + dr) * size + (boxColStart + dc)] === candidate) {
          return false;
        }
      }
    }
    return true;
  };
  const step = (index: number): boolean => {
    if (index === grid.length) return true;
    if (grid[index] !== 0) return step(index + 1);
    for (let value = 1; value <= size; value += 1) {
      if (canPlace(index, value)) {
        grid[index] = value;
        if (step(index + 1)) return true;
        grid[index] = 0;
      }
    }
    return false;
  };
  if (!step(0)) {
    throw new Error("Test sudoku is unsolvable");
  }
  return grid;
}

const mocks = vi.hoisted(() => ({
  connection: vi.fn(),
  createSupabaseReadClient: vi.fn(),
  createSupabaseServiceRoleClient: vi.fn(),
  getServerEnv: vi.fn(),
}));

vi.mock("next/server", () => ({
  connection: mocks.connection,
}));

vi.mock("@/lib/auth-session", () => ({
  getSession: vi.fn(),
  requireUser: vi.fn(),
  UnauthorizedError: class UnauthorizedError extends Error {},
}));

vi.mock("@/lib/supabase.server", () => ({
  createSupabaseReadClient: mocks.createSupabaseReadClient,
  createSupabaseServiceRoleClient: mocks.createSupabaseServiceRoleClient,
}));

vi.mock("@/lib/env.server", () => ({
  getServerEnv: mocks.getServerEnv,
}));

const logic3Solution = [
  [0, 1, 2],
  [2, 0, 1],
];

function mockLogicDb(size3Pool: unknown[]) {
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

    const chain = {
      select: () => chain,
      eq: () => chain,
      order: vi.fn().mockResolvedValue({ data: size3Pool, error: null }),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { solution: logic3Solution },
        error: null,
      }),
    };
    return chain;
  });

  const typed = { from } as unknown as SupabaseClient<Database>;
  mocks.createSupabaseReadClient.mockReturnValue(typed);
  mocks.createSupabaseServiceRoleClient.mockReturnValue(typed);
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

describe("POST /api/games/daily/verify", () => {
  it("verifies deterministic daily sudoku solutions against server reconstruction", async () => {
    const plan = buildDailyStagePlan("2026-12-01");
    const sudokuSlot = plan.find((slot) => slot.game === "sudoku")!;

    mockLogicDb([
      {
        id: 10,
        size: 3,
        payload: {
          title: "لغز",
          categories: [
            { label: "أ", items: ["1", "2", "3"] },
            { label: "ب", items: ["س", "ص", "ع"] },
            { label: "ج", items: ["ق", "ك", "ل"] },
          ],
          clues: [],
        },
      },
    ]);

    const dailyRes = await GET();
    const dailyJson = await dailyRes.json();
    const sudokuStage = dailyJson.stages[sudokuSlot.stageIndex] as {
      size: 4 | 6;
      givens: number[];
    };

    const solved = solveSudokuForTest(sudokuStage.givens, sudokuStage.size);
    expect(
      verifyDailySudokuSolution(
        "2026-12-01",
        sudokuSlot.stageIndex,
        sudokuSlot.difficulty,
        solved,
      ),
    ).toBe(true);

    const validRes = await postVerify(
      new Request("https://madarik.example/api/games/daily/verify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "198.51.100.31",
        },
        body: JSON.stringify({
          game: "sudoku",
          stageIndex: sudokuSlot.stageIndex,
          difficulty: sudokuSlot.difficulty,
          grid: solved,
        }),
      }),
    );

    expect(validRes.status).toBe(200);
    expect(dailyVerifyResponseSchema.parse(await validRes.json())).toEqual({
      valid: true,
    });

    const wrongRes = await postVerify(
      new Request("https://madarik.example/api/games/daily/verify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "198.51.100.32",
        },
        body: JSON.stringify({
          game: "sudoku",
          stageIndex: sudokuSlot.stageIndex,
          difficulty: sudokuSlot.difficulty,
          grid: [[1]],
        }),
      }),
    );
    expect(wrongRes.status).toBe(200);
    expect(dailyVerifyResponseSchema.parse(await wrongRes.json())).toEqual({
      valid: false,
    });
  });

  it("verifies daily logic_grid solutions against the stored DB solution", async () => {
    const plan = buildDailyStagePlan("2026-12-01");
    const logicSlot = plan.find((slot) => slot.game === "logic_grid")!;

    mockLogicDb([
      {
        id: 10,
        size: 3,
        payload: {
          title: "لغز",
          categories: [
            { label: "أ", items: ["1", "2", "3"] },
            { label: "ب", items: ["س", "ص", "ع"] },
            { label: "ج", items: ["ق", "ك", "ل"] },
          ],
          clues: [],
        },
      },
    ]);

    const res = await postVerify(
      new Request("https://madarik.example/api/games/daily/verify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "198.51.100.33",
        },
        body: JSON.stringify({
          game: "logic_grid",
          stageIndex: logicSlot.stageIndex,
          difficulty: logicSlot.difficulty,
          mapping: logic3Solution,
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(dailyVerifyResponseSchema.parse(await res.json())).toEqual({
      valid: true,
    });
  });

  it("caches derived daily Sudoku solutions across repeated verifications", async () => {
    clearDailySudokuCacheForTests();
    const generateSpy = vi.spyOn(sudokuGenerator, "generateUniqueSudoku");
    const plan = buildDailyStagePlan("2026-12-01");
    const sudokuSlot = plan.find((slot) => slot.game === "sudoku")!;

    mockLogicDb([
      {
        id: 10,
        size: 3,
        payload: {
          title: "لغز",
          categories: [
            { label: "أ", items: ["1", "2", "3"] },
            { label: "ب", items: ["س", "ص", "ع"] },
            { label: "ج", items: ["ق", "ك", "ل"] },
          ],
          clues: [],
        },
      },
    ]);
    const dailyRes = await GET();
    const dailyJson = (await dailyRes.json()) as {
      stages: Array<{ game: string; givens?: number[]; size?: 4 | 6 }>;
    };
    const stage = dailyJson.stages[sudokuSlot.stageIndex];
    const solved = solveSudokuForTest(stage.givens!, stage.size!);

    expect(generateSpy).toHaveBeenCalledTimes(1);

    expect(
      verifyDailySudokuSolution(
        "2026-12-01",
        sudokuSlot.stageIndex,
        sudokuSlot.difficulty,
        solved,
      ),
    ).toBe(true);
    expect(
      verifyDailySudokuSolution(
        "2026-12-01",
        sudokuSlot.stageIndex,
        sudokuSlot.difficulty,
        [[0]],
      ),
    ).toBe(false);
    expect(generateSpy).toHaveBeenCalledTimes(1);
  });
});
