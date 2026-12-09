import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { z } from "zod";

import {
  type LogicBankItem,
  type LogicCategory,
  type LogicGridSize,
  type LogicRelation,
} from "../../lib/game/logic-grid";
import { DEFAULT_LOGIC_DRAFT_DIRECTORY } from "./scaffold";
import { createSeededRandom, generateLogicSkeletons } from "./skeleton-generator";
import {
  createLogicValidationReport,
  type LogicFileInput,
} from "./validation";

export type OfflineAiProvider = "openai" | "anthropic" | "gemini";

const rawPhraseResponseSchema = z.strictObject({
  title: z.string().trim().min(2),
  categories: z.array(
    z.strictObject({
      label: z.string().trim().min(1),
      items: z.array(z.string().trim().min(1)).min(3).max(4),
    }),
  ),
  clueTexts: z.array(z.string().trim().min(3)),
});

export type RawLogicAiPhraseResponse = z.infer<typeof rawPhraseResponseSchema>;

export interface PhraseLogicSkeletonOptions {
  readonly skeleton: LogicBankItem;
  readonly topic?: string;
  readonly outputDirectory?: string;
  readonly provider?: OfflineAiProvider;
  readonly model?: string;
  readonly avoidNormalizedTitles?: readonly string[];
  readonly requestPhrasing?: (prompt: string) => Promise<unknown>;
  readonly fetchImplementation?: typeof fetch;
  readonly env?: NodeJS.ProcessEnv;
}

export interface PhraseLogicSkeletonResult {
  readonly filePath: string;
  readonly item: LogicBankItem;
}

export function describeRelationForPrompt(
  relation: LogicRelation,
  categoryCount: number,
  itemCount: number,
): string {
  switch (relation.kind) {
    case "is":
      return `الشخص #${relation.primary + 1} يرتبط بعنصر #${relation.item + 1} من الفئة #${relation.category + 1}`;
    case "isNot":
      return `الشخص #${relation.primary + 1} لا يرتبط بعنصر #${relation.item + 1} من الفئة #${relation.category + 1}`;
    case "together":
      return `عنصر #${relation.itemA + 1} من الفئة #${relation.categoryA + 1} وعنصر #${relation.itemB + 1} من الفئة #${relation.categoryB + 1} للشخص نفسه (ضمن ${categoryCount} فئات و${itemCount} عناصر)`;
    case "apart":
      return `عنصر #${relation.itemA + 1} من الفئة #${relation.categoryA + 1} وعنصر #${relation.itemB + 1} من الفئة #${relation.categoryB + 1} لشخصين مختلفين`;
  }
}

export function buildLogicPhrasePrompt(input: {
  readonly skeleton: LogicBankItem;
  readonly topic?: string;
  readonly avoidNormalizedTitles?: readonly string[];
}): string {
  const { size, payload } = input.skeleton;
  const clueGuides = payload.clues.map(
    (clue, index) =>
      `${index + 1}. ${describeRelationForPrompt(clue.relation, payload.categories.length, size)}`,
  );

  return [
    `أنت محرّر ألغاز منطقية عربية. صغ عنوانًا عربيًا فصيحًا و${size} فئات × ${size} عناصر (الفئة #1 هي أسماء ${size} أشخاص) و${payload.clues.length} تلميحات دقيقة تتطابق حرفيًا مع العلاقات التالية فقط دون إضافة أي علاقة جديدة:`,
    clueGuides.join("\n"),
    `أعد كائن JSON فقط بالشكل: {"title":"...","categories":[{"label":"...","items":[...]}],"clueTexts":[${payload.clues.length} جمل بالترتيب]}.`,
    "استخدم العربية الفصحى فقط مع الأرقام الغربية (0-9) والفواصل العربية (،) دون أي أحرف إنجليزية.",
    input.topic ? `موضوع اللغز المقترح: ${input.topic}.` : "",
    input.avoidNormalizedTitles && input.avoidNormalizedTitles.length > 0
      ? `تجنّب تكرار هذه العناوين: ${input.avoidNormalizedTitles.slice(0, 40).join("، ")}.`
      : "",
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

async function readExistingLogicDrafts(directory: string): Promise<LogicFileInput[]> {
  try {
    const names = (await readdir(directory))
      .filter((name) => name.toLowerCase().endsWith(".json"))
      .sort();
    const out: LogicFileInput[] = [];
    for (const name of names) {
      const filePath = path.join(directory, name);
      try {
        const text = await readFile(filePath, "utf8");
        out.push({
          filePath,
          input: JSON.parse(text.replace(/^\uFEFF/, "")) as unknown,
        });
      } catch {
        // Ignore broken draft files; validate-cli surfaces them cleanly.
      }
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * Phrases a deterministic unique-solution Logic Grid skeleton into MSA categories
 * and clues offline, then enforces Zod + Arabic text rules + clue-to-relation
 * term alignment + unique solution (`countSolutions === 1`) + title uniqueness.
 */
export async function phraseLogicSkeletonWithAi(
  options: PhraseLogicSkeletonOptions,
): Promise<PhraseLogicSkeletonResult> {
  const { skeleton } = options;
  const outputDirectory = path.resolve(
    options.outputDirectory ?? DEFAULT_LOGIC_DRAFT_DIRECTORY,
  );
  await mkdir(outputDirectory, { recursive: true });

  const existingFiles = await readExistingLogicDrafts(outputDirectory);
  const existingTitles: string[] = [];
  for (const file of existingFiles) {
    if (
      typeof file.input === "object" &&
      file.input !== null &&
      "payload" in file.input &&
      typeof file.input.payload === "object" &&
      file.input.payload !== null &&
      "title" in file.input.payload &&
      typeof file.input.payload.title === "string"
    ) {
      existingTitles.push(file.input.payload.title);
    }
  }

  const prompt = buildLogicPhrasePrompt({
    skeleton,
    topic: options.topic,
    avoidNormalizedTitles: [
      ...existingTitles,
      ...(options.avoidNormalizedTitles ?? []),
    ],
  });

  const raw =
    options.requestPhrasing !== undefined
      ? await options.requestPhrasing(prompt)
      : await callOfflineAiProvider({
          provider: options.provider ?? "gemini",
          model: options.model,
          prompt,
          fetchImplementation: options.fetchImplementation ?? fetch,
          env: options.env ?? process.env,
        });

  const parsed = rawPhraseResponseSchema.parse(extractJsonObject(raw));

  if (parsed.categories.length !== skeleton.size) {
    throw new Error(
      `Expected ${skeleton.size} categories, received ${parsed.categories.length}.`,
    );
  }
  for (const cat of parsed.categories) {
    if (cat.items.length !== skeleton.size) {
      throw new Error(
        `Category "${cat.label}" must contain exactly ${skeleton.size} items.`,
      );
    }
  }
  if (parsed.clueTexts.length !== skeleton.payload.clues.length) {
    throw new Error(
      `Expected ${skeleton.payload.clues.length} clue texts, received ${parsed.clueTexts.length}.`,
    );
  }

  const categories: LogicCategory[] = parsed.categories.map((cat) => ({
    label: cat.label,
    items: [...cat.items],
  }));

  const newId = randomUUID();
  const item: LogicBankItem = {
    id: newId,
    size: skeleton.size,
    payload: {
      title: parsed.title,
      categories,
      clues: skeleton.payload.clues.map((clue, index) => ({
        text: parsed.clueTexts[index]!,
        relation: clue.relation,
      })),
    },
    solution: skeleton.solution,
  };

  const filePath = path.join(outputDirectory, `${newId}.json`);
  const report = createLogicValidationReport([
    ...existingFiles.filter((file) => path.resolve(file.filePath) !== filePath),
    { filePath, input: item },
  ]);

  const itemIssues = report.issues.filter((issue) => issue.filePath === filePath);
  if (itemIssues.length > 0) {
    throw new Error(
      `AI phrased logic draft failed validation:\n${itemIssues
        .map((issue) => `${issue.path}: ${issue.message}`)
        .join("\n")}`,
    );
  }

  await writeFile(filePath, `${JSON.stringify(item, null, 2)}\n`, {
    encoding: "utf8",
    flag: "wx",
  });

  return { filePath, item };
}

async function runCli(): Promise<void> {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      skeleton: { type: "string" },
      size: { type: "string", default: "3" },
      topic: { type: "string" },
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
      `Usage: npx tsx scripts/logic-grid/ai-phrase.ts [--skeleton <path>] [--size <3|4>] [--topic <text>] [--provider gemini|openai|anthropic] [--model <name>] [--input <phrasing-json>] [--output <dir>]

Offline-only AI phrasing assistant for unique-solution Logic Grid skeletons. Generates or reads a skeleton (countSolutions = 1), requests MSA phrasing, enforces every validation rule (unique normalized title, Arabic text, clue term alignment), and writes a draft file into scripts/logic-grid/drafts/ pending human review.`,
    );
    return;
  }

  const provider = values.provider;
  if (provider !== "gemini" && provider !== "openai" && provider !== "anthropic") {
    throw new Error("--provider must be gemini, openai, or anthropic.");
  }

  let skeleton: LogicBankItem;
  if (values.skeleton) {
    const rawSkeleton = await readFile(path.resolve(values.skeleton), "utf8");
    skeleton = JSON.parse(rawSkeleton.replace(/^\uFEFF/, "")) as LogicBankItem;
  } else {
    const parsedSize = Number.parseInt(values.size, 10) as LogicGridSize;
    if (parsedSize !== 3 && parsedSize !== 4) {
      throw new Error("--size must be 3 or 4.");
    }
    const generated = await generateLogicSkeletons({
      size: parsedSize,
      count: 1,
      outputDirectory: values.output,
      random: createSeededRandom(Date.now()),
    });
    const rawGenerated = await readFile(generated.filePaths[0]!, "utf8");
    skeleton = JSON.parse(rawGenerated) as LogicBankItem;
  }

  let requestPhrasing: ((prompt: string) => Promise<unknown>) | undefined;
  if (values.input) {
    const rawPhrasing = await readFile(path.resolve(values.input), "utf8");
    const parsedPhrasing = JSON.parse(rawPhrasing.replace(/^\uFEFF/, "")) as unknown;
    requestPhrasing = async () => parsedPhrasing;
  }

  const result = await phraseLogicSkeletonWithAi({
    skeleton,
    topic: values.topic,
    outputDirectory: values.output,
    provider,
    model: values.model,
    requestPhrasing,
  });

  console.log(
    `Created validated Logic Grid draft pending human review: ${path.relative(process.cwd(), result.filePath)}`,
  );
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
