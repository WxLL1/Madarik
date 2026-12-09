import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { logicBankItemSchema, type LogicBankItem } from "../../lib/game/logic-grid";
import { phraseLogicSkeletonWithAi } from "./ai-phrase";

const tempDirs: string[] = [];

async function makeTempDir() {
  const dir = await mkdtemp(path.join(os.tmpdir(), "madarik-ai-phrase-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

const UNIQUE_3X3_SKELETON: LogicBankItem = {
  id: "11111111-1111-4111-8111-111111111111",
  size: 3,
  payload: {
    title: "قالب تجريبي",
    categories: [
      { label: "الأشخاص", items: ["ش1", "ش2", "ش3"] },
      { label: "المدن", items: ["م1", "م2", "م3"] },
      { label: "الهوايات", items: ["ه1", "ه2", "ه3"] },
    ],
    clues: [
      { text: "", relation: { kind: "is", category: 1, item: 0, primary: 0 } },
      { text: "", relation: { kind: "is", category: 2, item: 1, primary: 0 } },
      { text: "", relation: { kind: "isNot", category: 1, item: 1, primary: 1 } },
      {
        text: "",
        relation: {
          kind: "together",
          categoryA: 1,
          itemA: 1,
          categoryB: 2,
          itemB: 2,
        },
      },
    ],
  },
  solution: [
    [0, 2, 1],
    [1, 0, 2],
  ],
};

const VALID_PHRASING = {
  title: "رحلة الأصدقاء إلى المدن العربية",
  categories: [
    { label: "الأصدقاء", items: ["سالم", "ليلى", "طارق"] },
    { label: "المدن", items: ["الرياض", "مسقط", "بيروت"] },
    { label: "الهوايات", items: ["القراءة", "التصوير", "السباحة"] },
  ],
  clueTexts: [
    "يسكن سالم في مدينة الرياض.",
    "يهوى سالم ممارسة التصوير.",
    "لا تسكن ليلى في مدينة مسقط.",
    "من يسكن في مسقط يمارس هواية السباحة.",
  ],
};

describe("offline AI Logic Grid phrasing helper (scripts/logic-grid/ai-phrase.ts)", () => {
  it("phrases a verified unique-solution skeleton into MSA draft JSON", async () => {
    const dir = await makeTempDir();
    const res = await phraseLogicSkeletonWithAi({
      skeleton: UNIQUE_3X3_SKELETON,
      topic: "السفر والهوايات",
      outputDirectory: dir,
      requestPhrasing: async () => VALID_PHRASING,
    });

    const written = JSON.parse(await readFile(res.filePath, "utf8"));
    const parsed = logicBankItemSchema.parse(written);
    expect(parsed.payload.title).toBe("رحلة الأصدقاء إلى المدن العربية");
    expect(parsed.solution).toEqual(UNIQUE_3X3_SKELETON.solution);
    expect("status" in written).toBe(false);
  });

  it("rejects mismatched clue terms or duplicate normalized titles across drafts", async () => {
    const dir = await makeTempDir();
    await phraseLogicSkeletonWithAi({
      skeleton: UNIQUE_3X3_SKELETON,
      outputDirectory: dir,
      requestPhrasing: async () => VALID_PHRASING,
    });

    // Duplicate title using alef-hamza / ta marbuta variation -> normalizes to same key!
    await expect(
      phraseLogicSkeletonWithAi({
        skeleton: UNIQUE_3X3_SKELETON,
        outputDirectory: dir,
        requestPhrasing: async () => ({
          ...VALID_PHRASING,
          title: "رحله الاصدقاء الي المدن العربيه",
        }),
      }),
    ).rejects.toThrow(/validation/i);

    // Clue text missing relation entity ("سالم" / "الرياض") fails collectLogicContentIssues!
    await expect(
      phraseLogicSkeletonWithAi({
        skeleton: UNIQUE_3X3_SKELETON,
        outputDirectory: dir,
        requestPhrasing: async () => ({
          ...VALID_PHRASING,
          title: "عنوان مختلف تمامًا",
          clueTexts: [
            "جملة عامة لا تذكر الشخص أو المدينة.",
            ...VALID_PHRASING.clueTexts.slice(1),
          ],
        }),
      }),
    ).rejects.toThrow(/validation/i);
  });
});
