import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Canonical JSON: a stable serialization (object keys sorted, arrays in order)
 * so two equal structures always serialize identically. The sudoku and logic
 * submit routes accept a solution by comparing its canonical form with the
 * stored solution's — equality with the stored unique solution is the
 * acceptance criterion (PRD §5.12, §5.13), independent of key order.
 */

export const CANONICAL_JSON_MAX_DEPTH = 8;
export const CANONICAL_JSON_MAX_KEYS = 2_000;
export const CANONICAL_JSON_MAX_BYTES = 64 * 1024;

export class CanonicalJsonLimitError extends RangeError {
  constructor(reason: string) {
    super(reason);
    this.name = "CanonicalJsonLimitError";
  }
}

type TraversalState = {
  keys: number;
  bytes: number;
};

function addSerializedBytes(state: TraversalState, chunkBytes: number): void {
  state.bytes += chunkBytes;
  if (state.bytes > CANONICAL_JSON_MAX_BYTES) {
    throw new CanonicalJsonLimitError(
      `Canonical JSON payload exceeds max byte limit of ${CANONICAL_JSON_MAX_BYTES}`,
    );
  }
}

function serializeCanonical(
  value: unknown,
  depth: number,
  state: TraversalState,
): string {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean" ||
    typeof value === "number"
  ) {
    const serialized = JSON.stringify(value) ?? "null";
    addSerializedBytes(state, Buffer.byteLength(serialized, "utf8"));
    return serialized;
  }

  if (Array.isArray(value)) {
    if (depth >= CANONICAL_JSON_MAX_DEPTH) {
      throw new CanonicalJsonLimitError(
        `Canonical JSON payload exceeds max nesting depth of ${CANONICAL_JSON_MAX_DEPTH}`,
      );
    }
    // Account for "[" + "]" + commas (at least 1 byte each for separators).
    addSerializedBytes(state, 2 + Math.max(0, value.length - 1));
    const parts = value.map((item) => serializeCanonical(item, depth + 1, state));
    return `[${parts.join(",")}]`;
  }

  if (typeof value === "object") {
    if (depth >= CANONICAL_JSON_MAX_DEPTH) {
      throw new CanonicalJsonLimitError(
        `Canonical JSON payload exceeds max nesting depth of ${CANONICAL_JSON_MAX_DEPTH}`,
      );
    }

    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, member]) => member !== undefined)
      .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0));

    state.keys += entries.length;
    if (state.keys > CANONICAL_JSON_MAX_KEYS) {
      throw new CanonicalJsonLimitError(
        `Canonical JSON payload exceeds max key count of ${CANONICAL_JSON_MAX_KEYS}`,
      );
    }

    // Account for "{" + "}" + commas between entries.
    addSerializedBytes(state, 2 + Math.max(0, entries.length - 1));

    const parts = entries.map(([key, member]) => {
      const encodedKey = JSON.stringify(key);
      // Key + ":" separator.
      addSerializedBytes(state, Buffer.byteLength(encodedKey, "utf8") + 1);
      return `${encodedKey}:${serializeCanonical(member, depth + 1, state)}`;
    });

    return `{${parts.join(",")}}`;
  }

  addSerializedBytes(state, 4);
  return "null";
}

function validateJsonBounds(
  value: unknown,
  depth: number,
  state: { keys: number },
): void {
  if (value === null || typeof value !== "object") {
    return;
  }

  if (depth >= CANONICAL_JSON_MAX_DEPTH) {
    throw new CanonicalJsonLimitError(
      `JSON payload exceeds max nesting depth of ${CANONICAL_JSON_MAX_DEPTH}`,
    );
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      validateJsonBounds(item, depth + 1, state);
    }
    return;
  }

  const keys = Object.keys(value as Record<string, unknown>);
  state.keys += keys.length;
  if (state.keys > CANONICAL_JSON_MAX_KEYS) {
    throw new CanonicalJsonLimitError(
      `JSON payload exceeds max key count of ${CANONICAL_JSON_MAX_KEYS}`,
    );
  }

  for (const key of keys) {
    validateJsonBounds((value as Record<string, unknown>)[key], depth + 1, state);
  }
}

/**
 * Validates nesting depth and key count of parsed JSON values against the shared
 * API payload bounds before passing them to Zod schemas.
 */
export function assertJsonPayloadBounds(value: unknown): void {
  validateJsonBounds(value, 0, { keys: 0 });
}

export function canonicalJson(value: unknown): string {
  return serializeCanonical(value, 0, { keys: 0, bytes: 0 });
}

/** The submit-route acceptance check: constant-time structural equality of two payloads. */
export function sameJsonPayload(left: unknown, right: unknown): boolean {
  try {
    const leftHash = createHash("sha256").update(canonicalJson(left), "utf8").digest();
    const rightHash = createHash("sha256")
      .update(canonicalJson(right), "utf8")
      .digest();
    return timingSafeEqual(leftHash, rightHash);
  } catch (error) {
    if (error instanceof CanonicalJsonLimitError) {
      return false;
    }
    throw error;
  }
}
