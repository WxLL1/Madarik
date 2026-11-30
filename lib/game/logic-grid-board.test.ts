import { describe, expect, it } from "vitest";

import { checkSolution, hasUniqueSolution, type LogicContent } from "./logic-grid";
import {
  countLogicPrimaryProgress,
  createLogicBoardState,
  cycleLogicCellMark,
  evaluateLogicBoardHints,
  extractLogicPrimaryMapping,
  getLogicCellMark,
  hasLogicBoardEdits,
  isLogicBoardValidComplete,
  listLogicCategoryPairs,
  logicCellKey,
  logicPairKey,
  resetLogicBoard,
  toggleLogicBoardCell,
  undoLogicBoardMove,
  type LogicGridBoardState,
} from "./logic-grid-board";

const SAMPLE_3X3: LogicContent = {
  size: 3,
  payload: {
    title: "رحلات العطلة",
    categories: [
      { label: "المسافرون", items: ["خالد", "طارق", "ماجد"] },
      { label: "المدينة", items: ["أبها", "العُلا", "جدة"] },
      { label: "الوسيلة", items: ["القطار", "السيارة", "الطائرة"] },
    ],
    clues: [
      {
        text: "سافر ماجد بالسيارة.",
        relation: { kind: "is", category: 2, item: 1, primary: 2 },
      },
      {
        text: "استقلّ المسافر إلى جدة القطار.",
        relation: {
          kind: "together",
          categoryA: 1,
          itemA: 2,
          categoryB: 2,
          itemB: 0,
        },
      },
      {
        text: "لم يسافر طارق إلى العُلا.",
        relation: { kind: "isNot", category: 1, item: 1, primary: 1 },
      },
      {
        text: "لم يذهب المتّجه إلى أبها بالطائرة.",
        relation: {
          kind: "apart",
          categoryA: 1,
          itemA: 0,
          categoryB: 2,
          itemB: 2,
        },
      },
      {
        text: "ذهب المتّجه إلى أبها بالسيارة.",
        relation: {
          kind: "together",
          categoryA: 1,
          itemA: 0,
          categoryB: 2,
          itemB: 1,
        },
      },
    ],
  },
  solution: [
    [2, 0, 1],
    [1, 2, 0],
  ],
};

const SAMPLE_4X4: LogicContent = {
  size: 4,
  payload: {
    title: "عشاء المأكولات",
    categories: [
      { label: "الضيوف", items: ["ياسر", "عادل", "سامي", "مازن"] },
      { label: "الطبق", items: ["الكبسة", "المندي", "المسقعة", "المقلوبة"] },
      { label: "الحلوى", items: ["الكنافة", "البقلاوة", "القطايف", "المعمول"] },
      { label: "المقعد", items: ["الأول", "الثاني", "الثالث", "الرابع"] },
    ],
    clues: [
      {
        text: "طلب ياسر طبق المسقعة.",
        relation: { kind: "is", category: 1, item: 2, primary: 0 },
      },
      {
        text: "جلس عادل في المقعد الأول.",
        relation: { kind: "is", category: 3, item: 0, primary: 1 },
      },
      {
        text: "اختار آكل الكبسة حلوى القطايف.",
        relation: { kind: "together", categoryA: 1, itemA: 0, categoryB: 2, itemB: 2 },
      },
      {
        text: "اختار الجالس في المقعد الثالث حلوى الكنافة.",
        relation: { kind: "together", categoryA: 3, itemA: 2, categoryB: 2, itemB: 0 },
      },
      {
        text: "تناول مازن حلوى البقلاوة.",
        relation: { kind: "is", category: 2, item: 1, primary: 3 },
      },
      {
        text: "لم يجلس سامي في المقعد الثاني.",
        relation: { kind: "isNot", category: 3, item: 1, primary: 2 },
      },
      {
        text: "طلب الجالس في المقعد الرابع المعمول.",
        relation: { kind: "together", categoryA: 3, itemA: 3, categoryB: 2, itemB: 3 },
      },
      {
        text: "لم يأكل عادل المقلوبة.",
        relation: { kind: "isNot", category: 1, item: 3, primary: 1 },
      },
      {
        text: "طلب الجالس في المقعد الثاني طبق المندي.",
        relation: { kind: "together", categoryA: 3, itemA: 1, categoryB: 1, itemB: 1 },
      },
      {
        text: "لم يجلس ياسر في المقعد الرابع.",
        relation: { kind: "isNot", category: 3, item: 3, primary: 0 },
      },
    ],
  },
  solution: [
    [1, 3, 0, 2],
    [0, 3, 1, 2],
    [1, 3, 0, 2],
  ],
};

function markYes(
  state: LogicGridBoardState,
  catA: number,
  itemA: number,
  catB: number,
  itemB: number,
): LogicGridBoardState {
  // Single toggle transitions unknown -> yes.
  return toggleLogicBoardCell(state, catA, itemA, catB, itemB);
}

function markNo(
  state: LogicGridBoardState,
  catA: number,
  itemA: number,
  catB: number,
  itemB: number,
): LogicGridBoardState {
  // Two toggles transition unknown -> yes -> no.
  return toggleLogicBoardCell(
    toggleLogicBoardCell(state, catA, itemA, catB, itemB),
    catA,
    itemA,
    catB,
    itemB,
  );
}

function applySolutionToPrimaryTables(
  initial: LogicGridBoardState,
  solution: readonly (readonly number[])[],
): LogicGridBoardState {
  let state = initial;
  for (let categoryOffset = 0; categoryOffset < solution.length; categoryOffset += 1) {
    const category = categoryOffset + 1;
    const row = solution[categoryOffset]!;
    for (let item = 0; item < row.length; item += 1) {
      const primary = row[item]!;
      state = markYes(state, 0, primary, category, item);
    }
  }
  return state;
}

describe("pair geometry and tri-state cycling", () => {
  it("enumerates 3 pairs for 3×3 and 6 pairs for 4×4", () => {
    expect(listLogicCategoryPairs(3)).toEqual([
      { catA: 0, catB: 1 },
      { catA: 0, catB: 2 },
      { catA: 1, catB: 2 },
    ]);
    expect(listLogicCategoryPairs(4)).toEqual([
      { catA: 0, catB: 1 },
      { catA: 0, catB: 2 },
      { catA: 0, catB: 3 },
      { catA: 1, catB: 2 },
      { catA: 1, catB: 3 },
      { catA: 2, catB: 3 },
    ]);
    expect(logicPairKey(2, 0)).toBe("0:2");
    expect(logicCellKey(2, 1, 0, 2)).toBe("0:2:2:1");
  });

  it("cycles unknown → yes → no → unknown and supports symmetric access", () => {
    expect(cycleLogicCellMark("unknown")).toBe("yes");
    expect(cycleLogicCellMark("yes")).toBe("no");
    expect(cycleLogicCellMark("no")).toBe("unknown");

    let state = createLogicBoardState({ id: 3, size: 3, payload: SAMPLE_3X3.payload });
    expect(hasLogicBoardEdits(state)).toBe(false);

    state = toggleLogicBoardCell(state, 2, 1, 0, 2);
    expect(getLogicCellMark(state, 0, 2, 2, 1)).toBe("yes");
    expect(getLogicCellMark(state, 2, 1, 0, 2)).toBe("yes");
    expect(hasLogicBoardEdits(state)).toBe(true);

    state = toggleLogicBoardCell(state, 0, 2, 2, 1);
    expect(getLogicCellMark(state, 0, 2, 2, 1)).toBe("no");

    state = toggleLogicBoardCell(state, 0, 2, 2, 1);
    expect(getLogicCellMark(state, 0, 2, 2, 1)).toBe("unknown");
  });

  it("undoes moves in reverse order and resets cleanly", () => {
    let state = createLogicBoardState({ id: 3, size: 3, payload: SAMPLE_3X3.payload });
    state = toggleLogicBoardCell(state, 0, 0, 1, 1); // unknown -> yes
    state = toggleLogicBoardCell(state, 0, 0, 1, 1); // yes -> no
    expect(getLogicCellMark(state, 0, 0, 1, 1)).toBe("no");

    state = undoLogicBoardMove(state);
    expect(getLogicCellMark(state, 0, 0, 1, 1)).toBe("yes");

    const reset = resetLogicBoard(state);
    expect(getLogicCellMark(reset, 0, 0, 1, 1)).toBe("unknown");
    expect(hasLogicBoardEdits(reset)).toBe(false);
    expect(resetLogicBoard(reset)).toBe(reset);
    expect(undoLogicBoardMove(reset)).toBe(reset);
  });
});

describe("live clue-violation hints and structural conflicts", () => {
  it("reports zero violations on pristine and partial valid boards", () => {
    let state = createLogicBoardState({ id: 3, size: 3, payload: SAMPLE_3X3.payload });
    expect(evaluateLogicBoardHints(state).violatedClueIndices).toEqual([]);

    // Valid partial marks matching the true solution.
    state = markYes(state, 0, 2, 2, 1); // ماجد -> السيارة
    state = markNo(state, 0, 1, 1, 1); // طارق != العلا
    state = markYes(state, 1, 2, 2, 0); // جدة -> القطار
    const hints = evaluateLogicBoardHints(state);
    expect(hints.violatedClueIndices).toEqual([]);
    expect(hints.allConflictingCells).toEqual([]);
  });

  it("detects direct contradictions across all four relation kinds", () => {
    const base = createLogicBoardState({ id: 3, size: 3, payload: SAMPLE_3X3.payload });

    // Clue 0: is(cat 2, item 1, primary 2) -> marking "no" violates clue 0.
    const vIs = evaluateLogicBoardHints(markNo(base, 0, 2, 2, 1));
    expect(vIs.violatedClueIndices).toContain(0);
    expect(vIs.clueConflictingCells).toContain("0:2:2:1");

    // Clue 1: together(cat 1 item 2, cat 2 item 0) -> marking "no" violates clue 1.
    const vTogether = evaluateLogicBoardHints(markNo(base, 1, 2, 2, 0));
    expect(vTogether.violatedClueIndices).toContain(1);
    expect(vTogether.clueConflictingCells).toContain("1:2:2:0");

    // Clue 2: isNot(cat 1, item 1, primary 1) -> marking "yes" violates clue 2.
    const vIsNot = evaluateLogicBoardHints(markYes(base, 0, 1, 1, 1));
    expect(vIsNot.violatedClueIndices).toContain(2);
    expect(vIsNot.clueConflictingCells).toContain("0:1:1:1");

    // Clue 3: apart(cat 1 item 0, cat 2 item 2) -> marking "yes" violates clue 3.
    const vApart = evaluateLogicBoardHints(markYes(base, 1, 0, 2, 2));
    expect(vApart.violatedClueIndices).toContain(3);
    expect(vApart.clueConflictingCells).toContain("1:0:2:2");
  });

  it("detects cross-category transitive clue violations", () => {
    let state = createLogicBoardState({ id: 3, size: 3, payload: SAMPLE_3X3.payload });
    // Clue 1 says جدة (1:2) == القطار (2:0).
    // Assign طارق (0:1) to جدة (1:2) AND خالد (0:0) to القطار (2:0).
    state = markYes(state, 0, 1, 1, 2);
    state = markYes(state, 0, 0, 2, 0);

    const hints = evaluateLogicBoardHints(state);
    expect(hints.violatedClueIndices).toContain(1);
    expect(hints.clueConflictingCells).toContain("0:1:1:2");
    expect(hints.clueConflictingCells).toContain("0:0:2:0");
  });

  it("flags structural row/col duplicates, all-no rows, and cross-table inconsistencies", () => {
    let dup = createLogicBoardState({ id: 3, size: 3, payload: SAMPLE_3X3.payload });
    dup = markYes(dup, 0, 0, 1, 0);
    dup = markYes(dup, 0, 0, 1, 1);
    expect(evaluateLogicBoardHints(dup).structuralConflictingCells).toEqual(
      expect.arrayContaining(["0:0:1:0", "0:0:1:1"]),
    );

    let allNo = createLogicBoardState({ id: 3, size: 3, payload: SAMPLE_3X3.payload });
    allNo = markNo(allNo, 0, 0, 1, 0);
    allNo = markNo(allNo, 0, 0, 1, 1);
    allNo = markNo(allNo, 0, 0, 1, 2);
    expect(evaluateLogicBoardHints(allNo).structuralConflictingCells).toEqual(
      expect.arrayContaining(["0:0:1:0", "0:0:1:1", "0:0:1:2"]),
    );

    // Cross inconsistency: 0:0 ~ 1:1 (yes) and 0:0 ~ 2:2 (yes), but 1:1 != 2:2 (no).
    let cross = createLogicBoardState({ id: 3, size: 3, payload: SAMPLE_3X3.payload });
    cross = markYes(cross, 0, 0, 1, 1);
    cross = markYes(cross, 0, 0, 2, 2);
    cross = markNo(cross, 1, 1, 2, 2);
    expect(evaluateLogicBoardHints(cross).crossInconsistentCells).toEqual(
      expect.arrayContaining(["0:0:1:1", "0:0:2:2", "1:1:2:2"]),
    );
  });
});

describe("mapping extraction and completion verification", () => {
  it("extracts exact solution mapping and validates 3×3 and 4×4 solves", () => {
    expect(checkSolution(SAMPLE_3X3)).toBe(true);
    expect(hasUniqueSolution({ size: 3, clues: SAMPLE_3X3.payload.clues })).toBe(true);
    expect(checkSolution(SAMPLE_4X4)).toBe(true);
    expect(hasUniqueSolution({ size: 4, clues: SAMPLE_4X4.payload.clues })).toBe(true);

    const base3 = createLogicBoardState({
      id: 3,
      size: 3,
      payload: SAMPLE_3X3.payload,
    });
    expect(extractLogicPrimaryMapping(base3)).toBeNull();
    expect(countLogicPrimaryProgress(base3)).toEqual({ completed: 0, total: 6 });

    const solved3 = applySolutionToPrimaryTables(base3, SAMPLE_3X3.solution);
    expect(countLogicPrimaryProgress(solved3)).toEqual({ completed: 6, total: 6 });
    expect(extractLogicPrimaryMapping(solved3)).toEqual(SAMPLE_3X3.solution);
    expect(isLogicBoardValidComplete(solved3)).toBe(true);

    // Adding a contradictory cross-table mark invalidates completion even when primary tables are filled.
    const crossBad3 = markNo(solved3, 1, 2, 2, 0);
    expect(isLogicBoardValidComplete(crossBad3)).toBe(false);

    const base4 = createLogicBoardState({
      id: 9,
      size: 4,
      payload: SAMPLE_4X4.payload,
    });
    const solved4 = applySolutionToPrimaryTables(base4, SAMPLE_4X4.solution);
    expect(countLogicPrimaryProgress(solved4)).toEqual({ completed: 12, total: 12 });
    expect(extractLogicPrimaryMapping(solved4)).toEqual(SAMPLE_4X4.solution);
    expect(isLogicBoardValidComplete(solved4)).toBe(true);
  });

  it("rejects wrong complete permutations in isLogicBoardValidComplete", () => {
    const base3 = createLogicBoardState({
      id: 3,
      size: 3,
      payload: SAMPLE_3X3.payload,
    });
    const wrongSolution = [
      [0, 1, 2],
      [0, 1, 2],
    ];
    const wrongBoard = applySolutionToPrimaryTables(base3, wrongSolution);
    expect(extractLogicPrimaryMapping(wrongBoard)).toEqual(wrongSolution);
    expect(isLogicBoardValidComplete(wrongBoard)).toBe(false);
  });
});
