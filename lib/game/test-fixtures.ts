import type { Puzzle } from "./schemas";

export function createTestPuzzle(): Puzzle {
  return {
    id: "123e4567-e89b-42d3-a456-426614174000",
    type: "word_connections",
    groups: [
      {
        label: "أجرام سماوية",
        difficulty: 1,
        words: ["شمس", "قمر", "نجم", "كوكب"],
      },
      {
        label: "مسطحات مائية",
        difficulty: 2,
        words: ["بحر", "نهر", "محيط", "خليج"],
      },
      {
        label: "حيوانات برية",
        difficulty: 3,
        words: ["أسد", "نمر", "فهد", "ذئب"],
      },
      {
        label: "فواكه",
        difficulty: 4,
        words: ["تفاح", "عنب", "موز", "خوخ"],
      },
    ],
  };
}
