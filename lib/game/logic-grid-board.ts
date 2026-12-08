import {
  allCluesHold,
  isPermutation,
  type LogicCategory,
  type LogicClue,
  type LogicGridSize,
  type LogicPayload,
  type LogicRelation,
} from "@/lib/game/logic-grid-core";

/** Tri-state association mark in a Logic Grid sub-table (PRD §5.13). */
export type LogicCellMark = "unknown" | "yes" | "no";

/** Canonical category pair (always catA < catB). */
export interface LogicPair {
  readonly catA: number;
  readonly catB: number;
}

/** Normalized cell coordinate across a category pair (always catA < catB). */
export interface LogicCellCoord {
  readonly catA: number;
  readonly itemA: number;
  readonly catB: number;
  readonly itemB: number;
}

/** One reversible cell edit for undo history. */
export interface LogicGridMove {
  readonly coord: LogicCellCoord;
  readonly previousMark: LogicCellMark;
}

export interface LogicGridBoardState {
  readonly puzzleId: number;
  readonly size: LogicGridSize;
  readonly categories: readonly LogicCategory[];
  readonly clues: readonly LogicClue[];
  readonly tables: Readonly<Record<string, readonly (readonly LogicCellMark[])[]>>;
  readonly history: readonly LogicGridMove[];
}

export interface LogicBoardHints {
  readonly violatedClueIndices: readonly number[];
  readonly clueConflictingCells: readonly string[];
  readonly structuralConflictingCells: readonly string[];
  readonly crossInconsistentCells: readonly string[];
  readonly allConflictingCells: readonly string[];
  readonly solvedPairKeys: readonly string[];
}

const NEXT_MARK: Readonly<Record<LogicCellMark, LogicCellMark>> = {
  unknown: "yes",
  yes: "no",
  no: "unknown",
};

/** Cycles a cell strictly along PRD §5.13: unknown → yes → no → unknown. */
export function cycleLogicCellMark(mark: LogicCellMark): LogicCellMark {
  return NEXT_MARK[mark];
}

/** Stable unordered key for any pair of distinct categories. */
export function logicPairKey(catA: number, catB: number): string {
  return catA < catB ? `${catA}:${catB}` : `${catB}:${catA}`;
}

/** Stable unordered key for a cell between two distinct categories. */
export function logicCellKey(
  catA: number,
  itemA: number,
  catB: number,
  itemB: number,
): string {
  return catA < catB
    ? `${catA}:${itemA}:${catB}:${itemB}`
    : `${catB}:${itemB}:${catA}:${itemA}`;
}

/** Enumerates every unordered category pair (catA < catB) in deterministic order. */
export function listLogicCategoryPairs(size: LogicGridSize): LogicPair[] {
  const pairs: LogicPair[] = [];
  for (let catA = 0; catA < size; catA += 1) {
    for (let catB = catA + 1; catB < size; catB += 1) {
      pairs.push({ catA, catB });
    }
  }
  return pairs;
}

function createEmptyGrid(size: number): LogicCellMark[][] {
  return Array.from({ length: size }, () =>
    Array.from({ length: size }, () => "unknown" as const),
  );
}

function createInitialTables(size: LogicGridSize): Record<string, LogicCellMark[][]> {
  const tables: Record<string, LogicCellMark[][]> = {};
  for (const { catA, catB } of listLogicCategoryPairs(size)) {
    tables[logicPairKey(catA, catB)] = createEmptyGrid(size);
  }
  return tables;
}

function normalizeCoord(
  size: number,
  catA: number,
  itemA: number,
  catB: number,
  itemB: number,
): LogicCellCoord | null {
  const validCat = (c: number) => Number.isInteger(c) && c >= 0 && c < size;
  const validItem = (i: number) => Number.isInteger(i) && i >= 0 && i < size;

  if (!validCat(catA) || !validCat(catB) || catA === catB) {
    return null;
  }
  if (!validItem(itemA) || !validItem(itemB)) {
    return null;
  }

  return catA < catB
    ? { catA, itemA, catB, itemB }
    : { catA: catB, itemA: itemB, catB: catA, itemB: itemA };
}

/**
 * Initializes pure interactive board state from a served Logic Grid payload.
 * Throws RangeError when structural bounds are invalid so callers fail loudly
 * on malformed payloads rather than rendering partial tables.
 */
export function createLogicBoardState(puzzle: {
  readonly id: number;
  readonly size: LogicGridSize;
  readonly payload: LogicPayload;
}): LogicGridBoardState {
  const { size, payload } = puzzle;
  if (payload.categories.length !== size) {
    throw new RangeError(
      `Logic puzzle categories must equal size ${size}; received ${payload.categories.length}.`,
    );
  }
  for (const category of payload.categories) {
    if (category.items.length !== size) {
      throw new RangeError(
        `Category "${category.label}" must hold ${size} items; received ${category.items.length}.`,
      );
    }
  }

  return {
    puzzleId: puzzle.id,
    size,
    categories: payload.categories.map((category) => ({
      label: category.label,
      items: [...category.items],
    })),
    clues: payload.clues.map((clue) => ({ ...clue })),
    tables: createInitialTables(size),
    history: [],
  };
}

/** Reads a cell's tri-state mark symmetrically across any two categories. */
export function getLogicCellMark(
  state: LogicGridBoardState,
  catA: number,
  itemA: number,
  catB: number,
  itemB: number,
): LogicCellMark {
  const coord = normalizeCoord(state.size, catA, itemA, catB, itemB);
  if (coord === null) {
    return "unknown";
  }
  const table = state.tables[logicPairKey(coord.catA, coord.catB)];
  return table?.[coord.itemA]?.[coord.itemB] ?? "unknown";
}

/** Cycles a cell (unknown → yes → no → unknown) and records an undo move. */
export function toggleLogicBoardCell(
  state: LogicGridBoardState,
  catA: number,
  itemA: number,
  catB: number,
  itemB: number,
): LogicGridBoardState {
  const coord = normalizeCoord(state.size, catA, itemA, catB, itemB);
  if (coord === null) {
    return state;
  }

  const key = logicPairKey(coord.catA, coord.catB);
  const currentTable = state.tables[key];
  if (!currentTable) {
    return state;
  }

  const previousMark = currentTable[coord.itemA]![coord.itemB]!;
  const nextMark = cycleLogicCellMark(previousMark);
  const nextTable = currentTable.map((row, rowIndex) =>
    rowIndex === coord.itemA
      ? row.map((cell, colIndex) => (colIndex === coord.itemB ? nextMark : cell))
      : row,
  );

  return {
    ...state,
    tables: { ...state.tables, [key]: nextTable },
    history: [...state.history, { coord, previousMark }],
  };
}

/** Reverts the most recent cell cycle. */
export function undoLogicBoardMove(state: LogicGridBoardState): LogicGridBoardState {
  if (state.history.length === 0) {
    return state;
  }

  const lastMove = state.history[state.history.length - 1]!;
  const { coord, previousMark } = lastMove;
  const key = logicPairKey(coord.catA, coord.catB);
  const currentTable = state.tables[key];
  if (!currentTable) {
    return state;
  }

  const nextTable = currentTable.map((row, rowIndex) =>
    rowIndex === coord.itemA
      ? row.map((cell, colIndex) => (colIndex === coord.itemB ? previousMark : cell))
      : row,
  );

  return {
    ...state,
    tables: { ...state.tables, [key]: nextTable },
    history: state.history.slice(0, -1),
  };
}

/** Returns true if any cell has been marked or any move history exists. */
export function hasLogicBoardEdits(state: LogicGridBoardState): boolean {
  if (state.history.length > 0) {
    return true;
  }
  return Object.values(state.tables).some((table) =>
    table.some((row) => row.some((mark) => mark !== "unknown")),
  );
}

/** Clears every cell across all pair tables back to "unknown". */
export function resetLogicBoard(state: LogicGridBoardState): LogicGridBoardState {
  if (!hasLogicBoardEdits(state)) {
    return state;
  }
  return {
    ...state,
    tables: createInitialTables(state.size),
    history: [],
  };
}

interface BinaryConstraint {
  readonly catA: number;
  readonly itemA: number;
  readonly catB: number;
  readonly itemB: number;
  readonly mustMatch: boolean;
}

function toBinaryConstraint(relation: LogicRelation): BinaryConstraint {
  switch (relation.kind) {
    case "is":
      return {
        catA: 0,
        itemA: relation.primary,
        catB: relation.category,
        itemB: relation.item,
        mustMatch: true,
      };
    case "isNot":
      return {
        catA: 0,
        itemA: relation.primary,
        catB: relation.category,
        itemB: relation.item,
        mustMatch: false,
      };
    case "together":
      return {
        catA: relation.categoryA,
        itemA: relation.itemA,
        catB: relation.categoryB,
        itemB: relation.itemB,
        mustMatch: true,
      };
    case "apart":
      return {
        catA: relation.categoryA,
        itemA: relation.itemA,
        catB: relation.categoryB,
        itemB: relation.itemB,
        mustMatch: false,
      };
  }
}

function collectClueViolationCells(
  state: LogicGridBoardState,
  relation: LogicRelation,
): string[] {
  const { catA, itemA, catB, itemB, mustMatch } = toBinaryConstraint(relation);
  const cells = new Set<string>();
  const directMark = getLogicCellMark(state, catA, itemA, catB, itemB);

  if (mustMatch) {
    if (directMark === "no") {
      cells.add(logicCellKey(catA, itemA, catB, itemB));
    }
    for (let other = 0; other < state.size; other += 1) {
      if (
        other !== itemB &&
        getLogicCellMark(state, catA, itemA, catB, other) === "yes"
      ) {
        cells.add(logicCellKey(catA, itemA, catB, other));
      }
      if (
        other !== itemA &&
        getLogicCellMark(state, catA, other, catB, itemB) === "yes"
      ) {
        cells.add(logicCellKey(catA, other, catB, itemB));
      }
    }
    for (let catD = 0; catD < state.size; catD += 1) {
      if (catD === catA || catD === catB) {
        continue;
      }
      const yesA: number[] = [];
      const yesB: number[] = [];
      for (let itemK = 0; itemK < state.size; itemK += 1) {
        const markA = getLogicCellMark(state, catA, itemA, catD, itemK);
        const markB = getLogicCellMark(state, catB, itemB, catD, itemK);
        if (markA === "yes") yesA.push(itemK);
        if (markB === "yes") yesB.push(itemK);
        if (
          (markA === "yes" && markB === "no") ||
          (markA === "no" && markB === "yes")
        ) {
          cells.add(logicCellKey(catA, itemA, catD, itemK));
          cells.add(logicCellKey(catB, itemB, catD, itemK));
        }
      }
      for (const kA of yesA) {
        for (const kB of yesB) {
          if (kA !== kB) {
            cells.add(logicCellKey(catA, itemA, catD, kA));
            cells.add(logicCellKey(catB, itemB, catD, kB));
          }
        }
      }
    }
  } else {
    if (directMark === "yes") {
      cells.add(logicCellKey(catA, itemA, catB, itemB));
    }
    for (let catD = 0; catD < state.size; catD += 1) {
      if (catD === catA || catD === catB) {
        continue;
      }
      for (let itemK = 0; itemK < state.size; itemK += 1) {
        if (
          getLogicCellMark(state, catA, itemA, catD, itemK) === "yes" &&
          getLogicCellMark(state, catB, itemB, catD, itemK) === "yes"
        ) {
          cells.add(logicCellKey(catA, itemA, catD, itemK));
          cells.add(logicCellKey(catB, itemB, catD, itemK));
        }
      }
    }
  }

  return [...cells];
}

function collectStructuralTableConflicts(
  state: LogicGridBoardState,
  catA: number,
  catB: number,
  cells: Set<string>,
): boolean {
  const table = state.tables[logicPairKey(catA, catB)];
  if (!table) {
    return false;
  }

  let hasConflict = false;
  const colYes: number[][] = Array.from({ length: state.size }, () => []);
  const colNo: number[][] = Array.from({ length: state.size }, () => []);
  let rowYesCount = 0;

  for (let row = 0; row < state.size; row += 1) {
    const yesCols: number[] = [];
    const noCols: number[] = [];
    for (let col = 0; col < state.size; col += 1) {
      const mark = table[row]![col]!;
      if (mark === "yes") {
        yesCols.push(col);
        colYes[col]!.push(row);
      } else if (mark === "no") {
        noCols.push(col);
        colNo[col]!.push(row);
      }
    }
    if (yesCols.length === 1) {
      rowYesCount += 1;
    } else if (yesCols.length >= 2) {
      hasConflict = true;
      for (const col of yesCols) {
        cells.add(logicCellKey(catA, row, catB, col));
      }
    }
    if (noCols.length === state.size) {
      hasConflict = true;
      for (const col of noCols) {
        cells.add(logicCellKey(catA, row, catB, col));
      }
    }
  }

  let colYesCount = 0;
  for (let col = 0; col < state.size; col += 1) {
    if (colYes[col]!.length === 1) {
      colYesCount += 1;
    } else if (colYes[col]!.length >= 2) {
      hasConflict = true;
      for (const row of colYes[col]!) {
        cells.add(logicCellKey(catA, row, catB, col));
      }
    }
    if (colNo[col]!.length === state.size) {
      hasConflict = true;
      for (const row of colNo[col]!) {
        cells.add(logicCellKey(catA, row, catB, col));
      }
    }
  }

  return !hasConflict && rowYesCount === state.size && colYesCount === state.size;
}

function collectCrossInconsistencies(state: LogicGridBoardState): string[] {
  const cells = new Set<string>();
  const { size } = state;

  for (let mid = 0; mid < size; mid += 1) {
    for (let left = 0; left < size; left += 1) {
      if (left === mid) continue;
      for (let right = left + 1; right < size; right += 1) {
        if (right === mid) continue;
        for (let m = 0; m < size; m += 1) {
          for (let l = 0; l < size; l += 1) {
            if (getLogicCellMark(state, left, l, mid, m) !== "yes") {
              continue;
            }
            for (let r = 0; r < size; r += 1) {
              if (getLogicCellMark(state, mid, m, right, r) !== "yes") {
                continue;
              }
              const edge = getLogicCellMark(state, left, l, right, r);
              if (edge === "no") {
                cells.add(logicCellKey(left, l, mid, m));
                cells.add(logicCellKey(mid, m, right, r));
                cells.add(logicCellKey(left, l, right, r));
              }
              for (let r2 = 0; r2 < size; r2 += 1) {
                if (r2 !== r && getLogicCellMark(state, left, l, right, r2) === "yes") {
                  cells.add(logicCellKey(left, l, mid, m));
                  cells.add(logicCellKey(mid, m, right, r));
                  cells.add(logicCellKey(left, l, right, r2));
                }
              }
              for (let l2 = 0; l2 < size; l2 += 1) {
                if (l2 !== l && getLogicCellMark(state, left, l2, right, r) === "yes") {
                  cells.add(logicCellKey(left, l, mid, m));
                  cells.add(logicCellKey(mid, m, right, r));
                  cells.add(logicCellKey(left, l2, right, r));
                }
              }
            }
          }
        }
      }
    }
  }

  return [...cells];
}

/**
 * Evaluates live clue violations, structural row/column conflicts, cross-table
 * inconsistencies, and solved pair tables from current selections.
 */
export function evaluateLogicBoardHints(state: LogicGridBoardState): LogicBoardHints {
  const violatedClueIndices: number[] = [];
  const clueCells = new Set<string>();

  state.clues.forEach((clue, index) => {
    const cells = collectClueViolationCells(state, clue.relation);
    if (cells.length > 0) {
      violatedClueIndices.push(index);
      for (const cell of cells) {
        clueCells.add(cell);
      }
    }
  });

  const structuralCells = new Set<string>();
  const solvedPairKeys: string[] = [];
  for (const { catA, catB } of listLogicCategoryPairs(state.size)) {
    const isSolved = collectStructuralTableConflicts(
      state,
      catA,
      catB,
      structuralCells,
    );
    if (isSolved) {
      solvedPairKeys.push(logicPairKey(catA, catB));
    }
  }

  const crossInconsistentCells = collectCrossInconsistencies(state);
  const allCells = new Set<string>([
    ...clueCells,
    ...structuralCells,
    ...crossInconsistentCells,
  ]);

  return {
    violatedClueIndices,
    clueConflictingCells: [...clueCells],
    structuralConflictingCells: [...structuralCells],
    crossInconsistentCells,
    allConflictingCells: [...allCells],
    solvedPairKeys,
  };
}

/**
 * Extracts the server-compatible mapping (`mapping[category - 1][item] = primary`)
 * when every primary table `(0, c)` has a valid 1-to-1 `"yes"` permutation;
 * otherwise returns null.
 */
export function extractLogicPrimaryMapping(
  state: LogicGridBoardState,
): number[][] | null {
  const mapping: number[][] = [];

  for (let category = 1; category < state.size; category += 1) {
    const table = state.tables[logicPairKey(0, category)];
    if (!table) {
      return null;
    }

    const rowAssignments = Array.from({ length: state.size }, () => -1);
    for (let primary = 0; primary < state.size; primary += 1) {
      const yesCols: number[] = [];
      for (let item = 0; item < state.size; item += 1) {
        if (table[primary]![item] === "yes") {
          yesCols.push(item);
        }
      }
      if (yesCols.length !== 1) {
        return null;
      }
      const item = yesCols[0]!;
      if (rowAssignments[item] !== -1) {
        return null;
      }
      rowAssignments[item] = primary;
    }

    if (!isPermutation(rowAssignments, state.size)) {
      return null;
    }
    mapping.push(rowAssignments);
  }

  return mapping;
}

/** Counts uniquely matched primary items across categories 1..size-1. */
export function countLogicPrimaryProgress(state: LogicGridBoardState): {
  readonly completed: number;
  readonly total: number;
} {
  const total = state.size * (state.size - 1);
  let completed = 0;

  for (let category = 1; category < state.size; category += 1) {
    const table = state.tables[logicPairKey(0, category)];
    if (!table) continue;

    for (let item = 0; item < state.size; item += 1) {
      let yesCount = 0;
      let yesPrimary = -1;
      for (let primary = 0; primary < state.size; primary += 1) {
        if (table[primary]![item] === "yes") {
          yesCount += 1;
          yesPrimary = primary;
        }
      }
      if (yesCount === 1 && yesPrimary !== -1) {
        let primaryRowYes = 0;
        for (let col = 0; col < state.size; col += 1) {
          if (table[yesPrimary]![col] === "yes") {
            primaryRowYes += 1;
          }
        }
        if (primaryRowYes === 1) {
          completed += 1;
        }
      }
    }
  }

  return { completed, total };
}

/**
 * Full completion check: primary mapping forms valid permutations, zero
 * table/cross conflicts exist, and every clue holds on the extracted mapping.
 * Because approved bank puzzles are proven unique (countSolutions = 1),
 * passing this check guarantees guest solves without shipping `solution`.
 */
export function isLogicBoardValidComplete(state: LogicGridBoardState): boolean {
  const mapping = extractLogicPrimaryMapping(state);
  if (mapping === null) {
    return false;
  }
  const hints = evaluateLogicBoardHints(state);
  if (
    hints.structuralConflictingCells.length > 0 ||
    hints.crossInconsistentCells.length > 0 ||
    hints.violatedClueIndices.length > 0
  ) {
    return false;
  }
  return allCluesHold(state.clues, mapping);
}
