// Achievement rules (PRD §5.10): the pinned initial set, unlocked server-side
// exactly once. This pure evaluation is the reference for the unlock step
// inside record_game_result (P2.2); user_achievements' primary key
// (user_id, achievement_key) makes a second row impossible at the schema level.

/** The pinned §5.10 set, byte-matching the seeded achievements catalog (P1.3). */
export const ACHIEVEMENT_KEYS = [
  "first_result",
  "streak_3",
  "streak_7",
  "streak_30",
  "matrix_level_5",
  "daily_perfect",
  "sudoku_6x6",
  "sudoku_9x9",
  "logic_first_4cat",
  "blitz_combo_10",
  "nback_3back_80",
] as const;

export type AchievementKey = (typeof ACHIEVEMENT_KEYS)[number];

export interface AchievementMetadata {
  readonly title: string;
  readonly description: string;
}

/**
 * Canonical §5.10 Arabic titles and descriptions matching the seeded
 * `achievements` table; shared by result screens as fallback labels when
 * `/api/me` has not loaded yet.
 */
export const ACHIEVEMENT_DEFAULTS: Readonly<
  Record<AchievementKey, AchievementMetadata>
> = {
  first_result: {
    title: "البداية",
    description: "أول نتيجة مسجّلة في أي لعبة.",
  },
  streak_3: {
    title: "سلسلة 3",
    description: "بلوغ سلسلة 3 أيام متتالية.",
  },
  streak_7: {
    title: "سلسلة 7",
    description: "بلوغ سلسلة 7 أيام متتالية.",
  },
  streak_30: {
    title: "سلسلة 30",
    description: "بلوغ سلسلة 30 يومًا متتاليًا.",
  },
  matrix_level_5: {
    title: "ذاكرة حادة",
    description: "بلوغ المستوى 5 في ذاكرة المصفوفة.",
  },
  daily_perfect: {
    title: "حلّي متكامل",
    description: "إنهاء لغز اليوم دون أي خطأ.",
  },
  sudoku_6x6: {
    title: "سودوكو 6×6",
    description: "أول حل لشبكة 6×6.",
  },
  sudoku_9x9: {
    title: "سودوكو 9×9",
    description: "أول حل لشبكة 9×9.",
  },
  logic_first_4cat: {
    title: "منطقي بارع",
    description: "أول حل لألغاز بأربع فئات.",
  },
  blitz_combo_10: {
    title: "كومبو 10",
    description: "بلوغ كومبو 10 في تشغيلة واحدة.",
  },
  nback_3back_80: {
    title: "ثلاثي الأبعاد",
    description: "جلسة 3-Back بدقة 80% أو أعلى.",
  },
};

/**
 * Resolves the Arabic title for an unlocked achievement key, preferring the
 * live `/api/me` catalog and falling back to the pinned §5.10 defaults.
 */
export function resolveAchievementTitle(
  key: string,
  catalog?: readonly { readonly key: string; readonly title: string }[],
): string {
  const fromCatalog = catalog?.find((entry) => entry.key === key)?.title;
  if (fromCatalog) {
    return fromCatalog;
  }
  if (key in ACHIEVEMENT_DEFAULTS) {
    return ACHIEVEMENT_DEFAULTS[key as AchievementKey].title;
  }
  return "إنجاز جديد";
}

/**
 * The facts of the result that just landed (and the state it updated), from
 * which unlocks are evaluated. Only the fields relevant to the game are set.
 */
export interface AchievementFacts {
  /** True whenever any result is being recorded (first_result). */
  readonly hasAnyResult?: boolean;
  /** Current streak after the recompute (streak_3 / streak_7 / streak_30). */
  readonly streakDays?: number;
  /** Matrix best level after this run merged in (matrix_level_5). */
  readonly matrixBestLevel?: number;
  /** Mistakes of a finished daily puzzle (legacy daily_perfect check). */
  readonly dailyMistakes?: number;
  /** True when all 6 daily puzzle stages passed with zero mistakes (daily_perfect). */
  readonly dailyPuzzlePerfect?: boolean;
  /** Grid size of a solved sudoku puzzle (sudoku_6x6 / sudoku_9x9). */
  readonly sudokuSolvedSize?: number;
  /** Category count of a solved logic puzzle (logic_first_4cat). */
  readonly logicCategoryCount?: number;
  /** Max combo of a closed blitz run (blitz_combo_10). */
  readonly blitzMaxCombo?: number;
  /** A finished N-Back session (nback_3back_80). */
  readonly nBackSession?: {
    readonly level: number;
    /** Session accuracy in percent (0–100). */
    readonly accuracy: number;
  };
}

function assertNonNegativeInteger(value: number, label: string): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${label} must be a non-negative safe integer.`);
  }
  return value;
}

function assertFacts(facts: AchievementFacts): void {
  if (facts.streakDays !== undefined) {
    assertNonNegativeInteger(facts.streakDays, "Streak days");
  }
  if (facts.matrixBestLevel !== undefined) {
    assertNonNegativeInteger(facts.matrixBestLevel, "Matrix best level");
  }
  if (facts.dailyMistakes !== undefined) {
    assertNonNegativeInteger(facts.dailyMistakes, "Daily mistakes");
  }
  if (facts.sudokuSolvedSize !== undefined) {
    assertNonNegativeInteger(facts.sudokuSolvedSize, "Sudoku size");
  }
  if (facts.logicCategoryCount !== undefined) {
    assertNonNegativeInteger(facts.logicCategoryCount, "Logic category count");
  }
  if (facts.blitzMaxCombo !== undefined) {
    assertNonNegativeInteger(facts.blitzMaxCombo, "Blitz max combo");
  }
  if (facts.nBackSession !== undefined) {
    const { level, accuracy } = facts.nBackSession;
    assertNonNegativeInteger(level, "N-Back level");
    if (!Number.isFinite(accuracy) || accuracy < 0 || accuracy > 100) {
      throw new RangeError("N-Back accuracy must be between 0 and 100.");
    }
  }
}

/**
 * Evaluates the facts against every unlock condition and returns the keys that
 * are newly unlocked — met, but absent from the already-unlocked list — in the
 * pinned catalog order. Unknown keys in the unlocked list throw: the catalog
 * is closed, so one means schema drift and must fail loudly.
 */
export function evaluateNewAchievements(
  facts: AchievementFacts,
  unlockedKeys: readonly string[],
): AchievementKey[] {
  assertFacts(facts);

  const unlocked = new Set<string>();
  for (const key of unlockedKeys) {
    if (!ACHIEVEMENT_KEYS.includes(key as AchievementKey)) {
      throw new RangeError(`Unknown achievement key: ${key}`);
    }
    unlocked.add(key);
  }

  const streakDays = facts.streakDays ?? 0;
  const met: AchievementKey[] = [];
  const consider = (key: AchievementKey, condition: boolean): void => {
    if (condition) {
      met.push(key);
    }
  };

  consider("first_result", facts.hasAnyResult === true);
  consider("streak_3", streakDays >= 3);
  consider("streak_7", streakDays >= 7);
  consider("streak_30", streakDays >= 30);
  consider("matrix_level_5", (facts.matrixBestLevel ?? 0) >= 5);
  consider(
    "daily_perfect",
    facts.dailyPuzzlePerfect === true || facts.dailyMistakes === 0,
  );
  // A 9×9 solve presupposes the server-enforced 6×6 chain (§5.12), so it
  // satisfies both sudoku achievements.
  consider("sudoku_6x6", (facts.sudokuSolvedSize ?? 0) >= 6);
  consider("sudoku_9x9", facts.sudokuSolvedSize === 9);
  consider("logic_first_4cat", (facts.logicCategoryCount ?? 0) >= 4);
  consider("blitz_combo_10", (facts.blitzMaxCombo ?? 0) >= 10);
  consider(
    "nback_3back_80",
    facts.nBackSession !== undefined &&
      facts.nBackSession.level === 3 &&
      facts.nBackSession.accuracy >= 80,
  );

  return met.filter((key) => !unlocked.has(key));
}
