import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { puzzleSchema } from "../../lib/game/schemas";
import { generateAiPuzzleDrafts } from "./ai-draft";

const tempDirs: string[] = [];

async function makeTempDir() {
  const dir = await mkdtemp(path.join(os.tmpdir(), "madarik-ai-draft-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

const SAMPLE_AI_PUZZLE = {
  groups: [
    {
      difficulty: 1,
      label: "فواكه صيفية",
      words: ["تفاح", "عنب", "موز", "خوخ"],
    },
    {
      difficulty: 2,
      label: "أجرام سماوية",
      words: ["شمس", "قمر", "نجم", "كوكب"],
    },
    {
      difficulty: 3,
      label: "معالم مائية",
      words: ["بحر", "نهر", "محيط", "خليج"],
      note: "تتدرّج هذه المسمّيات من المجرى العذب المحدود إلى المسطّح الواسع.",
    },
    {
      difficulty: 4,
      label: "حيوانات مفترسة",
      words: ["أسد", "نمر", "فهد", "ذئب"],
      note: "تُطلق العرب على الأسد عشرات الأسماء منها الضرغام والغضنفر.",
    },
  ],
};

describe("offline AI puzzle draft helper (scripts/puzzles/ai-draft.ts)", () => {
  it("writes a validated draft JSON preserving optional linguistic notes on difficulty 3-4", async () => {
    const dir = await makeTempDir();
    const res = await generateAiPuzzleDrafts({
      topic: "الطبيعة واللغة",
      outputDirectory: dir,
      requestDraft: async () => SAMPLE_AI_PUZZLE,
    });

    expect(res.filePaths).toHaveLength(1);
    const written = JSON.parse(await readFile(res.filePaths[0]!, "utf8"));
    const parsed = puzzleSchema.parse(written);
    expect(parsed.groups[2]?.note).toContain("المجرى العذب");
    expect(parsed.groups[3]?.note).toContain("الأسد");
    expect("status" in written).toBe(false);
  });

  it("rejects normalized Arabic word overlaps against existing drafts", async () => {
    const dir = await makeTempDir();
    await generateAiPuzzleDrafts({
      outputDirectory: dir,
      requestDraft: async () => SAMPLE_AI_PUZZLE,
    });

    const overlapping = structuredClone(SAMPLE_AI_PUZZLE);
    // Use alef-hamza + diacritics on the same word "اسد" -> normalizes identically.
    overlapping.groups[3]!.words[0] = "اَسَدٌ";

    await expect(
      generateAiPuzzleDrafts({
        outputDirectory: dir,
        requestDraft: async () => overlapping,
      }),
    ).rejects.toThrow(/already used|validation/i);
  });

  it("rejects Latin characters or malformed Arabic output from the offline provider", async () => {
    const dir = await makeTempDir();
    const invalid = structuredClone(SAMPLE_AI_PUZZLE);
    invalid.groups[2]!.note = "Includes English text";

    await expect(
      generateAiPuzzleDrafts({
        outputDirectory: dir,
        requestDraft: async () => invalid,
      }),
    ).rejects.toThrow(/Arabic text validation/i);
  });
});
