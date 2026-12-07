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

import {
  GET as logicNext,
  LOGIC_GUEST_RATE_LIMIT_MAX_REQUESTS,
} from "@/app/api/games/logic/next/route";
import { POST as logicSubmit } from "@/app/api/games/logic/submit/route";
import { gameErrorResponseSchema } from "@/lib/api/game-errors";
import { logicNextResponseSchema } from "@/lib/api/logic";
import {
  createSupabaseClientMock,
  type SupabaseClientMock,
} from "@/lib/testing/supabase-mock";

const SAMPLE_3X3_PAYLOAD = {
  title: "رحلات العطلة",
  categories: [
    { label: "المسافرون", items: ["خالد", "طارق", "ماجد"] },
    { label: "المدينة", items: ["أبها", "العُلا", "جدة"] },
    { label: "الوسيلة", items: ["القطار", "السيارة", "الطائرة"] },
  ],
  clues: [
    {
      text: "سافر ماجد بالسيارة.",
      relation: { kind: "is", category: 2, item: 1, primary: 2 },
    },
    {
      text: "استقلّ المسافر إلى جدة القطار.",
      relation: {
        kind: "together",
        categoryA: 1,
        itemA: 2,
        categoryB: 2,
        itemB: 0,
      },
    },
    {
      text: "لم يسافر طارق إلى العُلا.",
      relation: { kind: "isNot", category: 1, item: 1, primary: 1 },
    },
  ],
};

const SAMPLE_4X4_PAYLOAD = {
  title: "عشاء المأكولات",
  categories: [
    { label: "الضيوف", items: ["ياسر", "عادل", "سامي", "مازن"] },
    { label: "الطبق", items: ["الكبسة", "المندي", "المسقعة", "المقلوبة"] },
    { label: "الحلوى", items: ["الكنافة", "البقلاوة", "القطايف", "المعمول"] },
    { label: "المقعد", items: ["الأول", "الثاني", "الثالث", "الرابع"] },
  ],
  clues: [
    {
      text: "طلب ياسر طبق المسقعة.",
      relation: { kind: "is", category: 1, item: 2, primary: 0 },
    },
    {
      text: "جلس عادل في المقعد الأول.",
      relation: { kind: "is", category: 3, item: 0, primary: 1 },
    },
    {
      text: "تناول مازن حلوى البقلاوة.",
      relation: { kind: "is", category: 2, item: 1, primary: 3 },
    },
    {
      text: "لم يجلس ياسر في المقعد الرابع.",
      relation: { kind: "isNot", category: 3, item: 3, primary: 0 },
    },
  ],
};

const SUMMARY = {
  result_id: 4,
  base_xp: 90,
  xp_awarded: 90,
  total_xp: 90,
  streak: { current: 1, best: 1 },
  new_milestones: [],
  challenge_credited: false,
  new_achievements: ["first_result"],
};

let nextGuestIpOctet = 1;
function guestIp(): string {
  const ip = `203.0.113.${nextGuestIpOctet}`;
  nextGuestIpOctet += 1;
  return ip;
}

function get(path: string, ip?: string): Request {
  return new Request(`http://localhost${path}`, {
    headers: ip === undefined ? undefined : { "x-forwarded-for": ip },
  });
}

function submit(body: unknown): Request {
  return new Request("http://localhost/api/games/logic/submit", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function useClient(): SupabaseClientMock {
  const mock = createSupabaseClientMock();
  mocks.createSupabaseServiceRoleClient.mockReturnValue(mock.client);
  return mock;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-27T12:00:00.000Z"));
  mocks.connection.mockResolvedValue(undefined);
  mocks.getSession.mockResolvedValue({ user: { id: "user-1" } });
  mocks.requireUser.mockResolvedValue({ user: { id: "user-1" } });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("GET /api/games/logic/next", () => {
  it("serves approved puzzles to guests without solutions using lightweight catalog + single row", async () => {
    mocks.getSession.mockResolvedValue(null);
    const client = useClient();
    const fromSpy = vi.spyOn(client.client, "from");
    client.rpc.mockResolvedValue({
      data: [{ id: 3, size: 3, title: SAMPLE_3X3_PAYLOAD.title, solved: false }],
      error: null,
    });
    client.enqueue("logic_puzzles", {
      data: { id: 3, size: 3, payload: SAMPLE_3X3_PAYLOAD },
      error: null,
    });

    const response = await logicNext(get("/api/games/logic/next", guestIp()));

    expect(response.status).toBe(200);
    const body = logicNextResponseSchema.parse(await response.json());
    expect(body.repeat).toBe(false);
    expect(body.puzzle).toEqual({ id: 3, size: 3, payload: SAMPLE_3X3_PAYLOAD });
    expect(body.catalog).toEqual([
      { id: 3, size: 3, title: "رحلات العطلة", solved: false },
    ]);
    expect(JSON.stringify(body)).not.toContain("solution");

    expect(client.rpc).toHaveBeenCalledTimes(1);
    expect(client.rpc).toHaveBeenCalledWith("get_logic_catalog", {
      p_user_id: null,
    });
    expect(fromSpy).toHaveBeenCalledTimes(1);
    expect(fromSpy).toHaveBeenCalledWith("logic_puzzles");
    const query = fromSpy.mock.results[0]?.value as {
      select: ReturnType<typeof vi.fn>;
      eq: ReturnType<typeof vi.fn>;
      maybeSingle: ReturnType<typeof vi.fn>;
    };
    expect(query.select).toHaveBeenCalledWith("id, size, payload");
    expect(query.eq).toHaveBeenCalledWith("id", 3);
    expect(query.eq).toHaveBeenCalledWith("status", "approved");
    expect(query.maybeSingle).toHaveBeenCalledTimes(1);
  });

  it("rate-limits excessive guest puzzle fetches by IP", async () => {
    mocks.getSession.mockResolvedValue(null);
    const ip = guestIp();
    const client = useClient();
    client.rpc.mockResolvedValue({
      data: [{ id: 3, size: 3, title: SAMPLE_3X3_PAYLOAD.title, solved: false }],
      error: null,
    });

    for (let count = 0; count < LOGIC_GUEST_RATE_LIMIT_MAX_REQUESTS; count += 1) {
      client.enqueue("logic_puzzles", {
        data: { id: 3, size: 3, payload: SAMPLE_3X3_PAYLOAD },
        error: null,
      });
      const ok = await logicNext(get("/api/games/logic/next", ip));
      expect(ok.status).toBe(200);
    }

    const limited = await logicNext(get("/api/games/logic/next", ip));
    expect(limited.status).toBe(429);
    expect(gameErrorResponseSchema.parse(await limited.json()).error.code).toBe(
      "RATE_LIMITED",
    );
  });

  it("rejects an unsupported size or invalid id before touching the database", async () => {
    const badSize = await logicNext(get("/api/games/logic/next?size=5"));
    expect(badSize.status).toBe(400);

    const badId = await logicNext(get("/api/games/logic/next?id=abc"));
    expect(badId.status).toBe(400);

    expect(mocks.createSupabaseServiceRoleClient).not.toHaveBeenCalled();
  });

  it("serves an unsolved approved puzzle without its solution and sorts the RPC catalog", async () => {
    const client = useClient();
    const fromSpy = vi.spyOn(client.client, "from");
    client.rpc.mockResolvedValue({
      data: [
        { id: 2, size: 4, title: SAMPLE_4X4_PAYLOAD.title, solved: false },
        { id: 1, size: 3, title: SAMPLE_3X3_PAYLOAD.title, solved: true },
      ],
      error: null,
    });
    client.enqueue("logic_puzzles", {
      data: { id: 2, size: 4, payload: SAMPLE_4X4_PAYLOAD },
      error: null,
    });

    const response = await logicNext(get("/api/games/logic/next"));

    expect(response.status).toBe(200);
    const body = logicNextResponseSchema.parse(await response.json());
    expect(body.repeat).toBe(false);
    expect(body.puzzle).toEqual({ id: 2, size: 4, payload: SAMPLE_4X4_PAYLOAD });
    expect(body.catalog).toEqual([
      { id: 1, size: 3, title: "رحلات العطلة", solved: true },
      { id: 2, size: 4, title: "عشاء المأكولات", solved: false },
    ]);
    expect(JSON.stringify(body)).not.toContain("solution");

    expect(client.rpc).toHaveBeenCalledWith("get_logic_catalog", {
      p_user_id: "user-1",
    });
    expect(fromSpy).toHaveBeenCalledTimes(1);
    expect(fromSpy).toHaveBeenCalledWith("logic_puzzles");
    const query = fromSpy.mock.results[0]?.value as {
      eq: ReturnType<typeof vi.fn>;
    };
    expect(query.eq).toHaveBeenCalledWith("id", 2);
  });

  it("serves a requested puzzle by id and marks repeat when already solved", async () => {
    const client = useClient();
    client.rpc.mockResolvedValue({
      data: [
        { id: 1, size: 3, title: SAMPLE_3X3_PAYLOAD.title, solved: true },
        { id: 2, size: 4, title: SAMPLE_4X4_PAYLOAD.title, solved: false },
      ],
      error: null,
    });
    client.enqueue("logic_puzzles", {
      data: { id: 1, size: 3, payload: SAMPLE_3X3_PAYLOAD },
      error: null,
    });

    const response = await logicNext(get("/api/games/logic/next?id=1"));

    expect(response.status).toBe(200);
    const body = logicNextResponseSchema.parse(await response.json());
    expect(body.puzzle.id).toBe(1);
    expect(body.repeat).toBe(true);
  });

  it("rejects an unknown id or id/size mismatch with INVALID_PAYLOAD", async () => {
    const client = useClient();
    client.rpc.mockResolvedValueOnce({
      data: [{ id: 1, size: 3, title: SAMPLE_3X3_PAYLOAD.title, solved: false }],
      error: null,
    });
    client.enqueue("logic_puzzles", { data: null, error: null });

    const missing = await logicNext(get("/api/games/logic/next?id=999"));
    expect(missing.status).toBe(400);
    expect(gameErrorResponseSchema.parse(await missing.json()).error.code).toBe(
      "INVALID_PAYLOAD",
    );

    client.rpc.mockResolvedValueOnce({
      data: [{ id: 1, size: 3, title: SAMPLE_3X3_PAYLOAD.title, solved: false }],
      error: null,
    });
    client.enqueue("logic_puzzles", {
      data: { id: 1, size: 3, payload: SAMPLE_3X3_PAYLOAD },
      error: null,
    });

    const mismatch = await logicNext(get("/api/games/logic/next?size=4&id=1"));
    expect(mismatch.status).toBe(400);
    expect(gameErrorResponseSchema.parse(await mismatch.json()).error.code).toBe(
      "INVALID_PAYLOAD",
    );
  });

  it("allows replaying solved puzzles when all puzzles in the requested size are solved", async () => {
    const client = useClient();
    client.rpc.mockResolvedValue({
      data: [
        { id: 1, size: 3, title: SAMPLE_3X3_PAYLOAD.title, solved: true },
        { id: 2, size: 4, title: SAMPLE_4X4_PAYLOAD.title, solved: false },
      ],
      error: null,
    });
    client.enqueue("logic_puzzles", {
      data: { id: 1, size: 3, payload: SAMPLE_3X3_PAYLOAD },
      error: null,
    });

    const response = await logicNext(get("/api/games/logic/next?size=3"));

    expect(response.status).toBe(200);
    const body = logicNextResponseSchema.parse(await response.json());
    expect(body.puzzle.id).toBe(1);
    expect(body.repeat).toBe(true);
  });

  it("reports an exhausted bank, RPC failure, or missing selected puzzle honestly", async () => {
    const client = useClient();
    const fromSpy = vi.spyOn(client.client, "from");

    client.rpc.mockResolvedValueOnce({ data: [], error: null });
    const empty = await logicNext(get("/api/games/logic/next?size=3"));
    expect(empty.status).toBe(502);
    expect(gameErrorResponseSchema.parse(await empty.json()).error.code).toBe(
      "PUZZLE_UNAVAILABLE",
    );
    expect(fromSpy).not.toHaveBeenCalled();

    client.rpc.mockResolvedValueOnce({
      data: null,
      error: { message: "rpc unavailable" },
    });
    const rpcErr = await logicNext(get("/api/games/logic/next"));
    expect(rpcErr.status).toBe(502);
    expect(gameErrorResponseSchema.parse(await rpcErr.json()).error.code).toBe(
      "PUZZLE_UNAVAILABLE",
    );

    client.rpc.mockResolvedValueOnce({
      data: [{ id: 1, size: 3, title: SAMPLE_3X3_PAYLOAD.title, solved: false }],
      error: null,
    });
    client.enqueue("logic_puzzles", { data: null, error: null });
    const missingSelected = await logicNext(get("/api/games/logic/next?size=3"));
    expect(missingSelected.status).toBe(502);
    expect(gameErrorResponseSchema.parse(await missingSelected.json()).error.code).toBe(
      "PUZZLE_UNAVAILABLE",
    );
  });
});

describe("POST /api/games/logic/submit", () => {
  it("answers guests with a typed 401", async () => {
    mocks.requireUser.mockRejectedValue(new mocks.UnauthorizedError());

    const response = await logicSubmit(
      submit({
        puzzle_id: 2,
        mapping: [
          [0, 1, 2],
          [0, 1, 2],
        ],
      }),
    );

    expect(response.status).toBe(401);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "UNAUTHORIZED",
    );
    expect(mocks.createSupabaseServiceRoleClient).not.toHaveBeenCalled();
  });

  it("rejects a mapping that differs from the stored solution", async () => {
    const client = useClient();
    client.enqueue("logic_puzzles", {
      data: { size: 3, solution: { علي: "أحمر", سارة: "أزرق" } },
      error: null,
    });

    const response = await logicSubmit(
      submit({
        puzzle_id: 2,
        mapping: { علي: "أزرق", سارة: "أحمر" },
      }),
    );

    expect(response.status).toBe(400);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "SOLUTION_MISMATCH",
    );
    expect(client.rpc).not.toHaveBeenCalled();
  });

  it("records the solve when the mapping equals the stored solution", async () => {
    const client = useClient();
    const fromSpy = vi.spyOn(client.client, "from");
    client.enqueue("logic_puzzles", {
      data: { size: 3, solution: { علي: "أحمر", سارة: "أزرق" } },
      error: null,
    });
    client.rpc.mockResolvedValue({ data: SUMMARY, error: null });

    const response = await logicSubmit(
      submit({
        puzzle_id: 2,
        mapping: { سارة: "أزرق", علي: "أحمر" },
      }),
    );

    expect(response.status).toBe(200);
    const query = fromSpy.mock.results[0]?.value as {
      eq: ReturnType<typeof vi.fn>;
    };
    expect(query.eq).toHaveBeenCalledWith("id", 2);
    expect(query.eq).toHaveBeenCalledWith("status", "approved");
    expect(client.rpc).toHaveBeenCalledWith("record_game_result", {
      p_user: "user-1",
      p_game: "logic_grid",
      p_platform_day: "2026-11-27",
      p_mode: "3",
      p_payload: { puzzle_id: 2 },
      p_score: 0,
    });
  });

  it("rejects draft or unapproved logic puzzles with INVALID_RESULT", async () => {
    const client = useClient();
    const fromSpy = vi.spyOn(client.client, "from");
    client.enqueue("logic_puzzles", {
      data: null,
      error: null,
    });

    const response = await logicSubmit(
      submit({
        puzzle_id: 77,
        mapping: { علي: "أحمر", سارة: "أزرق" },
      }),
    );

    expect(response.status).toBe(400);
    expect(gameErrorResponseSchema.parse(await response.json()).error.code).toBe(
      "INVALID_RESULT",
    );
    const query = fromSpy.mock.results[0]?.value as {
      eq: ReturnType<typeof vi.fn>;
    };
    expect(query.eq).toHaveBeenCalledWith("status", "approved");
    expect(client.rpc).not.toHaveBeenCalled();
  });
});
