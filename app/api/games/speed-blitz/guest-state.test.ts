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

import { POST as blitzGuestAnswer } from "@/app/api/games/speed-blitz/guest/answer/route";
import {
  BLITZ_GUEST_START_LIMIT,
  POST as blitzGuestStart,
} from "@/app/api/games/speed-blitz/guest/start/route";
import { GET as blitzState } from "@/app/api/games/speed-blitz/state/route";
import { gameErrorResponseSchema } from "@/lib/api/game-errors";
import {
  blitzGuestAnswerResponseSchema,
  blitzGuestStartResponseSchema,
  blitzStateResponseSchema,
} from "@/lib/api/speed-blitz";
import { signGuestBlitzRunToken } from "@/lib/api/speed-blitz-guest-token";
import { stubValidServerEnv } from "@/lib/testing/server-env";
import {
  createSupabaseClientMock,
  type SupabaseClientMock,
} from "@/lib/testing/supabase-mock";

function useClient(): SupabaseClientMock {
  const mock = createSupabaseClientMock();
  mocks.createSupabaseServiceRoleClient.mockReturnValue(mock.client);
  return mock;
}

function post(path: string, body?: unknown, ip = "198.51.100.10"): Request {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": ip,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

let guestIpCounter = 1;
function uniqueIp(): string {
  guestIpCounter += 1;
  return `198.51.100.${guestIpCounter}`;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-27T12:00:00.000Z"));
  stubValidServerEnv();
  mocks.connection.mockResolvedValue(undefined);
  mocks.requireUser.mockResolvedValue({ user: { id: "user-1" } });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("GET /api/games/speed-blitz/state", () => {
  it("rejects guests with typed 401 UNAUTHORIZED", async () => {
    mocks.requireUser.mockRejectedValue(new mocks.UnauthorizedError());

    const response = await blitzState();

    expect(response.status).toBe(401);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "UNAUTHORIZED",
    );
    expect(mocks.createSupabaseServiceRoleClient).not.toHaveBeenCalled();
  });

  it("returns zeroed defaults for a fresh signed-in account", async () => {
    const client = useClient();
    client.rpc.mockResolvedValue({
      data: {
        runs_today: 0,
        weekly_best: null,
        plays: 0,
        best_score: 0,
      },
      error: null,
    });

    const response = await blitzState();

    expect(response.status).toBe(200);
    expect(client.rpc).toHaveBeenCalledWith(
      "get_blitz_state",
      expect.objectContaining({
        p_user: "user-1",
      }),
    );
    expect(blitzStateResponseSchema.parse(await response.json())).toEqual({
      runsToday: 0,
      maxRunsPerDay: 12,
      remainingRunsToday: 12,
      weeklyBestScore: null,
      personalBestScore: 0,
      plays: 0,
    });
  });

  it("returns today's usage, weekly best, and personal best when present", async () => {
    const client = useClient();
    client.rpc.mockResolvedValue({
      data: {
        runs_today: 5,
        weekly_best: 48,
        plays: 14,
        best_score: 72,
      },
      error: null,
    });

    const response = await blitzState();

    expect(response.status).toBe(200);
    expect(blitzStateResponseSchema.parse(await response.json())).toEqual({
      runsToday: 5,
      maxRunsPerDay: 12,
      remainingRunsToday: 7,
      weeklyBestScore: 48,
      personalBestScore: 72,
      plays: 14,
    });
  });
});

describe("Guest Speed Blitz routes", () => {
  it("starts a stateless guest run via draw_blitz_questions without DB writes or leaked answers", async () => {
    const client = useClient();
    client.rpc.mockResolvedValue({
      data: [
        {
          id: 101,
          tier: 1,
          payload: {
            kind: "arithmetic",
            prompt: "احسب: 5 + 3",
            options: ["7", "8", "9", "10"],
            a: 5,
            b: 3,
            op: "+",
          },
        },
        {
          id: 201,
          tier: 2,
          payload: {
            kind: "odd_one_out",
            prompt: "أيّ كلمة لا تنتمي إلى المجموعة؟",
            options: ["طبيب", "معلم", "قطار", "مهندس"],
            categories: ["المهن", "المهن", "وسائل_النقل", "المهن"],
          },
        },
        {
          id: 301,
          tier: 3,
          payload: {
            kind: "pattern",
            prompt: "ما العنصر التالي في النمط؟ فجر، ظهر، عشاء، فجر",
            options: ["ظهر", "عشاء", "فجر", "نور"],
            cycle: ["فجر", "ظهر", "عشاء"],
            shownCount: 4,
          },
        },
      ],
      error: null,
    });

    const response = await blitzGuestStart(
      post("/api/games/speed-blitz/guest/start", undefined, uniqueIp()),
    );

    expect(response.status).toBe(200);
    const body = blitzGuestStartResponseSchema.parse(await response.json());
    expect(body.questions).toEqual([
      {
        id: 101,
        tier: 1,
        payload: {
          kind: "arithmetic",
          prompt: "احسب: 5 + 3",
          options: ["7", "8", "9", "10"],
        },
      },
      {
        id: 201,
        tier: 2,
        payload: {
          kind: "odd_one_out",
          prompt: "أيّ كلمة لا تنتمي إلى المجموعة؟",
          options: ["طبيب", "معلم", "قطار", "مهندس"],
        },
      },
      {
        id: 301,
        tier: 3,
        payload: {
          kind: "pattern",
          prompt: "ما العنصر التالي في النمط؟ فجر، ظهر، عشاء، فجر",
          options: ["ظهر", "عشاء", "فجر", "نور"],
        },
      },
    ]);
    const raw = JSON.stringify(body);
    expect(raw).not.toContain("categories");
    expect(raw).not.toContain("cycle");
    expect(client.rpc).toHaveBeenCalledWith("draw_blitz_questions", {
      p_t1: 60,
      p_t2: 40,
      p_t3: 60,
    });
    expect(client.from).not.toHaveBeenCalled();
  });

  it("grades guest answers via HMAC token with combo bonus and rejects tampering", async () => {
    const client = useClient();
    const ip = uniqueIp();

    const initialToken = signGuestBlitzRunToken({
      v: 1,
      issuedIds: [101, 102, 201],
      answeredIds: [],
      startedAtMs: Date.now(),
      score: 6,
      combo: 3,
      maxCombo: 3,
      correct: 3,
      wrong: 0,
    });

    client.enqueue("blitz_questions", {
      data: { id: 201, tier: 2, answer: "قطار" },
      error: null,
    });

    const answerResponse = await blitzGuestAnswer(
      post(
        "/api/games/speed-blitz/guest/answer",
        {
          guest_token: initialToken,
          question_id: 201,
          answer: "قطار",
        },
        ip,
      ),
    );

    expect(answerResponse.status).toBe(200);
    const ack = blitzGuestAnswerResponseSchema.parse(await answerResponse.json());
    expect(ack.correct).toBe(true);
    // Tier 2 (3 pts) + combo 4 (> 3 → +1 bonus) = 4 points.
    expect(ack.points).toBe(4);
    expect(ack.score).toBe(10);
    expect(ack.combo).toBe(4);
    expect(ack.max_combo).toBe(4);

    // Tampered token rejected with 400 INVALID_PAYLOAD.
    const tampered = await blitzGuestAnswer(
      post(
        "/api/games/speed-blitz/guest/answer",
        {
          guest_token: `${ack.guest_token}tampered`,
          question_id: 101,
          answer: "8",
        },
        ip,
      ),
    );
    expect(tampered.status).toBe(400);
    expect(gameErrorResponseSchema.parse(await tampered.json()).error.code).toBe(
      "INVALID_PAYLOAD",
    );

    // Duplicate answer rejected with 409 ALREADY_ANSWERED.
    const duplicate = await blitzGuestAnswer(
      post(
        "/api/games/speed-blitz/guest/answer",
        {
          guest_token: ack.guest_token,
          question_id: 201,
          answer: "قطار",
        },
        ip,
      ),
    );
    expect(duplicate.status).toBe(409);
    expect(gameErrorResponseSchema.parse(await duplicate.json()).error.code).toBe(
      "ALREADY_ANSWERED",
    );
  });

  it("enforces the 95s window and tier ladder on guest answers", async () => {
    const client = useClient();
    const ip = uniqueIp();

    const token = signGuestBlitzRunToken({
      v: 1,
      issuedIds: [101, 201],
      answeredIds: [],
      startedAtMs: Date.now(),
      score: 0,
      combo: 0,
      maxCombo: 0,
      correct: 0,
      wrong: 0,
    });

    client.enqueue("blitz_questions", {
      data: { id: 201, tier: 2, answer: "قطار" },
      error: null,
    });
    const tierMismatch = await blitzGuestAnswer(
      post(
        "/api/games/speed-blitz/guest/answer",
        { guest_token: token, question_id: 201, answer: "قطار" },
        ip,
      ),
    );
    expect(tierMismatch.status).toBe(409);
    expect(gameErrorResponseSchema.parse(await tierMismatch.json()).error.code).toBe(
      "TIER_MISMATCH",
    );

    // Advance past 95 seconds.
    vi.advanceTimersByTime(96_000);
    const expired = await blitzGuestAnswer(
      post(
        "/api/games/speed-blitz/guest/answer",
        { guest_token: token, question_id: 101, answer: "8" },
        ip,
      ),
    );
    expect(expired.status).toBe(410);
    expect(gameErrorResponseSchema.parse(await expired.json()).error.code).toBe(
      "WINDOW_CLOSED",
    );
  });

  it("rate limits guest start requests per IP", async () => {
    const client = useClient();
    const ip = uniqueIp();
    client.rpc.mockResolvedValue({ data: [], error: null });

    for (let attempt = 0; attempt < BLITZ_GUEST_START_LIMIT; attempt += 1) {
      await blitzGuestStart(post("/api/games/speed-blitz/guest/start", undefined, ip));
    }

    const blocked = await blitzGuestStart(
      post("/api/games/speed-blitz/guest/start", undefined, ip),
    );
    expect(blocked.status).toBe(429);
    expect(gameErrorResponseSchema.parse(await blocked.json()).error.code).toBe(
      "RATE_LIMITED",
    );
  });

  it("signs guest tokens with MADARIK_GAME_SIGNING_SECRET independently of BETTER_AUTH_SECRET", async () => {
    vi.stubEnv("MADARIK_GAME_SIGNING_SECRET", "game-signing-secret-0123456789abcdef01");
    const client = useClient();
    const ip = uniqueIp();

    const { verifyGuestBlitzRunToken } =
      await import("@/lib/api/speed-blitz-guest-token");
    const token = signGuestBlitzRunToken({
      v: 1,
      issuedIds: [201],
      answeredIds: [],
      startedAtMs: Date.now(),
      score: 6,
      combo: 3,
      maxCombo: 3,
      correct: 3,
      wrong: 0,
    });

    // Rotating BETTER_AUTH_SECRET leaves the guest token valid.
    vi.stubEnv("BETTER_AUTH_SECRET", "rotated-auth-secret-fedcba987654321000");
    expect(verifyGuestBlitzRunToken(token)).not.toBeNull();

    client.enqueue("blitz_questions", {
      data: { id: 201, tier: 2, answer: "قطار" },
      error: null,
    });

    const response = await blitzGuestAnswer(
      post(
        "/api/games/speed-blitz/guest/answer",
        { guest_token: token, question_id: 201, answer: "قطار" },
        ip,
      ),
    );
    expect(response.status).toBe(200);
  });
});
