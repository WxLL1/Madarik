import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import {
  LOGIC_GRID_SIZES,
  type LogicBankItem,
  type LogicCategory,
  type LogicGridSize,
} from "../../lib/game/logic-grid";

export const DEFAULT_LOGIC_DRAFT_DIRECTORY = fileURLToPath(
  new URL("./drafts", import.meta.url),
);

export const PERSON_PLACEHOLDERS = [
  "الشخص الأول",
  "الشخص الثاني",
  "الشخص الثالث",
  "الشخص الرابع",
] as const;

/** Builds placeholder category labels and items for un-authored draft templates. */
export function buildPlaceholderCategories(size: LogicGridSize): LogicCategory[] {
  return Array.from({ length: size }, (_, categoryIndex) => ({
    label: categoryIndex === 0 ? "الأشخاص" : `الفئة ${categoryIndex + 1}`,
    items: Array.from({ length: size }, (_, itemIndex) =>
      categoryIndex === 0
        ? PERSON_PLACEHOLDERS[itemIndex]!
        : `عنصر ${categoryIndex + 1}-${itemIndex + 1}`,
    ),
  }));
}

/**
 * Builds a blank draft the founder fills by hand. The placeholder clue texts
 * are empty on purpose, so the file fails validation (and can never be
 * imported) until every field is authored for real.
 */
export function buildScaffoldTemplate(
  size: LogicGridSize,
  title?: string,
): LogicBankItem {
  return {
    id: randomUUID(),
    size,
    payload: {
      title: title?.trim() || "عنوان اللغز",
      categories: buildPlaceholderCategories(size),
      clues: Array.from({ length: size }, () => ({
        text: "",
        relation: { kind: "is", category: 1, item: 0, primary: 0 },
      })),
    },
    solution: Array.from({ length: size - 1 }, (_, rowIndex) =>
      Array.from({ length: size }, (_, itemIndex) => (itemIndex + rowIndex) % size),
    ),
  };
}

export type ScaffoldCliOptions =
  | { readonly help: true }
  | {
      readonly help: false;
      readonly size: LogicGridSize;
      readonly title?: string;
      readonly output?: string;
    };

export function parseScaffoldCliArgs(args: readonly string[]): ScaffoldCliOptions {
  const { values } = parseArgs({
    args,
    options: {
      size: { type: "string" },
      title: { type: "string" },
      output: { type: "string" },
      help: { type: "boolean", short: "h", default: false },
    },
    allowPositionals: false,
    strict: true,
  });

  if (values.help) {
    return { help: true };
  }

  const size = LOGIC_GRID_SIZES.find((candidate) => String(candidate) === values.size);
  if (!size) {
    throw new Error("--size is required and must be one of 3, 4.");
  }

  const title = values.title?.trim();
  if (title !== undefined && title.length === 0) {
    throw new Error("--title must be a non-empty Arabic title when provided.");
  }

  const output = values.output?.trim();
  if (output !== undefined && output.length === 0) {
    throw new Error("--output must be a non-empty directory path when provided.");
  }

  return {
    help: false,
    size,
    title: title === undefined || title.length === 0 ? undefined : title,
    output: output === undefined ? undefined : path.resolve(output),
  };
}

/** Writes one scaffold draft; existing files are never overwritten. */
export async function scaffoldLogicDraft(options: {
  readonly size: LogicGridSize;
  readonly title?: string;
  readonly outputDirectory?: string;
}): Promise<string> {
  const outputDirectory = options.outputDirectory ?? DEFAULT_LOGIC_DRAFT_DIRECTORY;
  const template = buildScaffoldTemplate(options.size, options.title);
  await mkdir(outputDirectory, { recursive: true });
  const filePath = path.join(outputDirectory, `${template.id}.json`);
  await writeFile(filePath, `${JSON.stringify(template, null, 2)}\n`, {
    encoding: "utf8",
    flag: "wx",
  });
  return filePath;
}
