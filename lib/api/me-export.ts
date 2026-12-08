import { z } from "zod";

/**
 * Account data export archive (PDPL/GDPR portability, E6.3): everything Madarik
 * stores about the signed-in player, assembled from database rows only. Auth
 * secrets (session tokens, OAuth tokens, IP addresses) are never included.
 */

export const EXPORT_PAGE_SIZE = 1_000;
export const EXPORT_RESULTS_LIMIT = 5_000;
export const EXPORT_BLITZ_RUNS_LIMIT = 2_000;

const rowsSchema = z.array(z.record(z.string(), z.unknown()));

export const accountExportSchema = z.strictObject({
  exportedAt: z.string(),
  account: z.strictObject({
    id: z.string(),
    name: z.string(),
    email: z.string(),
    createdAt: z.string(),
  }),
  profile: z.record(z.string(), z.unknown()).nullable(),
  stats: z.record(z.string(), z.unknown()).nullable(),
  gameProgress: rowsSchema,
  gameResults: rowsSchema,
  blitzRuns: rowsSchema,
  achievements: rowsSchema,
  dailyChallengeCompletions: rowsSchema,
  milestones: rowsSchema,
});

export type AccountExport = z.infer<typeof accountExportSchema>;

export interface AccountExportInput {
  readonly now: Date;
  readonly account: {
    readonly id: string;
    readonly name: string;
    readonly email: string;
    readonly createdAt: Date;
  };
  readonly profile: Record<string, unknown> | null;
  readonly stats: Record<string, unknown> | null;
  readonly gameProgress: Record<string, unknown>[];
  readonly gameResults: Record<string, unknown>[];
  readonly blitzRuns: Record<string, unknown>[];
  readonly achievements: Record<string, unknown>[];
  readonly dailyChallengeCompletions: Record<string, unknown>[];
  readonly milestones: Record<string, unknown>[];
}

/** Drops the internal `user_id` ownership column from exported rows. */
function stripOwner(row: Record<string, unknown>): Record<string, unknown> {
  const { user_id: _userId, ...rest } = row;
  void _userId;
  return rest;
}

function stripOwnerRows(rows: Record<string, unknown>[]): Record<string, unknown>[] {
  return rows.map(stripOwner);
}

export function buildAccountExport(input: AccountExportInput): AccountExport {
  return accountExportSchema.parse({
    exportedAt: input.now.toISOString(),
    account: {
      id: input.account.id,
      name: input.account.name,
      email: input.account.email,
      createdAt: input.account.createdAt.toISOString(),
    },
    profile: input.profile === null ? null : { ...input.profile },
    stats: input.stats === null ? null : stripOwner(input.stats),
    gameProgress: stripOwnerRows(input.gameProgress),
    gameResults: stripOwnerRows(input.gameResults),
    blitzRuns: stripOwnerRows(input.blitzRuns),
    achievements: stripOwnerRows(input.achievements),
    dailyChallengeCompletions: stripOwnerRows(input.dailyChallengeCompletions),
    milestones: stripOwnerRows(input.milestones),
  });
}

/** Safe download filename carrying only the export date. */
export function buildExportFilename(now: Date): string {
  return `madarik-data-${now.toISOString().slice(0, 10)}.json`;
}
