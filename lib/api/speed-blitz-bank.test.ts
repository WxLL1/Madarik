import { describe, expect, it } from "vitest";

import {
  BLITZ_BUCKET_SIZES,
  drawApprovedBlitzQuestions,
} from "@/lib/api/speed-blitz-bank";
import { createSupabaseClientMock } from "@/lib/testing/supabase-mock";

function validRows() {
  return [
    {
      id: 11,
      tier: 1,
      payload: {
        kind: "arithmetic",
        prompt: "احسب: 2 + 3",
        options: ["4", "5", "6", "7"],
        a: 2,
        b: 3,
        op: "+",
      },
    },
    {
      id: 22,
      tier: 2,
      payload: {
        kind: "odd_one_out",
        prompt: "أيّ كلمة لا تنتمي إلى المجموعة؟",
        options: ["شمس", "قمر", "كتاب", "نجم"],
        categories: ["فلك", "فلك", "أدوات", "فلك"],
      },
    },
    {
      id: 33,
      tier: 3,
      payload: {
        kind: "pattern",
        prompt: "ما العنصر التالي في النمط؟ فجر، ظهر، عصر، فجر",
        options: ["ظهر", "عصر", "فجر", "ليل"],
        cycle: ["فجر", "ظهر", "عصر"],
        shownCount: 4,
      },
    },
  ];
}

describe("drawApprovedBlitzQuestions", () => {
  it("calls draw_blitz_questions RPC with bucket limits and strips metadata", async () => {
    const mock = createSupabaseClientMock();
    mock.rpc.mockResolvedValue({ data: validRows(), error: null });

    const result = await drawApprovedBlitzQuestions(mock.client);

    expect(mock.from).not.toHaveBeenCalled();
    expect(mock.rpc).toHaveBeenCalledWith("draw_blitz_questions", {
      p_t1: BLITZ_BUCKET_SIZES[1],
      p_t2: BLITZ_BUCKET_SIZES[2],
      p_t3: BLITZ_BUCKET_SIZES[3],
    });
    expect(result).toEqual({
      ok: true,
      questions: [
        {
          id: 11,
          tier: 1,
          payload: {
            kind: "arithmetic",
            prompt: "احسب: 2 + 3",
            options: ["4", "5", "6", "7"],
          },
        },
        {
          id: 22,
          tier: 2,
          payload: {
            kind: "odd_one_out",
            prompt: "أيّ كلمة لا تنتمي إلى المجموعة؟",
            options: ["شمس", "قمر", "كتاب", "نجم"],
          },
        },
        {
          id: 33,
          tier: 3,
          payload: {
            kind: "pattern",
            prompt: "ما العنصر التالي في النمط؟ فجر، ظهر، عصر، فجر",
            options: ["ظهر", "عصر", "فجر", "ليل"],
          },
        },
      ],
    });
  });

  it("returns ok: false when the RPC errors or returns non-array data", async () => {
    const errorMock = createSupabaseClientMock();
    errorMock.rpc.mockResolvedValue({ data: null, error: { message: "boom" } });
    await expect(drawApprovedBlitzQuestions(errorMock.client)).resolves.toEqual({
      ok: false,
    });

    const malformedMock = createSupabaseClientMock();
    malformedMock.rpc.mockResolvedValue({ data: { rows: [] }, error: null });
    await expect(drawApprovedBlitzQuestions(malformedMock.client)).resolves.toEqual({
      ok: false,
    });
  });

  it("returns ok: false if any tier bucket is missing", async () => {
    const mock = createSupabaseClientMock();
    mock.rpc.mockResolvedValue({
      data: validRows().filter((row) => row.tier !== 2),
      error: null,
    });

    await expect(drawApprovedBlitzQuestions(mock.client)).resolves.toEqual({
      ok: false,
    });
  });

  it("ignores rows containing unexpected fields like answer and deduplicates ids", async () => {
    const mock = createSupabaseClientMock();
    mock.rpc.mockResolvedValue({
      data: [
        ...validRows(),
        { id: 11, tier: 1, payload: { prompt: "duplicate id" } },
        { id: 99, tier: 1, payload: { prompt: "leaked" }, answer: "secret" },
        { id: 100, tier: 4, payload: { prompt: "invalid tier" } },
      ],
      error: null,
    });

    const result = await drawApprovedBlitzQuestions(mock.client);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.questions.map((question) => question.id)).toEqual([11, 22, 33]);
      expect(JSON.stringify(result).toLowerCase()).not.toContain("secret");
    }
  });

  it("caps each tier bucket to BLITZ_BUCKET_SIZES", async () => {
    const mock = createSupabaseClientMock();
    const oversizedRows = [
      ...Array.from({ length: 75 }, (_, index) => ({
        id: index + 1,
        tier: 1,
        payload: { prompt: `t1-${index + 1}` },
      })),
      ...Array.from({ length: 50 }, (_, index) => ({
        id: index + 100,
        tier: 2,
        payload: { prompt: `t2-${index + 1}` },
      })),
      ...Array.from({ length: 70 }, (_, index) => ({
        id: index + 200,
        tier: 3,
        payload: { prompt: `t3-${index + 1}` },
      })),
    ];
    mock.rpc.mockResolvedValue({ data: oversizedRows, error: null });

    const result = await drawApprovedBlitzQuestions(mock.client);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.questions).toHaveLength(160);
      expect(result.questions.filter((q) => q.tier === 1)).toHaveLength(
        BLITZ_BUCKET_SIZES[1],
      );
      expect(result.questions.filter((q) => q.tier === 2)).toHaveLength(
        BLITZ_BUCKET_SIZES[2],
      );
      expect(result.questions.filter((q) => q.tier === 3)).toHaveLength(
        BLITZ_BUCKET_SIZES[3],
      );
    }
  });
});
