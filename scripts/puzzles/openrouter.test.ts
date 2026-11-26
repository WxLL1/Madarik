import { describe, expect, it, vi } from "vitest";

import type { Puzzle } from "../../lib/game/schemas";
import {
  OPENROUTER_DEFAULT_BASE_URL,
  requestOpenRouterPuzzleBatch,
} from "./openrouter";

function createPuzzle(): Puzzle {
  return {
    id: "123e4567-e89b-42d3-a456-426614174000",
    type: "word_connections",
    groups: [1, 2, 3, 4].map((difficulty) => ({
      label: `مجموعة ${difficulty}`,
      difficulty: difficulty as 1 | 2 | 3 | 4,
      words: [1, 2, 3, 4].map((word) => `كلمة${difficulty}_${word}`),
    })),
  };
}

function createCompletion(content: string | null, finishReason = "stop"): Response {
  return new Response(
    JSON.stringify({
      choices: [
        { message: { role: "assistant", content }, finish_reason: finishReason },
      ],
    }),
    { status: 200 },
  );
}

describe("requestOpenRouterPuzzleBatch", () => {
  it("uses the OpenRouter JSON Object contract and parses its content", async () => {
    const puzzle = createPuzzle();
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(createCompletion(JSON.stringify([puzzle])));

    await expect(
      requestOpenRouterPuzzleBatch({
        apiKey: "test-secret-key",
        model: "deepseek/deepseek-v4.1-flash",
        difficulty: 3,
        existingNormalizedWords: ["شمس"],
        theme: "علوم الفضاء",
        attempt: 2,
        fetchImplementation,
      }),
    ).resolves.toEqual([puzzle]);

    const [url, init] = fetchImplementation.mock.calls[0]!;
    expect(url).toBe(`${OPENROUTER_DEFAULT_BASE_URL}/chat/completions`);
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("authorization")).toBe(
      "Bearer test-secret-key",
    );

    const body = JSON.parse(String(init?.body)) as {
      model: string;
      max_tokens: number;
      messages: { role: string; content: string }[];
      response_format: { type: string };
      reasoning: { enabled: boolean };
      provider: { require_parameters: boolean };
    };
    expect(body.model).toBe("deepseek/deepseek-v4.1-flash");
    expect(body.max_tokens).toBeGreaterThan(0);
    expect(body.messages[0]?.role).toBe("system");
    expect(body.messages[0]?.content).toContain("4 مجموعات بالضبط");
    expect(body.messages[1]?.content).toContain("المستويات الأربعة");
    expect(body.messages[1]?.content).toContain('["شمس"]');
    expect(body.messages[1]?.content).toContain("علوم الفضاء");
    expect(body.messages[1]?.content).toContain("المحاولة رقم 2");
    expect(body.response_format).toEqual({ type: "json_object" });
    expect(body.reasoning).toEqual({ enabled: false });
    expect(body.provider).toEqual({ require_parameters: true });
  });

  it("accepts a custom base URL without doubling the path separator", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(createCompletion("[]"));

    await requestOpenRouterPuzzleBatch({
      apiKey: "key",
      model: "model",
      baseUrl: "https://proxy.example.com/v1/",
      difficulty: 1,
      existingNormalizedWords: [],
      fetchImplementation,
    });

    expect(fetchImplementation.mock.calls[0]?.[0]).toBe(
      "https://proxy.example.com/v1/chat/completions",
    );
  });

  it("fails instead of parsing a truncated response", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(createCompletion("[", "length"));

    await expect(
      requestOpenRouterPuzzleBatch({
        apiKey: "key",
        model: "model",
        difficulty: 1,
        existingNormalizedWords: [],
        fetchImplementation,
      }),
    ).rejects.toThrow("truncated");
  });

  it("fails when the response body is blank", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(createCompletion("   "));

    await expect(
      requestOpenRouterPuzzleBatch({
        apiKey: "key",
        model: "model",
        difficulty: 1,
        existingNormalizedWords: [],
        fetchImplementation,
      }),
    ).rejects.toThrow("empty JSON body");
  });

  it("fails on an unexpected payload and on HTTP errors", async () => {
    const malformed = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(JSON.stringify({ choices: [] }), { status: 200 }),
      );
    await expect(
      requestOpenRouterPuzzleBatch({
        apiKey: "key",
        model: "model",
        difficulty: 1,
        existingNormalizedWords: [],
        fetchImplementation: malformed,
      }),
    ).rejects.toThrow("unexpected chat completion payload");

    const unauthorized = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("", { status: 401 }));
    await expect(
      requestOpenRouterPuzzleBatch({
        apiKey: "key",
        model: "model",
        difficulty: 1,
        existingNormalizedWords: [],
        fetchImplementation: unauthorized,
      }),
    ).rejects.toThrow("HTTP 401");
  });
});
