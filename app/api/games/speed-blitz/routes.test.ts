import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class UnauthorizedError extends Error {}

  return {
    connection: vi.fn(),
    requireUser: vi.fn(),
    UnauthorizedError,
    createSupabaseServiceRoleClient: vi.fn(),
  };
});

vi.mock("next/server", () => ({
  connection: mocks.connection,
}));

vi.mock("@/lib/auth-session", () => ({
  requireUser: mocks.requireUser,
  UnauthorizedError: mocks.UnauthorizedError,
}));

vi.mock("@/lib/supabase.server", () => ({
  createSupabaseReadClient: vi.fn(),
  createSupabaseServiceRoleClient: mocks.createSupabaseServiceRoleClient,
}));

import { POST as blitzAnswer } from "@/app/api/games/speed-blitz/answer/route";
import { POST as blitzFinish } from "@/app/api/games/speed-blitz/finish/route";
import { POST as blitzStart } from "@/app/api/games/speed-blitz/start/route";
import { gameErrorResponseSchema } from "@/lib/api/game-errors";
import { clearDistributedRateLimitFallbacksForTests } from "@/lib/api/ip-rate-limit";
import {
  createSupabaseClientMock,
  type SupabaseClientMock,
} from "@/lib/testing/supabase-mock";

const RUN_ID = "4f9a6c2e-3b1d-4a7f-9c8e-2d5b6a7c8e9f";

const PROGRESSION = {
  result_id: 8,
  base_xp: 30,
  xp_awarded: 30,
  total_xp: 30,
  streak: { current: 2, best: 2 },
  new_milestones: [],
  challenge_credited: true,
  new_achievements: [],
};

function post(path: string, body?: unknown, ip = "203.0.113.10"): Request {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": ip,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

function useClient(): SupabaseClientMock {
  const mock = createSupabaseClientMock();
  mocks.createSupabaseServiceRoleClient.mockReturnValue(mock.client);
  return mock;
}

beforeEach(() => {
  vi.resetAllMocks();
  clearDistributedRateLimitFallbacksForTests();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-27T12:00:00.000Z"));
  mocks.connection.mockResolvedValue(undefined);
  mocks.requireUser.mockResolvedValue({ user: { id: "user-1" } });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("guest and payload guards", () => {
  it("answers every blitz route with a typed 401 for guests", async () => {
    mocks.requireUser.mockRejectedValue(new mocks.UnauthorizedError());

    for (const route of [blitzStart, blitzAnswer, blitzFinish]) {
      const response = await route(post("/api/games/speed-blitz", {}));

      expect(response.status).toBe(401);
      expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
        "UNAUTHORIZED",
      );
    }

    expect(mocks.createSupabaseServiceRoleClient).not.toHaveBeenCalled();
  });

  it("rejects malformed answer bodies before the rpc", async () => {
    const response = await blitzAnswer(
      post("/api/games/speed-blitz/answer", {
        run_id: "not-a-uuid",
        question_id: 0,
        answer: "",
      }),
    );

    expect(response.status).toBe(400);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "INVALID_PAYLOAD",
    );
    expect(mocks.createSupabaseServiceRoleClient).not.toHaveBeenCalled();
  });
});

describe("POST /api/games/speed-blitz/start", () => {
  it("opens a run and draws per-tier buckets via start_blitz_run RPC without answers", async () => {
    const client = useClient();
    client.rpc.mockResolvedValue({
      data: {
        run_id: RUN_ID,
        questions: [
          { id: 11, tier: 1, payload: { prompt: "2+2" } },
          { id: 22, tier: 2, payload: { prompt: "12×3" } },
          { id: 33, tier: 3, payload: { prompt: "7×8" } },
        ],
      },
      error: null,
    });

    const response = await blitzStart(post("/api/games/speed-blitz/start"));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.run_id).toBe(RUN_ID);
    expect(body.questions).toEqual([
      { id: 11, tier: 1, payload: { prompt: "2+2" } },
      { id: 22, tier: 2, payload: { prompt: "12×3" } },
      { id: 33, tier: 3, payload: { prompt: "7×8" } },
    ]);
    expect(JSON.stringify(body).toLowerCase()).not.toContain("answer");
    expect(client.rpc).toHaveBeenCalledWith("start_blitz_run", {
      p_user_id: "user-1",
      // Friday 2026-11-27 resolves to the Riyadh week starting Sunday 11-22.
      p_week_start: "2026-11-22",
      p_day_start_utc: "2026-11-26T21:00:00.000Z",
      p_day_end_utc: "2026-11-27T21:00:00.000Z",
      p_max_runs: 12,
      p_t1: 60,
      p_t2: 40,
      p_t3: 60,
    });
    expect(client.from).not.toHaveBeenCalledWith("blitz_questions");
  });

  it("strips internal validation metadata from real question payloads", async () => {
    const client = useClient();
    client.rpc.mockResolvedValue({
      data: {
        run_id: RUN_ID,
        questions: [
          {
            id: 11,
            tier: 1,
            payload: {
              kind: "arithmetic",
              prompt: "احسب: 2 + 2",
              options: ["3", "4", "5", "6"],
              a: 2,
              b: 2,
              op: "+",
            },
          },
          {
            id: 22,
            tier: 2,
            payload: {
              kind: "odd_one_out",
              prompt: "أيّ كلمة لا تنتمي إلى المجموعة؟",
              options: ["أسد", "قط", "تفاح", "نمر"],
              categories: ["الحيوانات", "الحيوانات", "الفواكه", "الحيوانات"],
            },
          },
          {
            id: 33,
            tier: 3,
            payload: {
              kind: "sequence",
              prompt: "ما العدد الناقص في المتتالية؟ 2، 4، ؟، 8",
              options: ["6", "5", "7", "9"],
              rule: { kind: "arithmetic", start: 2, step: 2 },
              missingIndex: 2,
              termsCount: 4,
            },
          },
        ],
      },
      error: null,
    });

    const response = await blitzStart(
      post("/api/games/speed-blitz/start", undefined, "203.0.113.15"),
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.questions).toEqual([
      {
        id: 11,
        tier: 1,
        payload: {
          kind: "arithmetic",
          prompt: "احسب: 2 + 2",
          options: ["3", "4", "5", "6"],
        },
      },
      {
        id: 22,
        tier: 2,
        payload: {
          kind: "odd_one_out",
          prompt: "أيّ كلمة لا تنتمي إلى المجموعة؟",
          options: ["أسد", "قط", "تفاح", "نمر"],
        },
      },
      {
        id: 33,
        tier: 3,
        payload: {
          kind: "sequence",
          prompt: "ما العدد الناقص في المتتالية؟ 2، 4، ؟، 8",
          options: ["6", "5", "7", "9"],
        },
      },
    ]);
    const serialized = JSON.stringify(body);
    expect(serialized).not.toContain("categories");
    expect(serialized).not.toContain("missingIndex");
    expect(serialized).not.toContain("rule");
  });

  it("rejects starting a second run while an active run exists", async () => {
    const client = useClient();
    client.rpc.mockResolvedValue({
      data: null,
      error: {
        message: "ACTIVE_RUN_EXISTS: an active speed blitz run is already in progress",
      },
    });

    const response = await blitzStart(
      post("/api/games/speed-blitz/start", undefined, "203.0.113.21"),
    );

    expect(response.status).toBe(409);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "ACTIVE_RUN_EXISTS",
    );
  });

  it("enforces the 12-runs-per-day cap server-side", async () => {
    const client = useClient();
    client.rpc.mockResolvedValue({
      data: null,
      error: { message: "DAILY_RUN_LIMIT: daily speed blitz run limit reached" },
    });

    const response = await blitzStart(
      post("/api/games/speed-blitz/start", undefined, "203.0.113.20"),
    );

    expect(response.status).toBe(403);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "DAILY_RUN_LIMIT",
    );
  });

  it("refuses to start a run when a tier bucket is missing", async () => {
    const client = useClient();
    client.rpc.mockResolvedValue({
      data: {
        run_id: RUN_ID,
        questions: [
          { id: 11, tier: 1, payload: {} },
          { id: 33, tier: 3, payload: {} },
        ],
      },
      error: null,
    });

    const response = await blitzStart(
      post("/api/games/speed-blitz/start", undefined, "203.0.113.30"),
    );

    expect(response.status).toBe(502);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "PUZZLE_UNAVAILABLE",
    );
  });

  it("rate limits the start surface per client", async () => {
    const client = useClient();
    mocks.createSupabaseServiceRoleClient.mockReturnValue(client.client);

    for (let attempt = 0; attempt < 6; attempt += 1) {
      client.rpc.mockResolvedValueOnce({
        data: null,
        error: { message: "DAILY_RUN_LIMIT: daily speed blitz run limit reached" },
      });
      await blitzStart(post("/api/games/speed-blitz/start", undefined, "203.0.113.99"));
    }

    const blocked = await blitzStart(
      post("/api/games/speed-blitz/start", undefined, "203.0.113.99"),
    );

    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);
    expect(gameErrorResponseSchema.parse(await blocked.json()).error.code).toBe(
      "RATE_LIMITED",
    );
  });
});

describe("POST /api/games/speed-blitz/answer", () => {
  it("acks the server-computed score, combo, and max combo", async () => {
    const client = useClient();
    const ack = {
      correct: true,
      points: 4,
      score: 10,
      combo: 4,
      max_combo: 4,
    };
    client.rpc.mockResolvedValue({ data: ack, error: null });

    const response = await blitzAnswer(
      post("/api/games/speed-blitz/answer", {
        run_id: RUN_ID,
        question_id: 33,
        answer: "56",
      }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(ack);
    expect(client.rpc).toHaveBeenCalledWith("record_blitz_answer", {
      p_user: "user-1",
      p_run_id: RUN_ID,
      p_question_id: 33,
      p_answer: "56",
    });
  });

  it.each([
    ["WINDOW_CLOSED: the 90-second run window has ended", 410, "WINDOW_CLOSED"],
    ["QUESTION_NOT_ISSUED: question 99 was not issued", 400, "QUESTION_NOT_ISSUED"],
    ["ALREADY_ANSWERED: question 33 was already answered", 409, "ALREADY_ANSWERED"],
    [
      "TIER_MISMATCH: question tier 3 does not match the live combo 1",
      409,
      "TIER_MISMATCH",
    ],
    ["RUN_NOT_FOUND: no blitz run", 404, "RUN_NOT_FOUND"],
    ["RUN_NOT_OPEN: blitz run is already closed", 409, "RUN_NOT_OPEN"],
  ] as const)("maps %s to a typed response", async (message, status, code) => {
    const client = useClient();
    client.rpc.mockResolvedValue({ data: null, error: { message } });

    const response = await blitzAnswer(
      post(
        "/api/games/speed-blitz/answer",
        { run_id: RUN_ID, question_id: 33, answer: "56" },
        `203.0.113.4${status}`,
      ),
    );

    expect(response.status).toBe(status);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(code);
  });

  it("rejects an ack that does not match the contract", async () => {
    const client = useClient();
    client.rpc.mockResolvedValue({ data: { score: 10 }, error: null });

    const response = await blitzAnswer(
      post(
        "/api/games/speed-blitz/answer",
        {
          run_id: RUN_ID,
          question_id: 33,
          answer: "56",
        },
        "203.0.113.50",
      ),
    );

    expect(response.status).toBe(500);
  });
});

describe("POST /api/games/speed-blitz/finish", () => {
  it("returns the closed run summary with the progression result", async () => {
    const client = useClient();
    client.rpc.mockResolvedValue({
      data: {
        run_id: RUN_ID,
        score: 45,
        max_combo: 8,
        correct: 12,
        wrong: 1,
        progression: PROGRESSION,
      },
      error: null,
    });

    const response = await blitzFinish(
      post("/api/games/speed-blitz/finish", { run_id: RUN_ID }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      run: {
        runId: RUN_ID,
        score: 45,
        maxCombo: 8,
        correct: 12,
        wrong: 1,
      },
      progression: PROGRESSION,
    });
    expect(client.rpc).toHaveBeenCalledWith("close_blitz_run", {
      p_user: "user-1",
      p_run_id: RUN_ID,
    });
  });

  it("maps closing an already-closed run to 409", async () => {
    const client = useClient();
    client.rpc.mockResolvedValue({
      data: null,
      error: { message: "RUN_NOT_OPEN: blitz run is already closed" },
    });

    const response = await blitzFinish(
      post("/api/games/speed-blitz/finish", { run_id: RUN_ID }),
    );

    expect(response.status).toBe(409);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "RUN_NOT_OPEN",
    );
    expect(client.from).not.toHaveBeenCalled();
  });

  it("marks expired runs cleanly and maps WINDOW_CLOSED to 410", async () => {
    const client = useClient();
    client.rpc.mockResolvedValue({
      data: null,
      error: { message: "WINDOW_CLOSED: blitz run close window has expired" },
    });
    const runUpdate = client.enqueue("blitz_runs", { data: null, error: null });

    const response = await blitzFinish(
      post("/api/games/speed-blitz/finish", { run_id: RUN_ID }, "203.0.113.60"),
    );

    expect(response.status).toBe(410);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "WINDOW_CLOSED",
    );
    expect(runUpdate.update).toHaveBeenCalledWith({
      status: "expired",
      closed_at: expect.any(String),
    });
    expect(runUpdate.eq).toHaveBeenCalledWith("id", RUN_ID);
    expect(runUpdate.eq).toHaveBeenCalledWith("user_id", "user-1");
    expect(runUpdate.eq).toHaveBeenCalledWith("status", "open");
  });

  it("rejects a close summary that does not match the contract", async () => {
    const client = useClient();
    client.rpc.mockResolvedValue({
      data: { run_id: RUN_ID },
      error: null,
    });

    const response = await blitzFinish(
      post("/api/games/speed-blitz/finish", { run_id: RUN_ID }),
    );

    expect(response.status).toBe(500);
  });
});
