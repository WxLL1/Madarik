import { z } from "zod";

import type { Difficulty } from "../../lib/game/schemas";
import { PUZZLE_SYSTEM_PROMPT, createPuzzleUserPrompt } from "./prompt";

export const OPENROUTER_DEFAULT_BASE_URL = "https://openrouter.ai/api/v1";

/**
 * JSON Object mode does not enforce a schema, so this generous ceiling only
 * prevents truncated batches. Shape, counts, and uniqueness are validated
 * locally before any draft is written.
 */
const OPENROUTER_MAX_OUTPUT_TOKENS = 32_000;

const openRouterResponseSchema = z
  .object({
    choices: z
      .array(
        z
          .object({
            message: z
              .object({
                content: z.string().nullable(),
              })
              .passthrough(),
            finish_reason: z.string().nullable().optional(),
          })
          .passthrough(),
      )
      .min(1),
  })
  .passthrough();

export interface RequestOpenRouterPuzzleBatchOptions {
  readonly apiKey: string;
  /** Exact OpenRouter model slug, for example `deepseek/deepseek-v4.1-flash`. */
  readonly model: string;
  readonly baseUrl?: string;
  readonly difficulty: Difficulty;
  readonly existingNormalizedWords: readonly string[];
  /** Optional broad authoring theme used to diversify offline batches. */
  readonly theme?: string;
  /** One-based request attempt; retries ask the model for different content. */
  readonly attempt?: number;
  readonly fetchImplementation?: typeof fetch;
}

function createChatCompletionsUrl(baseUrl: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/chat/completions`;
}

/**
 * Calls OpenRouter's OpenAI-compatible chat endpoint with JSON Object mode and
 * reasoning disabled, then returns its untrusted parsed body. OpenRouter may
 * route a model across providers, so `require_parameters` rejects any endpoint
 * that would silently ignore the requested JSON mode.
 */
export async function requestOpenRouterPuzzleBatch({
  apiKey,
  model,
  baseUrl = OPENROUTER_DEFAULT_BASE_URL,
  difficulty,
  existingNormalizedWords,
  theme,
  attempt = 1,
  fetchImplementation = fetch,
}: RequestOpenRouterPuzzleBatchOptions): Promise<unknown> {
  const response = await fetchImplementation(createChatCompletionsUrl(baseUrl), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${apiKey}`,
      "x-title": "Madarik puzzle tooling",
    },
    body: JSON.stringify({
      model,
      max_tokens: OPENROUTER_MAX_OUTPUT_TOKENS,
      messages: [
        { role: "system", content: PUZZLE_SYSTEM_PROMPT },
        {
          role: "user",
          content: createPuzzleUserPrompt({
            existingNormalizedWords,
            difficulty,
            theme,
            attempt,
          }),
        },
      ],
      response_format: { type: "json_object" },
      reasoning: { enabled: false },
      provider: { require_parameters: true },
    }),
  });

  if (!response.ok) {
    throw new Error(`OpenRouter request failed with HTTP ${response.status}.`);
  }

  const rawResponse: unknown = await response.json();
  const parsedResponse = openRouterResponseSchema.safeParse(rawResponse);
  if (!parsedResponse.success) {
    throw new Error("OpenRouter returned an unexpected chat completion payload.");
  }

  const choice = parsedResponse.data.choices[0]!;
  if (choice.finish_reason === "length") {
    throw new Error("OpenRouter truncated the puzzle batch at the output token limit.");
  }

  const content = choice.message.content?.trim();
  if (!content) {
    throw new Error("OpenRouter returned an empty JSON body.");
  }

  try {
    return JSON.parse(content) as unknown;
  } catch {
    throw new Error("OpenRouter returned invalid JSON despite JSON Object mode.");
  }
}
