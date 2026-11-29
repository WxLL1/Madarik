// Rank ladder (PRD §5.8): a pure function of total XP — no multipliers, no
// seasonality. Thresholds live in this one tested module; the profile and
// header render the current rank and progress to the next from it.

export interface RankDefinition {
  readonly level: number;
  /** Pinned Arabic rank name (PRD §5.8) — MSA, byte-exact. */
  readonly name: string;
  /** Total XP at which the rank is reached. */
  readonly threshold: number;
}

export const RANKS: readonly RankDefinition[] = [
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
];

export interface RankProgress {
  readonly level: number;
  readonly name: string;
  /** Total XP this rank starts at. */
  readonly threshold: number;
  /** The rank reached next, or null at أسطورة (the ladder's top). */
  readonly next: RankDefinition | null;
  /** XP still missing for the next rank, or null at the top. */
  readonly xpToNext: number | null;
}

function assertTotalXp(totalXp: number): number {
  if (!Number.isSafeInteger(totalXp) || totalXp < 0) {
    throw new RangeError("Total XP must be a non-negative safe integer.");
  }
  return totalXp;
}

/** Resolves the rank for a total-XP value, with the progress to the next. */
export function getRankProgress(totalXp: number): RankProgress {
  assertTotalXp(totalXp);

  let current = RANKS[0];
  for (const rank of RANKS) {
    if (totalXp >= rank.threshold) {
      current = rank;
    } else {
      break;
    }
  }

  const next = RANKS.find((rank) => rank.level === current.level + 1) ?? null;

  return {
    level: current.level,
    name: current.name,
    threshold: current.threshold,
    next,
    xpToNext: next === null ? null : next.threshold - totalXp,
  };
}
