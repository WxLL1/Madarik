import { describe, expect, it } from "vitest";

import {
  PUZZLE_BATCH_SIZE,
  PUZZLE_SYSTEM_PROMPT,
  createPuzzleUserPrompt,
} from "./prompt";

describe("puzzle prompt", () => {
  it("requests one strict JSON batch of ten puzzles", () => {
    const prompt = createPuzzleUserPrompt();

    expect(PUZZLE_BATCH_SIZE).toBe(10);
    expect(prompt).toContain("أنشئ 10 ألغاز مكتملة");
    expect(prompt).toContain("10 عناصر بالضبط");
    expect(prompt).toContain("puzzles");
    expect(prompt).toContain("[]");
    expect(PUZZLE_SYSTEM_PROMPT).toContain("json خامًا فقط");
    expect(PUZZLE_SYSTEM_PROMPT).toContain("4 مجموعات بالضبط");
    expect(PUZZLE_SYSTEM_PROMPT).toContain("4 كلمات عربية");
  });

  it("requires distinct group domains, common words, and real difficulty growth", () => {
    expect(PUZZLE_SYSTEM_PROMPT).toContain("متباعدة ولا يتداخل بعضها مع بعض");
    expect(PUZZLE_SYSTEM_PROMPT).toContain("كلمات شائعة مفهومة");
    expect(PUZZLE_SYSTEM_PROMPT).toContain("علاقة استدلالية أقل ظهورًا");
  });

  it("includes a structural JSON example for JSON Output mode", () => {
    expect(PUZZLE_SYSTEM_PROMPT).toContain("قالب البنية التالي للتوضيح فقط");
    expect(PUZZLE_SYSTEM_PROMPT).toContain('"type":"word_connections"');
    expect(PUZZLE_SYSTEM_PROMPT).toContain('"difficulty":4');
  });

  it("serializes existing normalized words as exclusion data", () => {
    const existingNormalizedWords = ["شمس", "قمر", "كلمة خاصة"];
    const prompt = createPuzzleUserPrompt({ existingNormalizedWords });

    expect(prompt).toContain(JSON.stringify(existingNormalizedWords));
    expect(prompt).toContain("قائمة كلمات محظورة حظرًا تامًا");
  });

  it("adds overall difficulty guidance without changing the four levels", () => {
    const prompt = createPuzzleUserPrompt({ difficulty: 4 });

    expect(prompt).toContain("هو 4 من 4");
    expect(prompt).toContain("توجيه للتأليف فقط");
    expect(prompt).toContain("المستويات الأربعة");
  });

  it("asks retried batches for substantially different content", () => {
    const prompt = createPuzzleUserPrompt({ attempt: 3 });

    expect(prompt).toContain("هذه المحاولة رقم 3");
    expect(prompt).toContain("غيّر المواضيع والأمثلة");
    expect(createPuzzleUserPrompt({ attempt: 1 })).not.toContain("هذه المحاولة رقم");
  });

  it("adds optional theme guidance without narrowing the four levels", () => {
    const prompt = createPuzzleUserPrompt({ theme: "علوم الفضاء", difficulty: 2 });

    expect(prompt).toContain("علوم الفضاء");
    expect(prompt).toContain("اجعل مجموعات كل لغز متمايزة");
    expect(prompt).toContain("هو 2 من 4");
    expect(prompt).toContain("المستويات الأربعة");
  });
});
