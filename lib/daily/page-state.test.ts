import { describe, expect, it } from "vitest";

import { dailyPayloadSchema, type DailyPayload } from "@/lib/game/schemas";
import { createTestPuzzle } from "@/lib/game/test-fixtures";
import type { MadarikDailyRecord } from "@/lib/store/schema";
import {
  dailyStateDraftToRecord,
  dailyStateResultToRecord,
  resolveDailyPageState,
  type DailyPageStateInput,
} from "./page-state";
import { getDailyFetchMessage } from "./fetch-daily";
import { getDailyStateFetchMessage } from "./fetch-daily-state";

const PUZZLE_DATE = "2026-11-23";

const payload: DailyPayload = dailyPayloadSchema.parse({
  number: 7,
  payload: createTestPuzzle(),
});

const serverState = {
  day: PUZZLE_DATE,
  result: null,
  draft: null,
};

function createRecord(overrides: Partial<MadarikDailyRecord> = {}): MadarikDailyRecord {
  return {
    status: "in_progress",
    guesses: [],
    mistakes: 0,
    timeMs: 0,
    ...overrides,
  };
}

function createInput(
  overrides: Partial<DailyPageStateInput> = {},
): DailyPageStateInput {
  return {
    puzzleDate: PUZZLE_DATE,
    authPending: false,
    signedIn: false,
    serverStateStatus: "success",
    serverStateErrorCode: null,
    serverState: null,
    memoryRecord: null,
    fetchStatus: "success",
    payload,
    ...overrides,
  };
}

describe("resolveDailyPageState — session and date gates", () => {
  it("stays on loading while the Riyadh date is unresolved", () => {
    expect(resolveDailyPageState(createInput({ puzzleDate: null }))).toEqual({
      kind: "loading",
    });
  });

  it("stays on loading while the auth session is pending", () => {
    expect(resolveDailyPageState(createInput({ authPending: true }))).toEqual({
      kind: "loading",
    });
  });
});

describe("resolveDailyPageState — guests", () => {
  it("keeps a finished memory attempt even while the request is pending", () => {
    const record = createRecord({ status: "won" });
    const state = resolveDailyPageState(
      createInput({ memoryRecord: record, fetchStatus: "pending" }),
    );

    expect(state).toEqual({
      kind: "already-played",
      puzzleDate: PUZZLE_DATE,
      record,
      payload: null,
    });
  });

  it("attaches the fetched payload to an already-played day", () => {
    const record = createRecord({ status: "lost", mistakes: 4 });
    const state = resolveDailyPageState(createInput({ memoryRecord: record }));

    expect(state).toEqual({
      kind: "already-played",
      puzzleDate: PUZZLE_DATE,
      record,
      payload,
    });
  });

  it("keeps a finished attempt when the request fails afterwards", () => {
    const record = createRecord({ status: "won", mistakes: 1 });
    const state = resolveDailyPageState(
      createInput({
        memoryRecord: record,
        fetchStatus: "error",
        fetchErrorCode: "DAILY_PUZZLE_UNAVAILABLE",
      }),
    );

    expect(state).toEqual({
      kind: "already-played",
      puzzleDate: PUZZLE_DATE,
      record,
      payload: null,
    });
  });

  it("keeps a finished attempt even when today's puzzle is missing", () => {
    const record = createRecord({ status: "won" });
    const state = resolveDailyPageState(
      createInput({
        memoryRecord: record,
        fetchStatus: "error",
        fetchErrorCode: "DAILY_PUZZLE_NOT_FOUND",
      }),
    );

    expect(state).toEqual({
      kind: "already-played",
      puzzleDate: PUZZLE_DATE,
      record,
      payload: null,
    });
  });

  it("treats an in-progress record as still loading while pending", () => {
    expect(
      resolveDailyPageState(
        createInput({ memoryRecord: createRecord(), fetchStatus: "pending" }),
      ),
    ).toEqual({ kind: "loading" });
  });

  it("returns a playable state carrying the in-progress memory attempt", () => {
    const record = createRecord({ mistakes: 2, guesses: [[1, 1, 1, 2]] });
    const state = resolveDailyPageState(createInput({ memoryRecord: record }));

    expect(state).toEqual({
      kind: "playable",
      puzzleDate: PUZZLE_DATE,
      payload,
      record,
    });
  });

  it("returns a plain playable state without any attempt", () => {
    expect(resolveDailyPageState(createInput())).toEqual({
      kind: "playable",
      puzzleDate: PUZZLE_DATE,
      payload,
      record: null,
    });
  });

  it("renders empty when today has no published puzzle", () => {
    expect(
      resolveDailyPageState(
        createInput({
          fetchStatus: "error",
          fetchErrorCode: "DAILY_PUZZLE_NOT_FOUND",
        }),
      ),
    ).toEqual({ kind: "empty" });
  });

  it("renders the exact Arabic message for retryable failures", () => {
    expect(
      resolveDailyPageState(
        createInput({
          fetchStatus: "error",
          fetchErrorCode: "DAILY_PUZZLE_UNAVAILABLE",
        }),
      ),
    ).toEqual({
      kind: "error",
      message: getDailyFetchMessage("DAILY_PUZZLE_UNAVAILABLE"),
    });
  });

  it("falls back to the internal-error message when the code is unknown", () => {
    expect(
      resolveDailyPageState(
        createInput({ fetchStatus: "error", fetchErrorCode: undefined }),
      ),
    ).toEqual({
      kind: "error",
      message: getDailyFetchMessage("INTERNAL_ERROR"),
    });
  });

  it("guards against a successful status without a payload", () => {
    expect(
      resolveDailyPageState(
        createInput({ fetchStatus: "success", payload: undefined }),
      ),
    ).toEqual({
      kind: "error",
      message: getDailyFetchMessage("INTERNAL_ERROR"),
    });
  });
});

describe("resolveDailyPageState — signed-in users", () => {
  it("renders the stored server result as the finished day", () => {
    const state = resolveDailyPageState(
      createInput({
        signedIn: true,
        serverState: {
          ...serverState,
          result: {
            outcome: "win",
            mistakes: 1,
            elapsedMs: 65_000,
            guesses: [
              [1, 1, 1, 1],
              [2, 2, 2, 2],
              [3, 3, 3, 3],
              [4, 4, 4, 4],
            ],
          },
        },
      }),
    );

    expect(state).toEqual({
      kind: "already-played",
      puzzleDate: PUZZLE_DATE,
      record: {
        status: "won",
        guesses: [
          [1, 1, 1, 1],
          [2, 2, 2, 2],
          [3, 3, 3, 3],
          [4, 4, 4, 4],
        ],
        mistakes: 1,
        timeMs: 65_000,
      },
      payload,
    });
  });

  it("maps a loss and a missing elapsed time honestly", () => {
    const record = dailyStateResultToRecord({
      outcome: "loss",
      mistakes: 4,
      elapsedMs: null,
      guesses: [],
    });

    expect(record).toEqual({
      status: "lost",
      guesses: [],
      mistakes: 4,
      timeMs: 0,
    });
  });

  it("prefers the server result over the session's terminal record", () => {
    const state = resolveDailyPageState(
      createInput({
        signedIn: true,
        memoryRecord: createRecord({ status: "lost", mistakes: 4 }),
        serverState: {
          ...serverState,
          result: {
            outcome: "win",
            mistakes: 0,
            elapsedMs: 12_000,
            guesses: [
              [1, 1, 1, 1],
              [2, 2, 2, 2],
              [3, 3, 3, 3],
              [4, 4, 4, 4],
            ],
          },
        },
      }),
    );

    expect(state).toEqual({
      kind: "already-played",
      puzzleDate: PUZZLE_DATE,
      record: {
        status: "won",
        guesses: [
          [1, 1, 1, 1],
          [2, 2, 2, 2],
          [3, 3, 3, 3],
          [4, 4, 4, 4],
        ],
        mistakes: 0,
        timeMs: 12_000,
      },
      payload,
    });
  });

  it("keeps the session's terminal record while the server state is pending", () => {
    const record = createRecord({ status: "won", mistakes: 2 });
    const state = resolveDailyPageState(
      createInput({
        signedIn: true,
        memoryRecord: record,
        serverStateStatus: "pending",
        fetchStatus: "pending",
      }),
    );

    expect(state).toEqual({
      kind: "already-played",
      puzzleDate: PUZZLE_DATE,
      record,
      payload: null,
    });
  });

  it("waits for the server state before declaring a fresh day playable", () => {
    expect(
      resolveDailyPageState(
        createInput({ signedIn: true, serverStateStatus: "pending" }),
      ),
    ).toEqual({ kind: "loading" });
  });

  it("renders the state request's exact Arabic error when it fails", () => {
    expect(
      resolveDailyPageState(
        createInput({
          signedIn: true,
          serverStateStatus: "error",
          serverStateErrorCode: "UNAUTHORIZED",
        }),
      ),
    ).toEqual({
      kind: "error",
      message: getDailyStateFetchMessage("UNAUTHORIZED"),
    });
  });

  it("seeds a fresh playable day when the server holds nothing", () => {
    expect(resolveDailyPageState(createInput({ signedIn: true, serverState }))).toEqual(
      {
        kind: "playable",
        puzzleDate: PUZZLE_DATE,
        payload,
        record: null,
      },
    );
  });

  it("restores the server draft as an in-progress attempt", () => {
    const state = resolveDailyPageState(
      createInput({
        signedIn: true,
        serverState: {
          ...serverState,
          draft: { mistakes: 1, guesses: [[1, 1, 1, 2]] },
        },
      }),
    );

    expect(state).toEqual({
      kind: "playable",
      puzzleDate: PUZZLE_DATE,
      payload,
      record: {
        status: "in_progress",
        guesses: [[1, 1, 1, 2]],
        mistakes: 1,
        timeMs: 0,
      },
    });
  });

  it("prefers the session's live attempt over the server draft", () => {
    const memory = createRecord({ mistakes: 3, guesses: [[2, 2, 2, 2]] });
    const state = resolveDailyPageState(
      createInput({
        signedIn: true,
        memoryRecord: memory,
        serverState: {
          ...serverState,
          draft: { mistakes: 1, guesses: [[1, 1, 1, 2]] },
        },
      }),
    );

    expect(state).toEqual({
      kind: "playable",
      puzzleDate: PUZZLE_DATE,
      payload,
      record: memory,
    });
  });

  it("maps a draft record with a zero elapsed time", () => {
    expect(dailyStateDraftToRecord({ mistakes: 0, guesses: [] })).toEqual({
      status: "in_progress",
      guesses: [],
      mistakes: 0,
      timeMs: 0,
    });
  });
});
