import { describe, expect, it, vi } from "vitest";

import type { Puzzle } from "../../lib/game/schemas";
import { parseImportCliArgs } from "./import-drafts";
import {
  PUZZLE_IMPORT_CHUNK_SIZE,
  importDraftPuzzles,
  parsePuzzleImportEnvironment,
} from "./import-puzzles";

function createPuzzle(index: number): Puzzle {
  return {
    id: `20000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    type: "word_connections",
    groups: [1, 2, 3, 4].map((difficulty) => ({
      label: `مجموعة ${difficulty}`,
      difficulty: difficulty as 1 | 2 | 3 | 4,
      words: [1, 2, 3, 4].map((word) => `لفظة${index}_${difficulty}_${word}`),
    })),
  };
}

describe("importDraftPuzzles", () => {
  it("upserts every validated puzzle as an unpublished bank draft by default", async () => {
    const puzzles = [createPuzzle(0), createPuzzle(1)];
    const findExisting = vi.fn().mockResolvedValue([]);
    const upsertDrafts = vi.fn().mockResolvedValue(undefined);

    await expect(
      importDraftPuzzles(puzzles, { findExisting, upsertDrafts }),
    ).resolves.toEqual({ imported: 2, skippedIds: [] });

    expect(findExisting).toHaveBeenCalledWith(puzzles.map((puzzle) => puzzle.id));
    expect(upsertDrafts).toHaveBeenCalledOnce();
    expect(upsertDrafts.mock.calls[0]?.[0]).toEqual(
      puzzles.map((puzzle) => ({
        id: puzzle.id,
        type: "word_connections",
        payload: puzzle,
        status: "draft",
        usage: "bank",
        publish_date: null,
      })),
    );
  });

  it("supports importing with usage 'daily' in bounded chunks", async () => {
    const puzzles = Array.from({ length: PUZZLE_IMPORT_CHUNK_SIZE + 2 }, (_, index) =>
      createPuzzle(index),
    );
    const findExisting = vi.fn().mockResolvedValue([]);
    const upsertDrafts = vi.fn().mockResolvedValue(undefined);

    const result = await importDraftPuzzles(
      puzzles,
      { findExisting, upsertDrafts },
      { usage: "daily" },
    );

    expect(result).toEqual({
      imported: PUZZLE_IMPORT_CHUNK_SIZE + 2,
      skippedIds: [],
    });
    expect(upsertDrafts).toHaveBeenCalledTimes(2);
    expect(upsertDrafts.mock.calls[0]?.[0]).toHaveLength(PUZZLE_IMPORT_CHUNK_SIZE);
    expect(upsertDrafts.mock.calls[1]?.[0]).toHaveLength(2);
    expect(upsertDrafts.mock.calls[0]?.[0]?.[0]?.usage).toBe("daily");
  });

  it("refuses to overwrite approved puzzles by default", async () => {
    const puzzle = createPuzzle(0);
    const findExisting = vi
      .fn()
      .mockResolvedValue([{ id: puzzle.id, status: "approved" }]);
    const upsertDrafts = vi.fn();

    await expect(
      importDraftPuzzles([puzzle], { findExisting, upsertDrafts }),
    ).rejects.toThrow("Refusing to import over approved puzzles");
    expect(upsertDrafts).not.toHaveBeenCalled();
  });

  it("skips already-approved puzzles when skipApproved is true", async () => {
    const approved = createPuzzle(0);
    const fresh = createPuzzle(1);
    const findExisting = vi
      .fn()
      .mockResolvedValue([{ id: approved.id, status: "approved" }]);
    const upsertDrafts = vi.fn().mockResolvedValue(undefined);

    await expect(
      importDraftPuzzles(
        [approved, fresh],
        { findExisting, upsertDrafts },
        { skipApproved: true },
      ),
    ).resolves.toEqual({ imported: 1, skippedIds: [approved.id] });

    expect(upsertDrafts).toHaveBeenCalledOnce();
    expect(upsertDrafts.mock.calls[0]?.[0]).toHaveLength(1);
    expect(upsertDrafts.mock.calls[0]?.[0]?.[0]?.id).toBe(fresh.id);
  });

  it("rejects normalized collisions before querying or writing", async () => {
    const first = createPuzzle(0);
    const second = createPuzzle(1);
    first.groups[0]!.words[0] = "أسد";
    second.groups[0]!.words[0] = "اسد";
    const findExisting = vi.fn();
    const upsertDrafts = vi.fn();

    await expect(
      importDraftPuzzles([first, second], { findExisting, upsertDrafts }),
    ).rejects.toThrow("Refusing to import invalid drafts");
    expect(findExisting).not.toHaveBeenCalled();
    expect(upsertDrafts).not.toHaveBeenCalled();
  });

  it("rejects an empty import", async () => {
    const findExisting = vi.fn();
    const upsertDrafts = vi.fn();

    await expect(
      importDraftPuzzles([], { findExisting, upsertDrafts }),
    ).rejects.toThrow("No puzzle drafts");
    expect(findExisting).not.toHaveBeenCalled();
  });
});

describe("parseImportCliArgs", () => {
  it("defaults to bank usage and supports daily, --skip-approved, and --path", () => {
    expect(parseImportCliArgs([])).toMatchObject({
      help: false,
      usage: "bank",
      skipApproved: false,
    });
    expect(
      parseImportCliArgs(["--usage", "daily", "--skip-approved", "--path", "custom"]),
    ).toMatchObject({
      help: false,
      usage: "daily",
      skipApproved: true,
    });
    expect(() => parseImportCliArgs(["--usage", "invalid"])).toThrow(
      "--usage must be one of bank, daily",
    );
  });
});

describe("parsePuzzleImportEnvironment", () => {
  const serviceRoleJwt = `e30.${Buffer.from(
    JSON.stringify({ role: "service_role" }),
  ).toString("base64url")}.signature-that-is-long-enough`;

  it("accepts legacy service_role JWTs and new secret keys", () => {
    expect(
      parsePuzzleImportEnvironment({
        SUPABASE_URL: "https://db.madarik.supabase.co",
        SUPABASE_SERVICE_ROLE_KEY: serviceRoleJwt,
      }),
    ).toEqual({
      SUPABASE_URL: "https://db.madarik.supabase.co",
      SUPABASE_SERVICE_ROLE_KEY: serviceRoleJwt,
    });

    expect(
      parsePuzzleImportEnvironment({
        SUPABASE_URL: "https://db.madarik.supabase.co",
        SUPABASE_SERVICE_ROLE_KEY: "sb_secret_12345678901234567890",
      }).SUPABASE_SERVICE_ROLE_KEY.startsWith("sb_secret_"),
    ).toBe(true);
  });

  it("rejects anon keys and missing configuration", () => {
    const anonJwt = `e30.${Buffer.from(JSON.stringify({ role: "anon" })).toString(
      "base64url",
    )}.signature-that-is-long-enough`;

    expect(() =>
      parsePuzzleImportEnvironment({
        SUPABASE_URL: "https://db.madarik.supabase.co",
        SUPABASE_SERVICE_ROLE_KEY: anonJwt,
      }),
    ).toThrow("must have the service_role role");
    expect(() => parsePuzzleImportEnvironment({})).toThrow(
      "Invalid puzzle import environment",
    );
  });
});
