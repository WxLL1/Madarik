import { describe, expect, it } from "vitest";

import { getRankProgress, RANKS } from "./ranks";

describe("RANKS", () => {
  it("is the pinned 10-rank ladder with byte-exact Arabic names (PRD §5.8)", () => {
    expect(RANKS).toEqual([
      { level: 1, name: "مبتدئ", threshold: 0 },
      { level: 2, name: "متدرّب", threshold: 300 },
      { level: 3, name: "ناشط", threshold: 800 },
      { level: 4, name: "متنبّه", threshold: 1_500 },
      { level: 5, name: "فطِن", threshold: 2_500 },
      { level: 6, name: "بارع", threshold: 4_000 },
      { level: 7, name: "ماهر", threshold: 6_000 },
      { level: 8, name: "محترف", threshold: 9_000 },
      { level: 9, name: "خبير", threshold: 13_000 },
      { level: 10, name: "أسطورة", threshold: 18_000 },
    ]);
  });
});

describe("getRankProgress", () => {
  it.each([
    [0, 1, "مبتدئ"],
    [299, 1, "مبتدئ"],
    [300, 2, "متدرّب"],
    [799, 2, "متدرّب"],
    [800, 3, "ناشط"],
    [1_500, 4, "متنبّه"],
    [2_500, 5, "فطِن"],
    [4_000, 6, "بارع"],
    [6_000, 7, "ماهر"],
    [9_000, 8, "محترف"],
    [13_000, 9, "خبير"],
    [18_000, 10, "أسطورة"],
    [1_000_000, 10, "أسطورة"],
  ])("places %i XP at rank %i (%s)", (totalXp, level, name) => {
    const progress = getRankProgress(totalXp);

    expect(progress.level).toBe(level);
    expect(progress.name).toBe(name);
    expect(progress.threshold).toBe(RANKS[level - 1].threshold);
  });

  it("describes the progress to the next rank", () => {
    const progress = getRankProgress(1_240);

    expect(progress.level).toBe(3);
    expect(progress.name).toBe("ناشط");
    expect(progress.next).toEqual({ level: 4, name: "متنبّه", threshold: 1_500 });
    expect(progress.xpToNext).toBe(260);
  });

  it("shows the full distance on the first day", () => {
    const progress = getRankProgress(0);

    expect(progress.name).toBe("مبتدئ");
    expect(progress.next?.name).toBe("متدرّب");
    expect(progress.xpToNext).toBe(300);
  });

  it("has no next rank at the top of the ladder", () => {
    const progress = getRankProgress(18_000);

    expect(progress.name).toBe("أسطورة");
    expect(progress.next).toBeNull();
    expect(progress.xpToNext).toBeNull();
  });

  it("crosses ranks one XP at a time", () => {
    expect(getRankProgress(299).next?.threshold).toBe(300);
    expect(getRankProgress(300).xpToNext).toBe(500);
  });

  it.each([-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects invalid total XP %s",
    (totalXp) => {
      expect(() => getRankProgress(totalXp)).toThrow(RangeError);
    },
  );
});
