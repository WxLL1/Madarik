import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  BLITZ_ARITHMETIC_TIER_RULES,
  BLITZ_ODD_ONE_OUT_CATEGORY_TIERS,
  BLITZ_PATTERN_TIER_RULES,
  BLITZ_SEQUENCE_TIER_RULES,
  blitzBankItemSchema,
  blitzTierMatchesDifficulty,
  recomputeAnswer,
} from "../../lib/game/speed-blitz";
import type { RandomSource } from "../../lib/game/shuffle";
import {
  BLITZ_MAX_PER_TIER,
  ODD_ONE_OUT_WORDS,
  PATTERN_CYCLES,
  PATTERN_DISTRACTOR_WORDS,
  canonicalQuestionKey,
  generateBlitzDrafts,
  generateBlitzQuestions,
  parseGenerationCliArgs,
  planGeneration,
} from "./generation";
import { createBlitzValidationReport, validateBlitzPath } from "./validation";

function createSeededRandom(seed: number): RandomSource {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const temporaryDirectories: string[] = [];

async function createTemporaryDirectory(): Promise<string> {
  const directory = await mkdtemp(
    path.join(process.cwd(), "scripts/speed-blitz/.tmp-generation-"),
  );
  temporaryDirectories.push(directory);
  return directory;
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

describe("planGeneration", () => {
  it("splits the per-tier count evenly and keeps the total exact", () => {
    const plan = planGeneration(
      60,
      [1, 2, 3],
      ["arithmetic", "sequence", "odd_one_out", "pattern"],
    );

    expect(plan).toHaveLength(180);
    for (const tier of [1, 2, 3]) {
      const tierEntries = plan.filter((entry) => entry.tier === tier);
      expect(tierEntries).toHaveLength(60);
      for (const type of ["arithmetic", "sequence", "odd_one_out", "pattern"]) {
        expect(tierEntries.filter((entry) => entry.type === type)).toHaveLength(15);
      }
    }
  });

  it("hands the remainder to the earlier types", () => {
    const plan = planGeneration(
      5,
      [2],
      ["arithmetic", "sequence", "odd_one_out", "pattern"],
    );
    expect(plan.filter((entry) => entry.type === "arithmetic")).toHaveLength(2);
    expect(plan.filter((entry) => entry.type === "pattern")).toHaveLength(1);
    expect(plan).toHaveLength(5);
  });
});

describe("generateBlitzQuestions", () => {
  it("produces schema-valid, self-consistent, tier-correct questions", () => {
    const items = generateBlitzQuestions(
      {
        perTier: 8,
        tiers: [1, 2, 3],
        types: ["arithmetic", "sequence", "odd_one_out", "pattern"],
      },
      createSeededRandom(20260301),
    );

    expect(items).toHaveLength(24);
    for (const item of items) {
      const parsed = blitzBankItemSchema.safeParse(item);
      expect(parsed.success).toBe(true);
      expect(recomputeAnswer(item)).toBe(item.answer);
      expect(blitzTierMatchesDifficulty(item)).toBe(true);
    }
  });

  it("is deterministic for a seeded random source", () => {
    // randomUUID() makes the ids differ between runs; the content is what the
    // seed pins, and JSON.stringify drops the undefined id key.
    const stripIds = (items: readonly { readonly id: string }[]) =>
      JSON.stringify(items.map((item) => ({ ...item, id: undefined })));
    const first = stripIds(
      generateBlitzQuestions(
        {
          perTier: 4,
          tiers: [2],
          types: ["arithmetic", "sequence", "odd_one_out", "pattern"],
        },
        createSeededRandom(42),
      ),
    );
    const second = stripIds(
      generateBlitzQuestions(
        {
          perTier: 4,
          tiers: [2],
          types: ["arithmetic", "sequence", "odd_one_out", "pattern"],
        },
        createSeededRandom(42),
      ),
    );

    expect(second).toBe(first);
  });

  it("never repeats canonical question stems within a batch, even with shuffled options", () => {
    const items = generateBlitzQuestions(
      {
        perTier: 24,
        tiers: [1, 2, 3],
        types: ["arithmetic", "sequence", "odd_one_out", "pattern"],
      },
      createSeededRandom(7),
    );
    const keys = items.map(canonicalQuestionKey);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("supports generating a full 3,000-question batch (1,000 per tier) cleanly", () => {
    const items = generateBlitzQuestions(
      {
        perTier: 1000,
        tiers: [1, 2, 3],
        types: ["arithmetic", "sequence", "odd_one_out", "pattern"],
      },
      createSeededRandom(20261201),
    );

    expect(items).toHaveLength(3000);
    const report = createBlitzValidationReport(
      items.map((item) => ({ filePath: `${item.id}.json`, input: item })),
    );
    expect(report.issues).toEqual([]);
    expect(new Set(items.map(canonicalQuestionKey)).size).toBe(3000);
  });

  it("respects the tier windows for every generated arithmetic question", () => {
    const items = generateBlitzQuestions(
      { perTier: 20, tiers: [1, 2, 3], types: ["arithmetic"] },
      createSeededRandom(99),
    );

    expect(items).toHaveLength(60);
    for (const item of items) {
      if (item.payload.kind !== "arithmetic") {
        continue;
      }
      const rule = BLITZ_ARITHMETIC_TIER_RULES[item.tier]!;
      expect(rule.operators).toContain(item.payload.op);
    }
  });

  it("draws odd-one-out words from same-tier registered categories", () => {
    const items = generateBlitzQuestions(
      { perTier: 8, tiers: [1, 2, 3], types: ["odd_one_out"] },
      createSeededRandom(15),
    );

    for (const item of items) {
      if (item.payload.kind !== "odd_one_out") {
        continue;
      }
      const categoryTiers = [...new Set(item.payload.categories)].map(
        (category) => BLITZ_ODD_ONE_OUT_CATEGORY_TIERS[category],
      );
      expect(categoryTiers).toHaveLength(2);
      expect(categoryTiers.every((tier) => tier === item.tier)).toBe(true);
      expect(item.payload.options).toHaveLength(4);
    }
  });

  it("keeps pattern cycle lengths inside the tier window and varies shownCount across 4–7", () => {
    const items = generateBlitzQuestions(
      { perTier: 80, tiers: [1, 3], types: ["pattern"] },
      createSeededRandom(23),
    );

    const seenShownCounts = new Set<number>();
    for (const item of items) {
      if (item.payload.kind !== "pattern") {
        continue;
      }
      const rule = BLITZ_PATTERN_TIER_RULES[item.tier]!;
      expect(item.payload.cycle.length).toBeGreaterThanOrEqual(rule.cycleLengthMin);
      expect(item.payload.cycle.length).toBeLessThanOrEqual(rule.cycleLengthMax);
      expect(item.payload.shownCount).toBeGreaterThanOrEqual(4);
      expect(item.payload.shownCount).toBeLessThanOrEqual(7);
      seenShownCounts.add(item.payload.shownCount);
    }
    expect([...seenShownCounts].sort((a, b) => a - b)).toEqual([4, 5, 6, 7]);
  });

  it("includes descending sequences in Tiers 2–3 while keeping all terms non-negative", () => {
    const items = generateBlitzQuestions(
      { perTier: 80, tiers: [2, 3], types: ["sequence"] },
      createSeededRandom(2026),
    );
    const descending = items.filter(
      (item) =>
        item.payload.kind === "sequence" &&
        item.payload.rule.kind === "arithmetic" &&
        item.payload.rule.step < 0,
    );
    expect(descending.length).toBeGreaterThan(0);
    for (const item of descending) {
      if (item.payload.kind === "sequence" && item.payload.rule.kind === "arithmetic") {
        const last =
          item.payload.rule.start +
          item.payload.rule.step * (item.payload.termsCount - 1);
        expect(last).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("ships 36+ non-overlapping MSA odd-one-out pools and 60+ distinct pattern cycles", () => {
    const categories = Object.keys(BLITZ_ODD_ONE_OUT_CATEGORY_TIERS);
    expect(categories.length).toBeGreaterThanOrEqual(36);

    const allOddWords = new Set<string>();
    for (const category of categories) {
      const words = ODD_ONE_OUT_WORDS[category] ?? [];
      expect(words.length).toBeGreaterThanOrEqual(10);
      expect(words.length).toBeLessThanOrEqual(12);
      for (const word of words) {
        expect(word.length).toBeGreaterThan(0);
        expect(word.length).toBeLessThanOrEqual(60);
        expect(/[\u0660-\u0669A-Za-z]/.test(word)).toBe(false);
        expect(allOddWords.has(word)).toBe(false);
        allOddWords.add(word);
      }
    }

    const totalCycles =
      (PATTERN_CYCLES[2]?.length ?? 0) +
      (PATTERN_CYCLES[3]?.length ?? 0) +
      (PATTERN_CYCLES[4]?.length ?? 0);
    expect(totalCycles).toBeGreaterThanOrEqual(60);
    for (const [length, cycles] of Object.entries(PATTERN_CYCLES)) {
      const seenCycles = new Set<string>();
      for (const cycle of cycles) {
        expect(cycle).toHaveLength(Number(length));
        expect(new Set(cycle).size).toBe(cycle.length);
        const key = cycle.join("|");
        expect(seenCycles.has(key)).toBe(false);
        seenCycles.add(key);
      }
    }
    expect(PATTERN_DISTRACTOR_WORDS.length).toBeGreaterThanOrEqual(50);
  });

  it("uses only the sequence rules its tier allows", () => {
    const items = generateBlitzQuestions(
      { perTier: 10, tiers: [1, 2, 3], types: ["sequence"] },
      createSeededRandom(31),
    );

    for (const item of items) {
      if (item.payload.kind !== "sequence") {
        continue;
      }
      const rule = BLITZ_SEQUENCE_TIER_RULES[item.tier]!;
      expect(rule.rules).toContain(item.payload.rule.kind);
    }
  });
});

describe("generateBlitzDrafts", () => {
  it("writes one UUID-named file per question and draws distinct stems on subsequent runs", async () => {
    const directory = await createTemporaryDirectory();
    const seeded = createSeededRandom(2026);

    const firstRun = await generateBlitzDrafts({
      perTier: 4,
      tier: "all",
      type: "all",
      outputDirectory: directory,
      random: seeded,
    });
    expect(firstRun).toHaveLength(12);

    const fileNames = await readdir(directory);
    expect(fileNames.filter((name) => name.endsWith(".json"))).toHaveLength(12);
    for (const fileName of fileNames) {
      expect(fileName).toMatch(/\.json$/);
      const parsed = blitzBankItemSchema.safeParse(
        JSON.parse(await readFile(path.join(directory, fileName), "utf8")),
      );
      expect(parsed.success).toBe(true);
    }

    const secondRun = await generateBlitzDrafts({
      perTier: 4,
      tier: "all",
      type: "all",
      outputDirectory: directory,
      random: createSeededRandom(2026),
    });
    expect(secondRun).toHaveLength(12);

    const allFiles = (await readdir(directory)).filter((name) =>
      name.endsWith(".json"),
    );
    expect(allFiles).toHaveLength(24);
    const items = await Promise.all(
      allFiles.map(async (name) =>
        blitzBankItemSchema.parse(
          JSON.parse(await readFile(path.join(directory, name), "utf8")),
        ),
      ),
    );
    expect(new Set(items.map(canonicalQuestionKey)).size).toBe(24);
  });
});

describe("generateBlitzDrafts output passes the validator", () => {
  it("validates a freshly generated directory cleanly", async () => {
    const directory = await createTemporaryDirectory();
    await generateBlitzDrafts({
      perTier: 6,
      tier: "all",
      type: "all",
      outputDirectory: directory,
      random: createSeededRandom(555),
    });

    const report = await validateBlitzPath(directory);
    expect(report.issues).toEqual([]);
    expect(report.items).toHaveLength(18);
  });
});

describe("parseGenerationCliArgs", () => {
  it("defaults to 60 per tier across all tiers and types", () => {
    expect(parseGenerationCliArgs([])).toEqual({
      help: false,
      perTier: 60,
      tier: "all",
      type: "all",
      output: undefined,
    });
  });

  it("parses explicit options and rejects invalid ones", () => {
    expect(
      parseGenerationCliArgs([
        "--per-tier",
        "10",
        "--tier",
        "2",
        "--type",
        "arithmetic",
      ]),
    ).toEqual({
      help: false,
      perTier: 10,
      tier: "2",
      type: "arithmetic",
      output: undefined,
    });

    expect(
      parseGenerationCliArgs(["--per-tier", "1000", "--tier", "all"]),
    ).toMatchObject({ perTier: 1000, tier: "all" });
    expect(parseGenerationCliArgs(["--per-tier", "2000"])).toMatchObject({
      perTier: BLITZ_MAX_PER_TIER,
    });
    expect(parseGenerationCliArgs(["--help"])).toEqual({ help: true });
    expect(() => parseGenerationCliArgs(["--per-tier", "0"])).toThrow("--per-tier");
    expect(() => parseGenerationCliArgs(["--per-tier", "2001"])).toThrow("--per-tier");
    expect(() => parseGenerationCliArgs(["--tier", "4"])).toThrow("--tier");
    expect(() => parseGenerationCliArgs(["--type", "riddles"])).toThrow("--type");
    expect(() => parseGenerationCliArgs(["--output", " "])).toThrow("--output");
  });
});
