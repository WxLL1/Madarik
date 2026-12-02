import { z } from "zod";

import { addCivilDays, getPuzzleNumber } from "../../lib/game/riyadh-date";
import type { Puzzle } from "../../lib/game/schemas";
import {
  parsePuzzleImportEnvironment,
  type PuzzleImportEnvironment,
} from "./import-puzzles";
import { validatePuzzleContent } from "./validation";

const publicationRowSchema = z.strictObject({
  id: z.uuid(),
  type: z.literal("word_connections"),
  payload: z.unknown(),
  status: z.enum(["draft", "approved"]),
  usage: z.enum(["bank", "daily"]).default("daily"),
  publish_date: z.iso.date().nullable(),
  created_at: z.iso.datetime({ offset: true }),
});

export interface PuzzlePublicationRow {
  readonly id: string;
  readonly type: "word_connections";
  readonly payload: unknown;
  readonly status: "draft" | "approved";
  readonly usage?: "bank" | "daily";
  readonly publish_date: string | null;
  readonly created_at: string;
}

interface ApprovedPuzzleRow extends Omit<PuzzlePublicationRow, "payload" | "status"> {
  readonly payload: Puzzle;
  readonly status: "approved";
}

export interface ScheduledPuzzleRow extends ApprovedPuzzleRow {
  readonly publish_date: string;
}

export interface PublishPuzzlesDependencies {
  readonly upsertScheduled: (rows: readonly ScheduledPuzzleRow[]) => Promise<void>;
}

function assertUniqueRows(rows: readonly PuzzlePublicationRow[]): void {
  const ids = new Set<string>();
  const dates = new Map<string, string>();

  for (const row of rows) {
    const id = row.id.toLowerCase();
    if (ids.has(id)) {
      throw new Error(`Duplicate puzzle UUID in publication data: ${row.id}`);
    }
    ids.add(id);

    if (row.publish_date === null) {
      continue;
    }

    const existingId = dates.get(row.publish_date);
    if (existingId) {
      throw new Error(
        `Duplicate publish_date ${row.publish_date}: ${existingId} and ${row.id}`,
      );
    }
    dates.set(row.publish_date, row.id);
  }
}

/**
 * Plans dates without changing existing assignments. Future assignments are
 * intentional (the content buffer requires them), but they are never moved or
 * overwritten. A single bulk upsert makes the resulting write atomic.
 */
export function planPuzzleSchedule(
  input: readonly unknown[],
  launchDate: string,
): ScheduledPuzzleRow[] {
  // Validates the launch date and its complete YYYY-MM-DD calendar shape.
  addCivilDays(launchDate, 0);

  const parsed = z.array(publicationRowSchema).safeParse(input);
  if (!parsed.success) {
    throw new Error(
      `Invalid puzzle publication data:\n${z.prettifyError(parsed.error)}`,
    );
  }

  const rows: PuzzlePublicationRow[] = parsed.data;
  assertUniqueRows(rows);

  const occupiedDates = new Set<string>();
  const unscheduled: ApprovedPuzzleRow[] = [];

  for (const row of rows) {
    if (row.usage === "bank") {
      throw new Error(
        `Bank puzzle ${row.id} cannot be scheduled for daily publication.`,
      );
    }

    if (row.publish_date !== null) {
      try {
        getPuzzleNumber(launchDate, row.publish_date);
      } catch {
        throw new Error(
          `Puzzle ${row.id} has publish_date ${row.publish_date} before launch date ${launchDate}.`,
        );
      }
      occupiedDates.add(row.publish_date);
    }

    if (row.status === "draft") {
      if (row.publish_date !== null) {
        throw new Error(
          `Draft puzzle ${row.id} has a publish_date; approve it through review first.`,
        );
      }
      continue;
    }

    let payload: Puzzle;
    try {
      payload = validatePuzzleContent(row.payload);
    } catch (error) {
      throw new Error(`Approved puzzle ${row.id} has invalid content.`, {
        cause: error,
      });
    }
    if (payload.id !== row.id || payload.type !== row.type) {
      throw new Error(`Approved puzzle ${row.id} does not match its payload identity.`);
    }

    if (row.publish_date === null) {
      unscheduled.push({ ...row, payload, status: "approved" });
    }
  }

  unscheduled.sort(
    (first, second) =>
      Date.parse(first.created_at) - Date.parse(second.created_at) ||
      first.id.localeCompare(second.id),
  );

  const scheduled: ScheduledPuzzleRow[] = [];
  let candidateDate = launchDate;
  for (const row of unscheduled) {
    while (occupiedDates.has(candidateDate)) {
      candidateDate = addCivilDays(candidateDate, 1);
    }

    scheduled.push({ ...row, publish_date: candidateDate });
    occupiedDates.add(candidateDate);
    candidateDate = addCivilDays(candidateDate, 1);
  }

  return scheduled;
}

/** Schedules only reviewed rows; it never changes draft status to approved. */
export async function publishApprovedPuzzles(
  rows: readonly unknown[],
  launchDate: string,
  dependencies: PublishPuzzlesDependencies,
): Promise<readonly ScheduledPuzzleRow[]> {
  const scheduled = planPuzzleSchedule(rows, launchDate);
  if (scheduled.length > 0) {
    await dependencies.upsertScheduled(scheduled);
  }
  return scheduled;
}

export interface PuzzlePublishEnvironment extends PuzzleImportEnvironment {
  readonly MADARIK_LAUNCH_DATE: string;
}

export function parsePuzzlePublishEnvironment(
  environment: Readonly<Record<string, string | undefined>>,
): PuzzlePublishEnvironment {
  const credentials = parsePuzzleImportEnvironment(environment);
  const launchDate = z.iso.date().safeParse(environment.MADARIK_LAUNCH_DATE);
  if (!launchDate.success) {
    throw new Error(
      "MADARIK_LAUNCH_DATE is required and must be a valid YYYY-MM-DD date.",
    );
  }

  return { ...credentials, MADARIK_LAUNCH_DATE: launchDate.data };
}
