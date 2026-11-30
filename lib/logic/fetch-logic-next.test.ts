import { describe, expect, it, vi } from "vitest";

import {
  fetchLogicNext,
  getLogicFetchMessage,
  isRetryableLogicFetchErrorCode,
  LogicFetchError,
} from "./fetch-logic-next";

const VALID_RESPONSE = {
  puzzle: {
    id: 3,
    size: 3,
    payload: {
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
    },
  },
  repeat: false,
  catalog: [{ id: 3, size: 3, title: "رحلات العطلة", solved: false }],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("fetchLogicNext", () => {
  it("builds the request query cleanly and validates the response", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(VALID_RESPONSE));

    const first = await fetchLogicNext({}, { fetchImplementation: fetchMock });
    expect(fetchMock).toHaveBeenCalledWith("/api/games/logic/next");
    expect(first).toEqual(VALID_RESPONSE);

    await fetchLogicNext(
      { size: 4, puzzleId: 9 },
      { fetchImplementation: vi.fn().mockResolvedValue(jsonResponse(VALID_RESPONSE)) },
    );

    const scopedFetch = vi.fn().mockResolvedValue(jsonResponse(VALID_RESPONSE));
    await fetchLogicNext(
      { size: 3, puzzleId: 3 },
      { fetchImplementation: scopedFetch },
    );
    expect(scopedFetch).toHaveBeenCalledWith("/api/games/logic/next?size=3&id=3");
  });

  it("maps error responses, network failures, and malformed payloads", async () => {
    await expect(
      fetchLogicNext(
        {},
        {
          fetchImplementation: vi
            .fn()
            .mockResolvedValue(
              jsonResponse(
                { error: { code: "PUZZLE_UNAVAILABLE", message: "لا يوجد" } },
                502,
              ),
            ),
        },
      ),
    ).rejects.toMatchObject({ code: "PUZZLE_UNAVAILABLE" });

    await expect(
      fetchLogicNext(
        {},
        {
          fetchImplementation: vi
            .fn()
            .mockResolvedValue(
              jsonResponse({ error: { code: "RATE_LIMITED", message: "حد" } }, 429),
            ),
        },
      ),
    ).rejects.toMatchObject({ code: "RATE_LIMITED" });

    await expect(
      fetchLogicNext(
        {},
        {
          fetchImplementation: vi.fn().mockRejectedValue(new TypeError("offline")),
        },
      ),
    ).rejects.toMatchObject({ code: "NETWORK_ERROR" });

    await expect(
      fetchLogicNext(
        {},
        {
          fetchImplementation: vi.fn().mockResolvedValue(
            jsonResponse({
              ...VALID_RESPONSE,
              puzzle: { ...VALID_RESPONSE.puzzle, solution: [[0, 1, 2]] },
            }),
          ),
        },
      ),
    ).rejects.toBeInstanceOf(LogicFetchError);

    expect(getLogicFetchMessage("PUZZLE_UNAVAILABLE")).toContain("لا توجد ألغاز");
  });

  it("marks only transient failures as retryable", () => {
    expect(isRetryableLogicFetchErrorCode("NETWORK_ERROR")).toBe(true);
    expect(isRetryableLogicFetchErrorCode("INTERNAL_ERROR")).toBe(true);
    expect(isRetryableLogicFetchErrorCode("PUZZLE_UNAVAILABLE")).toBe(false);
    expect(isRetryableLogicFetchErrorCode("RATE_LIMITED")).toBe(false);
    expect(isRetryableLogicFetchErrorCode("INVALID_PAYLOAD")).toBe(false);
  });
});
