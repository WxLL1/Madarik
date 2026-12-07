import { describe, expect, it } from "vitest";

import { addCivilDays } from "../../lib/game/riyadh-date";
import {
  DEFAULT_MIN_BUFFER_DAYS,
  evaluateDailyBuffer,
  formatBufferReport,
  parseCheckBufferCliArgs,
} from "./check-buffer-logic";

function createRow(
  index: number,
  publishDate: string | null,
  overrides: Partial<{
    status: "draft" | "approved";
    usage: "daily" | "bank";
  }> = {},
) {
  return {
    id: `40000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    status: overrides.status ?? "approved",
    usage: overrides.usage ?? "daily",
    publish_date: publishDate,
  };
}

function createContiguousRows(startDate: string, totalDays: number) {
  return Array.from({ length: totalDays }, (_, index) =>
    createRow(index, addCivilDays(startDate, index)),
  );
}

describe("parseCheckBufferCliArgs", () => {
  it("parses defaults, --min-days, and --help", () => {
    expect(parseCheckBufferCliArgs([])).toEqual({
      help: false,
      minDays: DEFAULT_MIN_BUFFER_DAYS,
    });
    expect(parseCheckBufferCliArgs(["--min-days", "21"])).toEqual({
      help: false,
      minDays: 21,
    });
    expect(parseCheckBufferCliArgs(["--help"])).toEqual({ help: true });
  });

  it.each([
    ["--min-days", "0"],
    ["--min-days", "-5"],
    ["--min-days", "abc"],
    ["--unknown"],
  ])("rejects invalid arguments: %s", (...args) => {
    expect(() => parseCheckBufferCliArgs(args)).toThrow();
  });
});

describe("evaluateDailyBuffer", () => {
  it("passes when today and at least 14 contiguous future days are approved and scheduled", () => {
    const today = "2026-12-07";
    const rows = createContiguousRows(today, 15); // today + 14 future days

    const report = evaluateDailyBuffer(rows, today);

    expect(report).toEqual({
      ok: true,
      today,
      minBufferDays: 14,
      missingToday: false,
      contiguousFutureDays: 14,
      coveredThroughDate: "2026-12-21",
      firstGapDate: "2026-12-22",
      totalFutureScheduledDays: 14,
      maxScheduledDate: "2026-12-21",
    });
  });

  it("fails when contiguous future days drop below 14", () => {
    const today = "2026-12-07";
    const rows = createContiguousRows(today, 14); // today + 13 future days

    const report = evaluateDailyBuffer(rows, today);

    expect(report.ok).toBe(false);
    expect(report.missingToday).toBe(false);
    expect(report.contiguousFutureDays).toBe(13);
    expect(report.coveredThroughDate).toBe("2026-12-20");
    expect(report.firstGapDate).toBe("2026-12-21");
  });

  it("fails when today is missing even if future dates exist", () => {
    const today = "2026-12-07";
    const rows = createContiguousRows("2026-12-08", 20);

    const report = evaluateDailyBuffer(rows, today);

    expect(report.ok).toBe(false);
    expect(report.missingToday).toBe(true);
    expect(report.contiguousFutureDays).toBe(0);
    expect(report.coveredThroughDate).toBeNull();
    expect(report.firstGapDate).toBe(today);
    expect(report.totalFutureScheduledDays).toBe(20);
  });

  it("fails when a gap exists inside the 14-day buffer even if total future rows >= 14", () => {
    const today = "2026-12-07";
    const rows = [
      ...createContiguousRows(today, 5), // Dec 7..11
      ...createContiguousRows("2026-12-13", 30), // skips Dec 12
    ];

    const report = evaluateDailyBuffer(rows, today);

    expect(report.ok).toBe(false);
    expect(report.contiguousFutureDays).toBe(4);
    expect(report.coveredThroughDate).toBe("2026-12-11");
    expect(report.firstGapDate).toBe("2026-12-12");
    expect(report.totalFutureScheduledDays).toBe(34);
  });

  it("ignores drafts and bank puzzles when evaluating the daily buffer", () => {
    const today = "2026-12-07";
    const rows = [
      ...createContiguousRows(today, 14), // today + 13 approved daily
      createRow(99, "2026-12-21", { status: "draft" }),
      createRow(100, "2026-12-22", { usage: "bank" }),
    ];

    const report = evaluateDailyBuffer(rows, today);

    expect(report.ok).toBe(false);
    expect(report.contiguousFutureDays).toBe(13);
  });

  it("rejects duplicate approved daily dates and invalid today input", () => {
    const rows = [createRow(0, "2026-12-07"), createRow(1, "2026-12-07")];

    expect(() => evaluateDailyBuffer(rows, "2026-12-07")).toThrow(
      "Duplicate approved daily publish_date",
    );
    expect(() => evaluateDailyBuffer([], "2026-02-30")).toThrow(
      "not a valid calendar date",
    );
  });
});

describe("formatBufferReport", () => {
  it("formats PASS and FAIL summaries clearly", () => {
    const passing = evaluateDailyBuffer(
      createContiguousRows("2026-12-07", 20),
      "2026-12-07",
    );
    expect(formatBufferReport(passing).join("\n")).toContain("PASS:");

    const failing = evaluateDailyBuffer(
      createContiguousRows("2026-12-07", 5),
      "2026-12-07",
    );
    expect(formatBufferReport(failing).join("\n")).toContain("FAIL:");
  });
});
