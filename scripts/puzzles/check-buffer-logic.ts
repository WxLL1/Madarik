import { parseArgs } from "node:util";
import { z } from "zod";

import { addCivilDays, type CivilDate } from "../../lib/game/riyadh-date";

export const DEFAULT_MIN_BUFFER_DAYS = 14;

const bufferRowSchema = z.strictObject({
  id: z.uuid(),
  status: z.enum(["draft", "approved"]),
  usage: z.enum(["daily", "bank"]),
  publish_date: z.iso.date().nullable(),
});

export type DailyBufferRow = z.infer<typeof bufferRowSchema>;

export type CheckBufferCliOptions =
  | { readonly help: true }
  | {
      readonly help: false;
      readonly minDays: number;
    };

export interface DailyBufferReport {
  readonly ok: boolean;
  readonly today: CivilDate;
  readonly minBufferDays: number;
  readonly missingToday: boolean;
  readonly contiguousFutureDays: number;
  readonly coveredThroughDate: CivilDate | null;
  readonly firstGapDate: CivilDate;
  readonly totalFutureScheduledDays: number;
  readonly maxScheduledDate: CivilDate | null;
}

export function parseCheckBufferCliArgs(
  args: readonly string[],
): CheckBufferCliOptions {
  const { values } = parseArgs({
    args,
    options: {
      "min-days": { type: "string" },
      help: { type: "boolean", short: "h", default: false },
    },
    allowPositionals: false,
    strict: true,
  });

  if (values.help) {
    return { help: true };
  }

  const minDays =
    values["min-days"] === undefined
      ? DEFAULT_MIN_BUFFER_DAYS
      : Number(values["min-days"]);
  if (!Number.isSafeInteger(minDays) || minDays < 1) {
    throw new Error("--min-days must be a positive integer.");
  }

  return { help: false, minDays };
}

/**
 * Verifies that `today` and at least `minBufferDays` contiguous future days in
 * `Asia/Riyadh` have approved `usage = 'daily'` `word_connections` puzzles.
 */
export function evaluateDailyBuffer(
  input: readonly unknown[],
  today: CivilDate,
  minBufferDays: number = DEFAULT_MIN_BUFFER_DAYS,
): DailyBufferReport {
  // Validates YYYY-MM-DD calendar format.
  addCivilDays(today, 0);
  if (!Number.isSafeInteger(minBufferDays) || minBufferDays < 1) {
    throw new Error("minBufferDays must be a positive integer.");
  }

  const parsed = z.array(bufferRowSchema).safeParse(input);
  if (!parsed.success) {
    throw new Error(`Invalid puzzle buffer rows:\n${z.prettifyError(parsed.error)}`);
  }

  const scheduledDates = new Set<CivilDate>();
  let totalFutureScheduledDays = 0;
  let maxScheduledDate: CivilDate | null = null;

  for (const row of parsed.data) {
    if (
      row.usage !== "daily" ||
      row.status !== "approved" ||
      row.publish_date === null
    ) {
      continue;
    }

    if (scheduledDates.has(row.publish_date)) {
      throw new Error(`Duplicate approved daily publish_date: ${row.publish_date}`);
    }
    scheduledDates.add(row.publish_date);

    if (row.publish_date > today) {
      totalFutureScheduledDays += 1;
    }
    if (maxScheduledDate === null || row.publish_date > maxScheduledDate) {
      maxScheduledDate = row.publish_date;
    }
  }

  const missingToday = !scheduledDates.has(today);
  let contiguousFutureDays = 0;
  let coveredThroughDate: CivilDate | null = null;
  let firstGapDate = today;

  if (!missingToday) {
    coveredThroughDate = today;
    let cursor = addCivilDays(today, 1);
    while (scheduledDates.has(cursor)) {
      contiguousFutureDays += 1;
      coveredThroughDate = cursor;
      cursor = addCivilDays(cursor, 1);
    }
    firstGapDate = cursor;
  }

  return {
    ok: !missingToday && contiguousFutureDays >= minBufferDays,
    today,
    minBufferDays,
    missingToday,
    contiguousFutureDays,
    coveredThroughDate,
    firstGapDate,
    totalFutureScheduledDays,
    maxScheduledDate,
  };
}

export function formatBufferReport(report: DailyBufferReport): string[] {
  const lines = [
    `Daily puzzle buffer check (Asia/Riyadh today: ${report.today}, minimum future buffer: ${report.minBufferDays} day(s)):`,
    `  - Today scheduled & approved: ${report.missingToday ? "NO" : "YES"}`,
    `  - Contiguous future days after today: ${report.contiguousFutureDays}`,
    `  - Contiguously covered through: ${report.coveredThroughDate ?? "none"}`,
    `  - First unscheduled gap: ${report.firstGapDate}`,
    `  - Total future scheduled days: ${report.totalFutureScheduledDays} (latest: ${report.maxScheduledDate ?? "none"})`,
  ];

  if (report.ok) {
    lines.push("PASS: Daily puzzle buffer meets the PRD §6 requirement.");
  } else {
    lines.push(
      `FAIL: Daily puzzle buffer is below ${report.minBufferDays} contiguous future day(s). Generate, validate, review, and publish more daily puzzles.`,
    );
  }

  return lines;
}
