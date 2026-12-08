import { describe, expect, it } from "vitest";

import {
  createGameErrorResponse,
  gameErrorResponseSchema,
  resolveRpcErrorCode,
} from "@/lib/api/game-errors";

const ARABIC_PATTERN = /[\u0600-\u06FF]/;

describe("resolveRpcErrorCode", () => {
  it.each([
    ["INVALID_RESULT: bad result", "INVALID_RESULT"],
    ["INVALID_PAYLOAD: bad payload", "INVALID_PAYLOAD"],
    ["ADAPTIVE_LOCKED: 9x9 is locked", "ADAPTIVE_LOCKED"],
    ["SUDOKU_ALREADY_SUBMITTED: already submitted", "SUDOKU_ALREADY_SUBMITTED"],
    ["DAILY_RESULT_EXISTS: already recorded", "DAILY_RESULT_EXISTS"],
    ["ACTIVE_RUN_EXISTS: run already open", "ACTIVE_RUN_EXISTS"],
    ["RUN_NOT_FOUND: no run", "RUN_NOT_FOUND"],
    ["RUN_NOT_OPEN: closed", "RUN_NOT_OPEN"],
    ["WINDOW_CLOSED: too late", "WINDOW_CLOSED"],
    ["QUESTION_NOT_ISSUED: unknown", "QUESTION_NOT_ISSUED"],
    ["ALREADY_ANSWERED: twice", "ALREADY_ANSWERED"],
    ["TIER_MISMATCH: wrong tier", "TIER_MISMATCH"],
  ] as const)("maps %s", (message, code) => {
    expect(resolveRpcErrorCode(message)).toBe(code);
  });

  it("degrades unknown database failures to INTERNAL_ERROR", () => {
    expect(resolveRpcErrorCode("connection refused")).toBe("INTERNAL_ERROR");
    expect(resolveRpcErrorCode("")).toBe("INTERNAL_ERROR");
  });
});

describe("createGameErrorResponse", () => {
  it.each([
    ["UNAUTHORIZED", 401],
    ["INVALID_PAYLOAD", 400],
    ["INVALID_RESULT", 400],
    ["QUESTION_NOT_ISSUED", 400],
    ["SOLUTION_MISMATCH", 400],
    ["SUDOKU_ALREADY_SUBMITTED", 409],
    ["ADAPTIVE_LOCKED", 403],
    ["DAILY_RUN_LIMIT", 403],
    ["DAILY_RESULT_EXISTS", 409],
    ["ACTIVE_RUN_EXISTS", 409],
    ["RUN_NOT_OPEN", 409],
    ["ALREADY_ANSWERED", 409],
    ["TIER_MISMATCH", 409],
    ["RUN_NOT_FOUND", 404],
    ["WINDOW_CLOSED", 410],
    ["RATE_LIMITED", 429],
    ["CLAIM_EXPIRED", 410],
    ["CLAIM_ALREADY_USED", 409],
    ["PUZZLE_UNAVAILABLE", 502],
    ["INTERNAL_ERROR", 500],
  ] as const)("maps %s to its status", (code, status) => {
    const response = createGameErrorResponse(code);

    expect(response.status).toBe(status);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("always answers with the typed Arabic body", async () => {
    const response = createGameErrorResponse("UNAUTHORIZED");
    const body = gameErrorResponseSchema.parse(await response.json());

    expect(body.error.code).toBe("UNAUTHORIZED");
    expect(body.error.message).toMatch(ARABIC_PATTERN);
  });

  it("attaches numeric details only when provided", async () => {
    const withDetails = await createGameErrorResponse("ADAPTIVE_LOCKED", {
      remainingToNext: 2,
    }).json();
    const withoutDetails = await createGameErrorResponse("ADAPTIVE_LOCKED").json();

    expect(withDetails).toEqual({
      error: {
        code: "ADAPTIVE_LOCKED",
        message: expect.stringMatching(ARABIC_PATTERN),
        details: { remainingToNext: 2 },
      },
    });
    expect(withoutDetails).not.toHaveProperty("error.details");
  });
});
