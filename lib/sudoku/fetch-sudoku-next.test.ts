import { describe, expect, it, vi } from "vitest";

import {
  fetchSudokuNext,
  getSudokuFetchMessage,
  isRetryableSudokuFetchErrorCode,
  isStaleSudokuChallengeErrorCode,
  SudokuFetchError,
} from "./fetch-sudoku-next";

const VALID_4X4_RESPONSE = {
  puzzle: {
    challenge_token: "token-4x4",
    size: 4,
    payload: { givens: [1, 0, 3, 0, 0, 4, 0, 2, 2, 0, 4, 0, 0, 3, 0, 1] },
  },
  repeat: false,
  unlocks: {
    unlocked: { "4": true, "6": false, "9": false },
    solves: { "4": 1, "6": 0, "9": 0 },
    remainingToNext: 2,
  },
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("fetchSudokuNext", () => {
  it("parses a valid puzzle response and forwards the size query", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(VALID_4X4_RESPONSE));

    const result = await fetchSudokuNext(4, { fetchImplementation: fetchMock });

    expect(fetchMock).toHaveBeenCalledWith("/api/games/sudoku/next?size=4");
    expect(result).toEqual(VALID_4X4_RESPONSE);
  });

  it("preserves remainingToNext on ADAPTIVE_LOCKED", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(
        {
          error: {
            code: "ADAPTIVE_LOCKED",
            message: "مقفل",
            details: { remainingToNext: 2 },
          },
        },
        403,
      ),
    );

    await expect(
      fetchSudokuNext(6, { fetchImplementation: fetchMock }),
    ).rejects.toMatchObject({
      name: "SudokuFetchError",
      code: "ADAPTIVE_LOCKED",
      remainingToNext: 2,
    });

    expect(getSudokuFetchMessage("ADAPTIVE_LOCKED", 2)).toContain("حلّان");
    expect(getSudokuFetchMessage("ADAPTIVE_LOCKED", 1)).toContain("حلّ واحد");
    expect(getSudokuFetchMessage("ADAPTIVE_LOCKED", 3)).toContain("3 حلول");
  });

  it("maps PUZZLE_UNAVAILABLE, RATE_LIMITED, network errors, and invalid payloads", async () => {
    await expect(
      fetchSudokuNext(4, {
        fetchImplementation: vi
          .fn()
          .mockResolvedValue(
            jsonResponse(
              { error: { code: "PUZZLE_UNAVAILABLE", message: "لا يوجد" } },
              502,
            ),
          ),
      }),
    ).rejects.toMatchObject({ code: "PUZZLE_UNAVAILABLE" });

    await expect(
      fetchSudokuNext(4, {
        fetchImplementation: vi
          .fn()
          .mockResolvedValue(
            jsonResponse({ error: { code: "RATE_LIMITED", message: "حد" } }, 429),
          ),
      }),
    ).rejects.toMatchObject({ code: "RATE_LIMITED" });

    await expect(
      fetchSudokuNext(4, {
        fetchImplementation: vi.fn().mockRejectedValue(new TypeError("offline")),
      }),
    ).rejects.toMatchObject({ code: "NETWORK_ERROR" });

    await expect(
      fetchSudokuNext(4, {
        fetchImplementation: vi.fn().mockResolvedValue(
          jsonResponse({
            ...VALID_4X4_RESPONSE,
            puzzle: {
              challenge_token: "token-4x4",
              size: 4,
              payload: { givens: [1, 2] },
            },
          }),
        ),
      }),
    ).rejects.toBeInstanceOf(SudokuFetchError);
  });

  it("marks only transient failures as retryable", () => {
    expect(isRetryableSudokuFetchErrorCode("NETWORK_ERROR")).toBe(true);
    expect(isRetryableSudokuFetchErrorCode("INTERNAL_ERROR")).toBe(true);
    expect(isRetryableSudokuFetchErrorCode("ADAPTIVE_LOCKED")).toBe(false);
    expect(isRetryableSudokuFetchErrorCode("PUZZLE_UNAVAILABLE")).toBe(false);
    expect(isRetryableSudokuFetchErrorCode("RATE_LIMITED")).toBe(false);
    expect(isRetryableSudokuFetchErrorCode("INVALID_PAYLOAD")).toBe(false);
  });

  it("classifies spent or expired challenge-token submit errors as stale", () => {
    expect(isStaleSudokuChallengeErrorCode("SUDOKU_ALREADY_SUBMITTED")).toBe(true);
    expect(isStaleSudokuChallengeErrorCode("INVALID_PAYLOAD")).toBe(true);
    expect(isStaleSudokuChallengeErrorCode("NETWORK_ERROR")).toBe(false);
    expect(isStaleSudokuChallengeErrorCode("RATE_LIMITED")).toBe(false);
    expect(isStaleSudokuChallengeErrorCode("INTERNAL_ERROR")).toBe(false);
    expect(isStaleSudokuChallengeErrorCode("SOLUTION_MISMATCH")).toBe(false);
  });

  it("rejects payloads missing a valid challenge_token and forwards distinct tokens across rounds", async () => {
    await expect(
      fetchSudokuNext(4, {
        fetchImplementation: vi.fn().mockResolvedValue(
          jsonResponse({
            ...VALID_4X4_RESPONSE,
            puzzle: {
              size: 4,
              payload: VALID_4X4_RESPONSE.puzzle.payload,
            },
          }),
        ),
      }),
    ).rejects.toBeInstanceOf(SudokuFetchError);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(VALID_4X4_RESPONSE))
      .mockResolvedValueOnce(
        jsonResponse({
          ...VALID_4X4_RESPONSE,
          puzzle: {
            ...VALID_4X4_RESPONSE.puzzle,
            challenge_token: "token-4x4-round-2",
          },
        }),
      );

    const first = await fetchSudokuNext(4, { fetchImplementation: fetchMock });
    const second = await fetchSudokuNext(4, { fetchImplementation: fetchMock });
    expect(first.puzzle.challenge_token).toBe("token-4x4");
    expect(second.puzzle.challenge_token).toBe("token-4x4-round-2");
  });
});
