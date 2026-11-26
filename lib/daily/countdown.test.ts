import { describe, expect, it } from "vitest";

import { formatCountdown } from "./countdown";

describe("formatCountdown", () => {
  it("formats zero and one-second remainings", () => {
    expect(formatCountdown(0)).toBe("00:00:00");
    expect(formatCountdown(999)).toBe("00:00:00");
    expect(formatCountdown(1000)).toBe("00:00:01");
    expect(formatCountdown(59_000)).toBe("00:00:59");
    expect(formatCountdown(60_000)).toBe("00:01:00");
  });

  it("formats hour boundaries", () => {
    expect(formatCountdown(3_600_000)).toBe("01:00:00");
    expect(formatCountdown(3_600_000 + 60_000 + 1_000)).toBe("01:01:01");
    expect(formatCountdown(23 * 3_600_000 + 59 * 60_000 + 59_000)).toBe("23:59:59");
  });

  it("clamps a remaining time that already passed", () => {
    expect(formatCountdown(-1)).toBe("00:00:00");
    expect(formatCountdown(-3_600_000)).toBe("00:00:00");
  });

  it("rejects non-finite remaining times", () => {
    expect(() => formatCountdown(Number.NaN)).toThrow(RangeError);
    expect(() => formatCountdown(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});
