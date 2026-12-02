import { describe, expect, it, vi } from "vitest";

import type { Puzzle } from "../../lib/game/schemas";
import {
  parsePuzzlePublishEnvironment,
  planPuzzleSchedule,
  publishApprovedPuzzles,
  type PuzzlePublicationRow,
} from "./publish-puzzles";

function createPuzzle(index: number): Puzzle {
  return {
    id: `30000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    type: "word_connections",
    groups: [1, 2, 3, 4].map((difficulty) => ({
      label: `مجموعة ${difficulty}`,
      difficulty: difficulty as 1 | 2 | 3 | 4,
      words: [1, 2, 3, 4].map((word) => `مفردة${index}_${difficulty}_${word}`),
    })),
  };
}

function createRow(
  index: number,
  overrides: Partial<PuzzlePublicationRow> = {},
): PuzzlePublicationRow {
  const puzzle = createPuzzle(index);
  return {
    id: puzzle.id,
    type: puzzle.type,
    payload: puzzle,
    status: "approved",
    publish_date: null,
    created_at: `2026-01-${String(index + 1).padStart(2, "0")}T00:00:00Z`,
    ...overrides,
  };
}

describe("planPuzzleSchedule", () => {
  it("assigns sequential dates from launch in stable creation order", () => {
    const rows = [createRow(1), createRow(0), createRow(2)];

    const scheduled = planPuzzleSchedule(rows, "2026-02-01");

    expect(scheduled.map((row) => [row.id, row.publish_date])).toEqual([
      [rows[1]!.id, "2026-02-01"],
      [rows[0]!.id, "2026-02-02"],
      [rows[2]!.id, "2026-02-03"],
    ]);
    expect(scheduled.every((row) => row.status === "approved")).toBe(true);
    expect(rows.map((row) => row.publish_date)).toEqual([null, null, null]);
  });

  it("fills free dates without moving an existing future assignment", () => {
    const existing = createRow(0, { publish_date: "2026-02-02" });
    const first = createRow(1);
    const second = createRow(2);

    const scheduled = planPuzzleSchedule([existing, first, second], "2026-02-01");

    expect(scheduled.map((row) => row.publish_date)).toEqual([
      "2026-02-01",
      "2026-02-03",
    ]);
    expect(existing.publish_date).toBe("2026-02-02");
  });

  it("ignores unscheduled drafts instead of approving them", () => {
    const draft = createRow(0, { status: "draft", payload: null });

    expect(planPuzzleSchedule([draft], "2026-02-01")).toEqual([]);
  });

  it("rejects bank puzzles passed into daily scheduling", () => {
    const bankRow = createRow(0, { usage: "bank" });

    expect(() => planPuzzleSchedule([bankRow], "2026-02-01")).toThrow("Bank puzzle");
  });

  it.each([
    {
      name: "a draft with a date",
      rows: [createRow(0, { status: "draft", publish_date: "2026-02-01" })],
      message: "has a publish_date",
    },
    {
      name: "duplicate publication dates",
      rows: [
        createRow(0, { publish_date: "2026-02-01" }),
        createRow(1, { publish_date: "2026-02-01" }),
      ],
      message: "Duplicate publish_date",
    },
    {
      name: "a date before launch",
      rows: [createRow(0, { publish_date: "2026-01-31" })],
      message: "before launch date",
    },
    {
      name: "invalid approved content",
      rows: [createRow(0, { payload: { groups: [] } })],
      message: "has invalid content",
    },
    {
      name: "a payload identity mismatch",
      rows: [createRow(0, { payload: createPuzzle(1) })],
      message: "does not match its payload identity",
    },
  ])("rejects $name", ({ rows, message }) => {
    expect(() => planPuzzleSchedule(rows, "2026-02-01")).toThrow(message);
  });

  it("rejects duplicate UUIDs and invalid launch dates", () => {
    const row = createRow(0);
    expect(() => planPuzzleSchedule([row, row], "2026-02-01")).toThrow(
      "Duplicate puzzle UUID",
    );
    expect(() => planPuzzleSchedule([], "2026-02-30")).toThrow(
      "not a valid calendar date",
    );
  });
});

describe("publishApprovedPuzzles", () => {
  it("writes all assignments with one atomic bulk upsert", async () => {
    const rows = [createRow(0), createRow(1)];
    const upsertScheduled = vi.fn().mockResolvedValue(undefined);

    const scheduled = await publishApprovedPuzzles(rows, "2026-02-01", {
      upsertScheduled,
    });

    expect(scheduled).toHaveLength(2);
    expect(upsertScheduled).toHaveBeenCalledOnce();
    expect(upsertScheduled).toHaveBeenCalledWith(scheduled);
  });

  it("does not write when every approved puzzle is already scheduled", async () => {
    const upsertScheduled = vi.fn();
    const row = createRow(0, { publish_date: "2026-02-01" });

    await expect(
      publishApprovedPuzzles([row], "2026-02-01", { upsertScheduled }),
    ).resolves.toEqual([]);
    expect(upsertScheduled).not.toHaveBeenCalled();
  });

  it("performs no write when preflight validation fails", async () => {
    const upsertScheduled = vi.fn();
    const rows = [
      createRow(0, { publish_date: "2026-02-01" }),
      createRow(1, { publish_date: "2026-02-01" }),
    ];

    await expect(
      publishApprovedPuzzles(rows, "2026-02-01", { upsertScheduled }),
    ).rejects.toThrow("Duplicate publish_date");
    expect(upsertScheduled).not.toHaveBeenCalled();
  });
});

describe("parsePuzzlePublishEnvironment", () => {
  const environment = {
    SUPABASE_URL: "https://db.madarik.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "sb_secret_12345678901234567890",
    MADARIK_LAUNCH_DATE: "2026-02-01",
  };

  it("requires valid service credentials and a real launch date", () => {
    expect(parsePuzzlePublishEnvironment(environment)).toEqual(environment);
    expect(() =>
      parsePuzzlePublishEnvironment({
        ...environment,
        MADARIK_LAUNCH_DATE: "2026-02-30",
      }),
    ).toThrow("MADARIK_LAUNCH_DATE is required");
    expect(() =>
      parsePuzzlePublishEnvironment({
        ...environment,
        MADARIK_LAUNCH_DATE: undefined,
      }),
    ).toThrow("MADARIK_LAUNCH_DATE is required");
  });
});
