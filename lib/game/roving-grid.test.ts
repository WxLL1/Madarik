import { describe, expect, it } from "vitest";

import { resolveGridKeyCommand, stepRovingGridIndex } from "./roving-grid";

describe("resolveGridKeyCommand", () => {
  it("maps horizontal arrow keys logically in RTL and LTR", () => {
    expect(resolveGridKeyCommand("ArrowRight", true)).toBe("start");
    expect(resolveGridKeyCommand("ArrowLeft", true)).toBe("end");
    expect(resolveGridKeyCommand("ArrowRight", false)).toBe("end");
    expect(resolveGridKeyCommand("ArrowLeft", false)).toBe("start");
    expect(resolveGridKeyCommand("ArrowUp", true)).toBe("up");
    expect(resolveGridKeyCommand("ArrowDown", false)).toBe("down");
    expect(resolveGridKeyCommand("Home", true)).toBe("home");
    expect(resolveGridKeyCommand("End", true)).toBe("end-of-grid");
    expect(resolveGridKeyCommand("Enter", true)).toBeNull();
  });
});

describe("stepRovingGridIndex", () => {
  it("steps across rows and columns and clamps at grid borders", () => {
    expect(
      stepRovingGridIndex({
        currentIndex: 0,
        itemCount: 16,
        columns: 4,
        command: "up",
      }),
    ).toBe(0);
    expect(
      stepRovingGridIndex({
        currentIndex: 0,
        itemCount: 16,
        columns: 4,
        command: "start",
      }),
    ).toBe(0);
    expect(
      stepRovingGridIndex({
        currentIndex: 0,
        itemCount: 16,
        columns: 4,
        command: "end",
      }),
    ).toBe(1);
    expect(
      stepRovingGridIndex({
        currentIndex: 1,
        itemCount: 16,
        columns: 4,
        command: "down",
      }),
    ).toBe(5);
    expect(
      stepRovingGridIndex({
        currentIndex: 3,
        itemCount: 16,
        columns: 4,
        command: "end",
      }),
    ).toBe(3);
    expect(
      stepRovingGridIndex({
        currentIndex: 5,
        itemCount: 16,
        columns: 4,
        command: "home",
      }),
    ).toBe(0);
    expect(
      stepRovingGridIndex({
        currentIndex: 5,
        itemCount: 16,
        columns: 4,
        command: "end-of-grid",
      }),
    ).toBe(15);
  });

  it("handles partially filled final rows cleanly", () => {
    expect(
      stepRovingGridIndex({
        currentIndex: 6,
        itemCount: 10,
        columns: 4,
        command: "down",
      }),
    ).toBe(6);
    expect(
      stepRovingGridIndex({
        currentIndex: 9,
        itemCount: 10,
        columns: 4,
        command: "end",
      }),
    ).toBe(9);
  });
});
