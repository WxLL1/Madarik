import type { SupabaseClient } from "@supabase/supabase-js";
import { vi } from "vitest";

import type { Database } from "@/lib/supabase/database.types";

/**
 * A minimal chainable PostgREST query double for route tests: every filter
 * returns the same thenable, and `maybeSingle`/`single` resolve the configured
 * result. Awaiting the chain itself (`.select().eq()`) resolves it too.
 */
export interface QueryResult {
  data?: unknown;
  error?: { message: string } | null;
  count?: number | null;
}

export type QueryMock = Record<string, ReturnType<typeof vi.fn>>;

export function createQueryMock(result: QueryResult): QueryMock {
  const query: QueryMock = {};

  for (const method of [
    "select",
    "eq",
    "neq",
    "gte",
    "lt",
    "in",
    "insert",
    "update",
    "upsert",
    "delete",
    "order",
    "limit",
    "range",
  ]) {
    query[method] = vi.fn(() => query);
  }

  query.maybeSingle = vi.fn(async () => result);
  query.single = vi.fn(async () => result);
  query.then = vi.fn(
    (
      onFulfilled: (value: QueryResult) => unknown,
      onRejected?: (reason: unknown) => unknown,
    ) => Promise.resolve(result).then(onFulfilled, onRejected),
  );

  return query;
}

export interface SupabaseClientMock {
  client: SupabaseClient<Database>;
  from: ReturnType<typeof vi.fn>;
  rpc: ReturnType<typeof vi.fn>;
  /** Queues one query result for a table; returns the query double. */
  enqueue(table: string, result: QueryResult): QueryMock;
}

/**
 * Routes query tables sequentially and/or through Promise.all, so results are
 * queued per table in call order.
 */
export function createSupabaseClientMock(): SupabaseClientMock {
  const queues = new Map<string, QueryMock[]>();

  const from = vi.fn((table: string) => {
    const queue = queues.get(table);
    const next = queue?.shift();

    if (next === undefined) {
      throw new Error(`Unexpected Supabase table access: ${table}`);
    }

    return next;
  });

  const rpc = vi.fn();

  return {
    client: { from, rpc } as unknown as SupabaseClient<Database>,
    from,
    rpc,
    enqueue(table, result) {
      const query = createQueryMock(result);
      const queue = queues.get(table) ?? [];
      queue.push(query);
      queues.set(table, queue);
      return query;
    },
  };
}
