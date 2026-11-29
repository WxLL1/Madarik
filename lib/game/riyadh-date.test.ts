import { afterEach, describe, expect, it, vi } from "vitest";

import {
  addCivilDays,
  getNextRiyadhMidnight,
  getPuzzleNumber,
  getRiyadhMidnight,
  getRiyadhToday,
  getWeekday,
} from "./riyadh-date";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("getRiyadhToday", () => {
  it.each([
    ["2026-01-01T20:59:59.999Z", "2026-01-01"],
    ["2026-01-01T21:00:00.000Z", "2026-01-02"],
    ["2026-01-01T21:00:00.001Z", "2026-01-02"],
    ["2026-12-31T21:00:00.000Z", "2027-01-01"],
    ["2024-02-28T21:00:00.000Z", "2024-02-29"],
  ])("maps %s to Riyadh date %s", (instant, expected) => {
    expect(getRiyadhToday(new Date(instant))).toBe(expected);
  });

  it("treats offset-bearing strings as instants, not visitor calendar dates", () => {
    const utc = new Date("2026-06-01T19:30:00.000Z");
    const sameInstantWithOffset = new Date("2026-06-01T23:30:00+04:00");

    expect(sameInstantWithOffset.getTime()).toBe(utc.getTime());
    expect(getRiyadhToday(sameInstantWithOffset)).toBe("2026-06-01");
  });

  it("returns the same Riyadh date under different visitor timezones", () => {
    const beforeRiyadhMidnight = new Date("2026-03-01T20:30:00.000Z");
    const afterRiyadhMidnight = new Date("2026-03-01T21:30:00.000Z");

    for (const timezone of ["Pacific/Kiritimati", "America/Adak"]) {
      vi.stubEnv("TZ", timezone);
      expect(getRiyadhToday(beforeRiyadhMidnight)).toBe("2026-03-01");
      expect(getRiyadhToday(afterRiyadhMidnight)).toBe("2026-03-02");
    }
  });

  it("does not mutate the supplied instant", () => {
    const now = new Date("2026-01-01T20:59:59.999Z");
    const originalTime = now.getTime();

    getRiyadhToday(now);

    expect(now.getTime()).toBe(originalTime);
  });

  it("rejects an invalid instant", () => {
    expect(() => getRiyadhToday(new Date(Number.NaN))).toThrow(RangeError);
  });
});

describe("addCivilDays", () => {
  it.each([
    ["2024-02-28", 1, "2024-02-29"],
    ["2024-02-29", 1, "2024-03-01"],
    ["2025-02-28", 1, "2025-03-01"],
    ["2026-03-01", -1, "2026-02-28"],
    ["2026-12-31", 1, "2027-01-01"],
    ["2027-01-01", -1, "2026-12-31"],
    ["2026-01-15", 0, "2026-01-15"],
  ])("converts %s with day offset %i to %s", (date, days, expected) => {
    expect(addCivilDays(date, days)).toBe(expected);
  });

  it.each([
    "",
    "2026-1-01",
    "2026-01-1",
    "2026-02-29",
    "2026-04-31",
    "2026-00-01",
    "2026-13-01",
    "2026-01-00",
    "2026-01-32",
    " 2026-01-01",
    "2026-01-01T00:00:00Z",
  ])("rejects malformed or nonexistent civil date %s", (date) => {
    expect(() => addCivilDays(date, 0)).toThrow(RangeError);
  });

  it.each([1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects non-whole day offset %s",
    (days) => {
      expect(() => addCivilDays("2026-01-01", days)).toThrow(RangeError);
    },
  );
});

describe("getWeekday", () => {
  it.each([
    ["2026-11-29", 0, "Sunday"],
    ["2026-11-30", 1, "Monday"],
    ["2026-12-01", 2, "Tuesday"],
    ["2026-12-02", 3, "Wednesday"],
    ["2026-12-03", 4, "Thursday"],
    ["2026-11-27", 5, "Friday"],
    ["2026-11-28", 6, "Saturday"],
  ])("maps %s to weekday %i (%s)", (date, expected) => {
    expect(getWeekday(date)).toBe(expected);
  });

  it.each([
    ["2026-12-31", 4, "Thursday"],
    ["2027-01-01", 5, "Friday"],
    ["2024-02-28", 3, "Wednesday"],
    ["2024-02-29", 4, "Thursday"],
    ["2028-02-29", 2, "Tuesday"],
    ["2025-02-28", 5, "Friday"],
  ])(
    "resolves %s to weekday %i across month/leap/year boundaries",
    (date, expected) => {
      expect(getWeekday(date)).toBe(expected);
    },
  );

  it("is a property of the civil date, independent of the host timezone", () => {
    const date = "2026-11-27";

    for (const timezone of ["Pacific/Kiritimati", "America/Adak"]) {
      vi.stubEnv("TZ", timezone);
      expect(getWeekday(date)).toBe(5);
    }
  });

  it.each(["", "2026-1-01", "2026-02-29", "2026-01-01T00:00:00Z"])(
    "rejects malformed civil date %s",
    (date) => {
      expect(() => getWeekday(date)).toThrow(RangeError);
    },
  );
});

describe("getPuzzleNumber", () => {
  it("numbers the launch date as puzzle #1", () => {
    expect(getPuzzleNumber("2026-01-01", "2026-01-01")).toBe(1);
  });

  it("increments by one per Riyadh civil day", () => {
    expect(getPuzzleNumber("2026-01-01", "2026-01-02")).toBe(2);
    expect(getPuzzleNumber("2026-01-01", "2026-12-31")).toBe(365);
    expect(getPuzzleNumber("2026-01-01", "2027-01-01")).toBe(366);
  });

  it("counts real calendar days across leap day", () => {
    expect(getPuzzleNumber("2024-02-28", "2024-02-29")).toBe(2);
    expect(getPuzzleNumber("2024-02-28", "2024-03-01")).toBe(3);
    expect(getPuzzleNumber("2025-02-28", "2025-03-01")).toBe(2);
  });

  it("rejects dates before launch instead of returning #0 or a negative number", () => {
    expect(() => getPuzzleNumber("2026-01-02", "2026-01-01")).toThrow(RangeError);
  });

  it("validates both launch and puzzle dates", () => {
    expect(() => getPuzzleNumber("2026-02-29", "2026-03-01")).toThrow(RangeError);
    expect(() => getPuzzleNumber("2026-01-01", "not-a-date")).toThrow(RangeError);
  });
});

describe("getNextRiyadhMidnight", () => {
  it.each([
    ["2026-01-01T12:00:00.000Z", "2026-01-01T21:00:00.000Z"],
    ["2026-01-01T20:59:59.999Z", "2026-01-01T21:00:00.000Z"],
    ["2026-01-01T21:00:00.000Z", "2026-01-02T21:00:00.000Z"],
    ["2026-01-01T21:00:00.001Z", "2026-01-02T21:00:00.000Z"],
    ["2026-12-31T12:00:00.000Z", "2026-12-31T21:00:00.000Z"],
    ["2024-02-28T21:00:00.000Z", "2024-02-29T21:00:00.000Z"],
  ])("finds the midnight strictly after %s", (instant, expected) => {
    expect(getNextRiyadhMidnight(new Date(instant)).toISOString()).toBe(expected);
  });

  it("is independent of the visitor timezone", () => {
    const now = new Date("2026-06-01T20:59:59.999Z");

    for (const timezone of ["Pacific/Kiritimati", "America/Adak"]) {
      vi.stubEnv("TZ", timezone);
      expect(getNextRiyadhMidnight(now).toISOString()).toBe("2026-06-01T21:00:00.000Z");
    }
  });

  it("rejects an invalid instant", () => {
    expect(() => getNextRiyadhMidnight(new Date(Number.NaN))).toThrow(RangeError);
  });
});

describe("getRiyadhMidnight", () => {
  it.each([
    ["2026-01-01", "2025-12-31T21:00:00.000Z"],
    ["2026-11-27", "2026-11-26T21:00:00.000Z"],
    ["2024-02-29", "2024-02-28T21:00:00.000Z"],
    ["2026-12-31", "2026-12-30T21:00:00.000Z"],
  ])("returns the UTC instant of %s Riyadh midnight", (date, expected) => {
    expect(getRiyadhMidnight(date).toISOString()).toBe(expected);
  });

  it("is the inverse boundary of getRiyadhToday", () => {
    const start = getRiyadhMidnight("2026-06-01");

    expect(getRiyadhToday(start)).toBe("2026-06-01");
    expect(getRiyadhToday(new Date(start.getTime() - 1))).toBe("2026-05-31");
  });

  it("rejects invalid civil dates", () => {
    expect(() => getRiyadhMidnight("2026-02-30")).toThrow(RangeError);
    expect(() => getRiyadhMidnight("")).toThrow(RangeError);
  });
});
