import { describe, expect, it, vi } from "vitest";

import {
  fetchNBackState,
  formatRemainingNBackSessionsPhrase,
  getNBackStateFetchMessage,
  isRetryableNBackStateFetchErrorCode,
  NBackStateFetchError,
} from "./fetch-nback-state";

const VALID_STATE = {
  unlockedLevel: 2,
  qualifyingTwoBackSessions: 1,
  sessionsRemainingToPromote: 2,
  plays: 3,
  bestScore: 82,
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("fetchNBackState", () => {
  it("parses a valid N-Back state payload", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(VALID_STATE));

    const result = await fetchNBackState({ fetchImplementation: fetchMock });

    expect(fetchMock).toHaveBeenCalledWith("/api/games/n-back/state");
    expect(result).toEqual(VALID_STATE);
  });

  it("maps 401 UNAUTHORIZED, network errors, and invalid payloads cleanly", async () => {
    await expect(
      fetchNBackState({
        fetchImplementation: vi
          .fn()
          .mockResolvedValue(
            jsonResponse(
              { error: { code: "UNAUTHORIZED", message: "مطلوب تسجيل الدخول" } },
              401,
            ),
          ),
      }),
    ).rejects.toMatchObject({
      name: "NBackStateFetchError",
      code: "UNAUTHORIZED",
    });

    await expect(
      fetchNBackState({
        fetchImplementation: vi.fn().mockRejectedValue(new TypeError("offline")),
      }),
    ).rejects.toMatchObject({ code: "NETWORK_ERROR" });

    await expect(
      fetchNBackState({
        fetchImplementation: vi.fn().mockResolvedValue(
          jsonResponse({
            ...VALID_STATE,
            unlockedLevel: 4,
          }),
        ),
      }),
    ).rejects.toBeInstanceOf(NBackStateFetchError);
  });

  it("marks only transient errors as retryable and formats Arabic session counts", () => {
    expect(isRetryableNBackStateFetchErrorCode("NETWORK_ERROR")).toBe(true);
    expect(isRetryableNBackStateFetchErrorCode("INTERNAL_ERROR")).toBe(true);
    expect(isRetryableNBackStateFetchErrorCode("UNAUTHORIZED")).toBe(false);
    expect(getNBackStateFetchMessage("UNAUTHORIZED")).toContain("سجّل الدخول");
    expect(formatRemainingNBackSessionsPhrase(1)).toBe("جلسة واحدة");
    expect(formatRemainingNBackSessionsPhrase(2)).toBe("جلستان");
    expect(formatRemainingNBackSessionsPhrase(3)).toBe("3 جلسات");
  });
});
