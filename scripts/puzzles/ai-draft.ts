import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { z } from "zod";

import type { Puzzle } from "../../lib/game/schemas";
import { collectArabicTextIssues } from "../logic-grid/validation";
import { DEFAULT_DRAFT_DIRECTORY } from "./generation";
import {
  createPuzzleValidationReport,
  type PuzzleFileInput,
} from "./validation";

export type OfflineAiProvider = "openai" | "anthropic" | "gemini";

const rawAiGroupSchema = z.strictObject({
  label: z.string().trim().min(1),
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  words: z.array(z.string().trim().min(1)).length(4),
  note: z.string().trim().min(1).max(240).optional(),
});

const rawAiPuzzlePayloadSchema = z.strictObject({
  groups: z.array(rawAiGroupSchema).length(4),
});

export type RawAiPuzzleCandidate = z.infer<typeof rawAiPuzzlePayloadSchema>;

export interface GenerateAiPuzzleDraftsOptions {
  readonly topic?: string;
  readonly count?: number;
  readonly outputDirectory?: string;
  readonly provider?: OfflineAiProvider;
  readonly model?: string;
  readonly requestDraft?: (prompt: string) => Promise<unknown>;
  readonly fetchImplementation?: typeof fetch;
  readonly env?: NodeJS.ProcessEnv;
}

export interface GenerateAiPuzzleDraftsResult {
  readonly filePaths: readonly string[];
  readonly puzzles: readonly Puzzle[];
}

export function buildPuzzleAiPrompt(input: {
  readonly topic?: string;
  readonly avoidNormalizedWords?: readonly string[];
}): string {
  const topicInstruction = input.topic
    ? `الموضوع المقترح: ${input.topic}.`
    : "اختر موضوعات عربية ثقافية ولغوية متنوّعة.";
  const avoidSample =
    input.avoidNormalizedWords && input.avoidNormalizedWords.length > 0
      ? `تجنّب تكرار هذه الكلمات: ${input.avoidNormalizedWords.slice(0, 60).join("، ")}.`
      : "";

  return [
    "أنشئ لغزًا واحدًا للعبة «الربط اللغوي» بالعربية الفصحى فقط بصيغة JSON صافية دون أي نص إضافي.",
    "الهيكل المطلوب: {\"groups\": [{\"difficulty\": 1..4, \"label\": \"...\", \"words\": [4 كلمات فريدة], \"note\": \"ملاحظة لغوية أو ثقافية من سطر واحد للمستويين 3 و4 (اختيارية)\"}]}.",
    "شروط صارمة: 16 كلمة مختلفة تمامًا، أرقام غربية (0-9) عند الحاجة، دون أحرف إنجليزية، وفواصل عربية (،).",
    topicInstruction,
    avoidSample,
  ]
    .filter((line) => line.length > 0)
    .join("\n");
}

function extractJsonObject(raw: unknown): unknown {
  if (typeof raw !== "string") {
    return raw;
  }
  const trimmed = raw.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  const jsonText = fenced ? fenced[1]!.trim() : trimmed;
  return JSON.parse(jsonText) as unknown;
}

async function callOfflineAiProvider(input: {
  readonly provider: OfflineAiProvider;
  readonly model?: string;
  readonly prompt: string;
  readonly fetchImplementation: typeof fetch;
  readonly env: NodeJS.ProcessEnv;
}): Promise<unknown> {
  if (input.provider === "openai") {
    const apiKey = input.env.OPENAI_API_KEY?.trim();
    if (!apiKey) {
      throw new Error("Set OPENAI_API_KEY before calling --provider openai.");
    }
    const res = await input.fetchImplementation(
      "https://api.openai.com/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: input.model ?? "gpt-4.1-mini",
          response_format: { type: "json_object" },
          messages: [{ role: "user", content: input.prompt }],
        }),
      },
    );
    if (!res.ok) {
      throw new Error(`OpenAI API request failed with HTTP ${res.status}`);
    }
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return extractJsonObject(json.choices?.[0]?.message?.content);
  }

  if (input.provider === "anthropic") {
    const apiKey = input.env.ANTHROPIC_API_KEY?.trim();
    if (!apiKey) {
      throw new Error("Set ANTHROPIC_API_KEY before calling --provider anthropic.");
    }
    const res = await input.fetchImplementation(
      "https://api.anthropic.com/v1/messages",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: input.model ?? "claude-3-5-sonnet-latest",
          max_tokens: 1024,
          messages: [{ role: "user", content: input.prompt }],
        }),
      },
    );
    if (!res.ok) {
      throw new Error(`Anthropic API request failed with HTTP ${res.status}`);
    }
    const json = (await res.json()) as {
      content?: Array<{ text?: string }>;
    };
    return extractJsonObject(json.content?.[0]?.text);
  }

  const apiKey = input.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("Set GEMINI_API_KEY before calling --provider gemini.");
  }
  const model = input.model ?? "gemini-2.5-flash";
  const res = await input.fetchImplementation(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: input.prompt }] }],
        generationConfig: { responseMimeType: "application/json" },
      }),
    },
  );
  if (!res.ok) {
    throw new Error(`Gemini API request failed with HTTP ${res.status}`);
  }
  const json = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  return extractJsonObject(json.candidates?.[0]?.content?.parts?.[0]?.text);
}

async function readExistingDraftFiles(directory: string): Promise<PuzzleFileInput[]> {
  try {
    const names = (await readdir(directory))
      .filter((name) => name.toLowerCase().endsWith(".json"))
      .sort();
    const out: PuzzleFileInput[] = [];
    for (const name of names) {
      const filePath = path.join(directory, name);
      try {
        const text = await readFile(filePath, "utf8");
        out.push({
          filePath,
          input: JSON.parse(text.replace(/^\uFEFF/, "")) as unknown,
        });
      } catch {
        // Skip unreadable existing drafts here; validate-cli surfaces broken files.
      }
    }
    return out;
  } catch {
    return [];
  }
}

function collectPuzzleArabicIssues(puzzle: Puzzle): string[] {
  const errors: string[] = [];
  puzzle.groups.forEach((group, groupIndex) => {
    for (const issue of collectArabicTextIssues(
      group.label,
      `groups.${groupIndex}.label`,
    )) {
      errors.push(`${issue.path}: ${issue.message}`);
    }
    if (group.note !== undefined) {
      for (const issue of collectArabicTextIssues(
        group.note,
        `groups.${groupIndex}.note`,
      )) {
        errors.push(`${issue.path}: ${issue.message}`);
      }
    }
    group.words.forEach((word, wordIndex) => {
      for (const issue of collectArabicTextIssues(
        word,
        `groups.${groupIndex}.words.${wordIndex}`,
      )) {
        errors.push(`${issue.path}: ${issue.message}`);
      }
    });
  });
  return errors;
}

/**
 * Generates validated Word Connections draft files (`scripts/puzzles/drafts/`).
 * Enforces Zod + Arabic normalization + overlap/collision checks across existing
 * drafts and writes strict draft JSON without any `approved` status flag.
 */
export async function generateAiPuzzleDrafts(
  options: GenerateAiPuzzleDraftsOptions = {},
): Promise<GenerateAiPuzzleDraftsResult> {
  const count = options.count ?? 1;
  if (!Number.isSafeInteger(count) || count < 1 || count > 20) {
    throw new RangeError("--count must be an integer between 1 and 20.");
  }

  const outputDirectory = path.resolve(
    options.outputDirectory ?? DEFAULT_DRAFT_DIRECTORY,
  );
  await mkdir(outputDirectory, { recursive: true });

  const existingFiles = await readExistingDraftFiles(outputDirectory);
  const existingWords = new Set<string>();
  const existingReport = createPuzzleValidationReport(existingFiles);
  for (const valid of existingReport.puzzles) {
    for (const group of valid.puzzle.groups) {
      for (const word of group.words) {
        existingWords.add(word);
      }
    }
  }

  const provider = options.provider ?? "gemini";
  const fetchImpl = options.fetchImplementation ?? fetch;
  const env = options.env ?? process.env;

  const createdPuzzles: Puzzle[] = [];
  const createdPaths: string[] = [];
  const accumulatedFiles: PuzzleFileInput[] = [...existingFiles];

  for (let i = 0; i < count; i += 1) {
    const prompt = buildPuzzleAiPrompt({
      topic: options.topic,
      avoidNormalizedWords: [...existingWords],
    });
    const raw =
      options.requestDraft !== undefined
        ? await options.requestDraft(prompt)
        : await callOfflineAiProvider({
            provider,
            model: options.model,
            prompt,
            fetchImplementation: fetchImpl,
            env,
          });

    const parsedCandidate = rawAiPuzzlePayloadSchema.parse(extractJsonObject(raw));
    const orderedGroups = [...parsedCandidate.groups]
      .sort((a, b) => a.difficulty - b.difficulty)
      .map((group) => ({
        label: group.label,
        difficulty: group.difficulty,
        words: group.words,
        ...(group.note !== undefined ? { note: group.note } : {}),
      }));

    const id = randomUUID();
    const puzzle: Puzzle = {
      id,
      type: "word_connections",
      groups: orderedGroups,
    };

    const arabicIssues = collectPuzzleArabicIssues(puzzle);
    if (arabicIssues.length > 0) {
      throw new Error(`AI draft failed Arabic text validation:\n${arabicIssues.join("\n")}`);
    }

    const filePath = path.join(outputDirectory, `${id}.json`);
    const nextReport = createPuzzleValidationReport([
      ...accumulatedFiles,
      { filePath, input: puzzle },
    ]);
    const newIssues = nextReport.issues.filter((issue) => issue.filePath === filePath);
    if (newIssues.length > 0) {
      throw new Error(
        `AI draft failed puzzle validation:\n${newIssues
          .map((issue) => `${issue.path}: ${issue.message}`)
          .join("\n")}`,
      );
    }

    await writeFile(filePath, `${JSON.stringify(puzzle, null, 2)}\n`, {
      encoding: "utf8",
      flag: "wx",
    });

    accumulatedFiles.push({ filePath, input: puzzle });
    for (const group of puzzle.groups) {
      for (const word of group.words) {
        existingWords.add(word);
      }
    }
    createdPuzzles.push(puzzle);
    createdPaths.push(filePath);
  }

  return { filePaths: createdPaths, puzzles: createdPuzzles };
}

async function runCli(): Promise<void> {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      topic: { type: "string" },
      count: { type: "string", default: "1" },
      provider: { type: "string", default: "gemini" },
      model: { type: "string" },
      input: { type: "string" },
      output: { type: "string" },
      help: { type: "boolean", short: "h", default: false },
    },
    allowPositionals: false,
    strict: true,
  });

  if (values.help) {
    console.log(
      `Usage: npx tsx scripts/puzzles/ai-draft.ts [--topic <text>] [--count <1..20>] [--provider gemini|openai|anthropic] [--model <name>] [--input <json-file>] [--output <dir>]

Offline-only AI editorial assistant that generates Word Connections draft JSONs into scripts/puzzles/drafts/, enforces strict Zod + Arabic normalization + word overlap checks, and preserves draft-only workflow pending human review.`,
    );
    return;
  }

  const provider = values.provider;
  if (provider !== "gemini" && provider !== "openai" && provider !== "anthropic") {
    throw new Error("--provider must be gemini, openai, or anthropic.");
  }

  let requestDraft: ((prompt: string) => Promise<unknown>) | undefined;
  if (values.input) {
    const rawFile = await readFile(path.resolve(values.input), "utf8");
    const parsedFile = JSON.parse(rawFile.replace(/^\uFEFF/, "")) as unknown;
    requestDraft = async () => parsedFile;
  }

  const result = await generateAiPuzzleDrafts({
    topic: values.topic,
    count: Number.parseInt(values.count, 10),
    provider,
    model: values.model,
    outputDirectory: values.output,
    requestDraft,
  });

  console.log(
    `Created ${result.filePaths.length} validated draft file(s) pending human review:`,
  );
  for (const filePath of result.filePaths) {
    console.log(path.relative(process.cwd(), filePath));
  }
}

const isEntrypoint =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  runCli().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
