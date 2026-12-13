import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class UnauthorizedError extends Error {}
  return {
    connection: vi.fn(),
    getSession: vi.fn(),
    requireUser: vi.fn(),
    UnauthorizedError,
    createSupabaseServiceRoleClient: vi.fn(),
  };
});

vi.mock("next/server", () => ({
  connection: mocks.connection,
}));

vi.mock("@/lib/auth-session", () => ({
  getSession: mocks.getSession,
  requireUser: mocks.requireUser,
  UnauthorizedError: mocks.UnauthorizedError,
}));

vi.mock("@/lib/supabase.server", () => ({
  createSupabaseReadClient: vi.fn(),
  createSupabaseServiceRoleClient: mocks.createSupabaseServiceRoleClient,
}));

import { POST as createChallenge } from "@/app/api/challenges/route";
import { GET as getChallenge } from "@/app/api/challenges/[code]/route";
import { POST as verifyChallenge } from "@/app/api/challenges/[code]/verify/route";
import { POST as blitzGuestStart } from "@/app/api/games/speed-blitz/guest/start/route";
import {
  createFriendChallengeResponseSchema,
  loadedFriendChallengeSchema,
} from "@/lib/api/friend-challenges-schemas";
import { gameErrorResponseSchema } from "@/lib/api/game-errors";
import { clearDistributedRateLimitFallbacksForTests } from "@/lib/api/ip-rate-limit";
import { createSudokuChallengeToken } from "@/lib/api/sudoku-challenge-token";
import { deriveSudokuSeedFromNonce, generateSeededSudoku } from "@/lib/api/sudoku-seed";
import { signGuestBlitzRunToken } from "@/lib/api/speed-blitz-guest-token";
import { createTestPuzzle } from "@/lib/game/test-fixtures";
import { stubValidServerEnv } from "@/lib/testing/server-env";
import { createSupabaseClientMock } from "@/lib/testing/supabase-mock";

const PUZZLE_UUID = "11111111-1111-4111-8111-111111111111";
const NONCE_UUID = "22222222-2222-4222-8222-222222222222";
const BLITZ_RUN_UUID = "33333333-3333-4333-8333-333333333333";

function post(path: string, body: unknown, ip = "198.51.100.1"): Request {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": ip,
    },
    body: JSON.stringify(body),
  });
}

function get(path: string, ip = "198.51.100.1"): Request {
  return new Request(`http://localhost${path}`, {
    headers: { "x-forwarded-for": ip },
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  clearDistributedRateLimitFallbacksForTests();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-09T12:00:00.000Z"));
  stubValidServerEnv();
  mocks.connection.mockResolvedValue(undefined);
  mocks.getSession.mockResolvedValue({ user: { id: "user-1" } });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("/api/challenges routes", () => {
  it("creates a Speed Blitz duel from a verified closed run and preserves question order", async () => {
    const mock = createSupabaseClientMock();
    mock.enqueue("blitz_runs", {
      data: {
        id: BLITZ_RUN_UUID,
        user_id: "user-1",
        status: "closed",
        score: 38,
        max_combo: 7,
        correct: 10,
        wrong: 1,
        question_ids: [101, 102, 103],
      },
      error: null,
    });
    mock.enqueue("profiles", { data: { display_name: "سالم" }, error: null });
    mock.rpc.mockImplementation(async (fn: string, args: Record<string, unknown>) => {
      if (fn === "create_friend_challenge") {
        return {
          data: { code: args.p_code, expires_at: args.p_expires_at },
          error: null,
        };
      }
      return { data: null, error: null };
    });
    mocks.createSupabaseServiceRoleClient.mockReturnValue(mock.client);

    const response = await createChallenge(
      post("/api/challenges", { game: "speed_blitz", run_id: BLITZ_RUN_UUID }),
    );
    expect(response.status).toBe(200);
    const parsed = createFriendChallengeResponseSchema.parse(await response.json());
    expect(parsed.game).toBe("speed_blitz");
    expect(parsed.shareText).toContain("سالم");
    expect(parsed.shareText).toContain("38 نقطة");
    expect(parsed.whatsappUrl).toMatch(/^https:\/\/wa\.me\/\?text=/);
    expect(parsed.xUrl).toMatch(/^https:\/\/x\.com\/intent\/tweet\?text=/);
  });

  it("creates and loads a deterministic Sudoku duel without leaking solution or seed", async () => {
    const seed = deriveSudokuSeedFromNonce(NONCE_UUID, 4);
    const generated = generateSeededSudoku(4, seed);
    const token = createSudokuChallengeToken({
      nonce: NONCE_UUID,
      userId: "user-1",
      size: 4,
      solution: generated.solution,
    });

    const createMock = createSupabaseClientMock();
    createMock.enqueue("profiles", { data: { display_name: "نورة" }, error: null });
    let capturedSeedRef = "";
    createMock.rpc.mockImplementation(
      async (fn: string, args: Record<string, unknown>) => {
        if (fn === "create_friend_challenge") {
          capturedSeedRef = String(args.p_seed_or_puzzle_id);
          return {
            data: { code: args.p_code, expires_at: args.p_expires_at },
            error: null,
          };
        }
        return { data: null, error: null };
      },
    );
    mocks.createSupabaseServiceRoleClient.mockReturnValue(createMock.client);

    const createRes = await createChallenge(
      post("/api/challenges", {
        game: "sudoku",
        challenge_token: token,
        solution: generated.solution,
        time_ms: 48_000,
      }),
    );
    expect(createRes.status).toBe(200);
    const created = createFriendChallengeResponseSchema.parse(await createRes.json());
    expect(capturedSeedRef).toBe(`4:${seed}`);

    // Now load as a guest friend via GET /api/challenges/[code]
    mocks.getSession.mockResolvedValue(null);
    const getMock = createSupabaseClientMock();
    getMock.rpc.mockResolvedValue({
      data: {
        code: created.code,
        game: "sudoku",
        seed_or_puzzle_id: capturedSeedRef,
        creator_display_name: "نورة",
        creator_score: 48_000,
        creator_metrics: { size: 4, timeMs: 48_000 },
        payload: {},
        created_at: "2026-12-09T12:00:00.000Z",
        expires_at: "2026-12-16T12:00:00.000Z",
        expired: false,
      },
      error: null,
    });
    mocks.createSupabaseServiceRoleClient.mockReturnValue(getMock.client);

    const loadRes = await getChallenge(get(`/api/challenges/${created.code}`), {
      params: Promise.resolve({ code: created.code }),
    });
    expect(loadRes.status).toBe(200);
    const raw = await loadRes.json();
    expect(JSON.stringify(raw)).not.toContain(seed);
    expect(JSON.stringify(raw)).not.toContain('"solution"');

    const loaded = loadedFriendChallengeSchema.parse(raw);
    expect(loaded.game).toBe("sudoku");
    if (loaded.game === "sudoku") {
      expect(loaded.puzzle.payload.givens).toEqual(generated.givens);
      expect(loaded.canRecordXp).toBe(false);

      // Verify solution via /api/challenges/[code]/verify
      const verifyRes = await verifyChallenge(
        post(`/api/challenges/${created.code}/verify`, {
          game: "sudoku",
          challenge_token: loaded.puzzle.challenge_token,
          solution: generated.solution,
        }),
        { params: Promise.resolve({ code: created.code }) },
      );
      expect(verifyRes.status).toBe(200);
      expect(await verifyRes.json()).toEqual({ valid: true });
    }
  });

  it("blocks creating a Word Connections duel from today's unpublished/daily puzzle", async () => {
    const mock = createSupabaseClientMock();
    mock.enqueue("puzzles", {
      data: {
        id: PUZZLE_UUID,
        usage: "daily",
        publish_date: "2026-12-09",
        payload: createTestPuzzle(),
      },
      error: null,
    });
    mocks.createSupabaseServiceRoleClient.mockReturnValue(mock.client);

    const res = await createChallenge(
      post("/api/challenges", {
        game: "word_connections",
        puzzle_id: PUZZLE_UUID,
        outcome: "win",
        mistakes: 1,
        time_ms: 90_000,
      }),
    );
    expect(res.status).toBe(502);
    expect(gameErrorResponseSchema.parse(await res.json()).error.code).toBe(
      "PUZZLE_UNAVAILABLE",
    );
  });

  it("returns 410 CHALLENGE_EXPIRED for expired duel links", async () => {
    const mock = createSupabaseClientMock();
    mock.rpc.mockResolvedValue({
      data: {
        code: "ab3k9m2p",
        game: "word_connections",
        seed_or_puzzle_id: PUZZLE_UUID,
        creator_display_name: "سالم",
        creator_score: 1,
        creator_metrics: { outcome: "win", mistakes: 0, timeMs: 65_000 },
        payload: {},
        created_at: "2026-12-01T12:00:00.000Z",
        expires_at: "2026-12-08T12:00:00.000Z",
        expired: true,
      },
      error: null,
    });
    mocks.createSupabaseServiceRoleClient.mockReturnValue(mock.client);

    const res = await getChallenge(get("/api/challenges/ab3k9m2p"), {
      params: Promise.resolve({ code: "ab3k9m2p" }),
    });
    expect(res.status).toBe(410);
    expect(gameErrorResponseSchema.parse(await res.json()).error.code).toBe(
      "CHALLENGE_EXPIRED",
    );
  });

  it("loads exact Speed Blitz duel questions for guest challengers", async () => {
    const mock = createSupabaseClientMock();
    mock.rpc.mockImplementation(async (fn: string) => {
      if (fn === "get_friend_challenge") {
        return {
          data: {
            code: "ab3k9m2p",
            game: "speed_blitz",
            seed_or_puzzle_id: BLITZ_RUN_UUID,
            creator_display_name: "سالم",
            creator_score: 30,
            creator_metrics: {
              score: 30,
              maxCombo: 5,
              accuracy: 85,
              correct: 9,
              wrong: 1,
            },
            payload: { question_ids: [11, 22, 33] },
            created_at: "2026-12-09T10:00:00.000Z",
            expires_at: "2026-12-16T10:00:00.000Z",
            expired: false,
          },
          error: null,
        };
      }
      if (fn === "get_blitz_questions_by_ids") {
        return {
          data: [
            {
              id: 11,
              tier: 1,
              payload: {
                type: "arithmetic",
                prompt: "2 + 3",
                options: ["4", "5", "6", "7"],
              },
            },
            {
              id: 22,
              tier: 2,
              payload: {
                type: "arithmetic",
                prompt: "7 × 3",
                options: ["18", "21", "24", "27"],
              },
            },
            {
              id: 33,
              tier: 3,
              payload: {
                type: "arithmetic",
                prompt: "12 × 12",
                options: ["124", "132", "144", "156"],
              },
            },
          ],
          error: null,
        };
      }
      return { data: null, error: null };
    });
    mocks.createSupabaseServiceRoleClient.mockReturnValue(mock.client);

    const guestRes = await blitzGuestStart(
      post("/api/games/speed-blitz/guest/start", { challengeCode: "ab3k9m2p" }),
    );
    expect(guestRes.status).toBe(200);
    const json = (await guestRes.json()) as {
      guest_token: string;
      questions: Array<{ id: number }>;
    };
    expect(json.questions.map((q) => q.id)).toEqual([11, 22, 33]);
    expect(typeof json.guest_token).toBe("string");

    // Verify guest token creator challenge works too
    const guestChallengeMock = createSupabaseClientMock();
    guestChallengeMock.rpc.mockImplementation(
      async (fn: string, args: Record<string, unknown>) => {
        if (fn === "create_friend_challenge") {
          return {
            data: { code: args.p_code, expires_at: args.p_expires_at },
            error: null,
          };
        }
        return { data: null, error: null };
      },
    );
    mocks.createSupabaseServiceRoleClient.mockReturnValue(guestChallengeMock.client);
    mocks.getSession.mockResolvedValue(null);

    const guestToken = signGuestBlitzRunToken({
      v: 1,
      nonce: NONCE_UUID,
      issuedIds: [11, 22, 33],
      answeredIds: [11, 22],
      startedAtMs: Date.now() - 30_000,
      score: 12,
      combo: 2,
      maxCombo: 2,
      correct: 2,
      wrong: 0,
    });
    const guestCreate = await createChallenge(
      post(
        "/api/challenges",
        { game: "speed_blitz", guest_token: guestToken },
        "198.51.100.99",
      ),
    );
    expect(guestCreate.status).toBe(200);
  });
});
