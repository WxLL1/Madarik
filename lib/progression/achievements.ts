// Achievement rules (PRD §5.10): the pinned initial set, unlocked server-side
// exactly once. This pure evaluation is the reference for the unlock step
// inside record_game_result (P2.2); user_achievements' primary key
// (user_id, achievement_key) makes a second row impossible at the schema level.

/** The E5.2 expanded achievement set (20), byte-matching the seeded catalog. */
export const ACHIEVEMENT_KEYS = [
  "first_result",
  "streak_3",
  "streak_7",
  "streak_14",
  "streak_30",
  "matrix_level_5",
  "matrix_level_10",
  "daily_perfect",
  "daily_complete_5",
  "word_first_solve",
  "word_solves_10",
  "word_flawless",
  "sudoku_6x6",
  "sudoku_9x9",
  "logic_first_4cat",
  "reverse_length_6",
  "reverse_length_9",
  "blitz_weekly_participant",
  "blitz_combo_10",
  "nback_3back_80",
] as const;

export type AchievementKey = (typeof ACHIEVEMENT_KEYS)[number];

export interface AchievementMetadata {
  readonly title: string;
  readonly description: string;
}

/**
 * Canonical §5.10 / E5.2 Arabic titles and descriptions matching the seeded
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
  streak_14: {
    title: "سلسلة 14",
    description: "بلوغ سلسلة 14 يومًا متتاليًا.",
  },
  streak_30: {
    title: "سلسلة 30",
    description: "بلوغ سلسلة 30 يومًا متتاليًا.",
  },
  matrix_level_5: {
    title: "ذاكرة حادة",
    description: "بلوغ المستوى 5 في ذاكرة المصفوفة.",
  },
  matrix_level_10: {
    title: "ذاكرة راسخة",
    description: "بلوغ المستوى 10 في ذاكرة المصفوفة.",
  },
  daily_perfect: {
    title: "حلّي متكامل",
    description: "إنهاء لغز اليوم دون أي خطأ.",
  },
  daily_complete_5: {
    title: "مواظب لغز اليوم",
    description: "إنهاء 5 جولات في لغز اليوم.",
  },
  word_first_solve: {
    title: "رابط الكلمات",
    description: "أول حل في لعبة الربط اللغوي.",
  },
  word_solves_10: {
    title: "خبير الربط",
    description: "حل 10 ألغاز في لعبة الربط اللغوي.",
  },
  word_flawless: {
    title: "ربط بلا أخطاء",
    description: "حل لغز في الربط اللغوي دون أي خطأ.",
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
  reverse_length_6: {
    title: "استدعاء 6 أرقام",
    description: "إكمال تسلسل من 6 أرقام في الاستدعاء العكسي.",
  },
  reverse_length_9: {
    title: "استدعاء 9 أرقام",
    description: "إكمال تسلسل من 9 أرقام في الاستدعاء العكسي.",
  },
  blitz_weekly_participant: {
    title: "حاضر الأسبوع",
    description: "إكمال جولة في التحدّي السريع الأسبوعي.",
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
  /** Current streak after the recompute (streak_3 / streak_7 / streak_14 / streak_30). */
  readonly streakDays?: number;
  /** Matrix best level after this run merged in (matrix_level_5 / matrix_level_10). */
  readonly matrixBestLevel?: number;
  /** Mistakes of a finished daily puzzle (legacy daily_perfect check). */
  readonly dailyMistakes?: number;
  /** True when all 6 daily puzzle stages passed with zero mistakes (daily_perfect). */
  readonly dailyPuzzlePerfect?: boolean;
  /** Total completed daily_puzzle runs in game_progress (daily_complete_5). */
  readonly dailyPlaysCount?: number;
  /** Total solved standalone word_connections puzzles (word_first_solve / word_solves_10). */
  readonly wordConnectionsSolves?: number;
  /** True when a standalone word_connections win completed with 0 mistakes (word_flawless). */
  readonly wordConnectionsFlawless?: boolean;
  /** Grid size of a solved sudoku puzzle (sudoku_6x6 / sudoku_9x9). */
  readonly sudokuSolvedSize?: number;
  /** Category count of a solved logic puzzle (logic_first_4cat). */
  readonly logicCategoryCount?: number;
  /** Best completed Reverse Sequence Recall length (reverse_length_6 / reverse_length_9). */
  readonly reverseBestLength?: number;
  /** True when a weekly Speed Blitz run is closed (blitz_weekly_participant). */
  readonly blitzWeeklyPlayed?: boolean;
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
  if (facts.dailyPlaysCount !== undefined) {
    assertNonNegativeInteger(facts.dailyPlaysCount, "Daily plays count");
  }
  if (facts.wordConnectionsSolves !== undefined) {
    assertNonNegativeInteger(facts.wordConnectionsSolves, "Word connections solves");
  }
  if (facts.sudokuSolvedSize !== undefined) {
    assertNonNegativeInteger(facts.sudokuSolvedSize, "Sudoku size");
  }
  if (facts.logicCategoryCount !== undefined) {
    assertNonNegativeInteger(facts.logicCategoryCount, "Logic category count");
  }
  if (facts.reverseBestLength !== undefined) {
    assertNonNegativeInteger(facts.reverseBestLength, "Reverse best length");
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
  consider("streak_14", streakDays >= 14);
  consider("streak_30", streakDays >= 30);
  consider("matrix_level_5", (facts.matrixBestLevel ?? 0) >= 5);
  consider("matrix_level_10", (facts.matrixBestLevel ?? 0) >= 10);
  consider(
    "daily_perfect",
    facts.dailyPuzzlePerfect === true || facts.dailyMistakes === 0,
  );
  consider("daily_complete_5", (facts.dailyPlaysCount ?? 0) >= 5);
  consider("word_first_solve", (facts.wordConnectionsSolves ?? 0) >= 1);
  consider("word_solves_10", (facts.wordConnectionsSolves ?? 0) >= 10);
  consider("word_flawless", facts.wordConnectionsFlawless === true);
  // A 9×9 solve presupposes the server-enforced 6×6 chain (§5.12), so it
  // satisfies both sudoku achievements.
  consider("sudoku_6x6", (facts.sudokuSolvedSize ?? 0) >= 6);
  consider("sudoku_9x9", facts.sudokuSolvedSize === 9);
  consider("logic_first_4cat", (facts.logicCategoryCount ?? 0) >= 4);
  consider("reverse_length_6", (facts.reverseBestLength ?? 0) >= 6);
  consider("reverse_length_9", (facts.reverseBestLength ?? 0) >= 9);
  consider("blitz_weekly_participant", facts.blitzWeeklyPlayed === true);
  consider("blitz_combo_10", (facts.blitzMaxCombo ?? 0) >= 10);
  consider(
    "nback_3back_80",
    facts.nBackSession !== undefined &&
      facts.nBackSession.level === 3 &&
      facts.nBackSession.accuracy >= 80,
  );

  return met.filter((key) => !unlocked.has(key));
}
