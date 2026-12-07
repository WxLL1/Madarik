import { describe, expect, it } from "vitest";

import {
  CANONICAL_JSON_MAX_BYTES,
  CANONICAL_JSON_MAX_DEPTH,
  CANONICAL_JSON_MAX_KEYS,
  CanonicalJsonLimitError,
  canonicalJson,
  sameJsonPayload,
} from "@/lib/api/canonical-json";

describe("canonicalJson", () => {
  it("serializes object keys in a stable order", () => {
    expect(canonicalJson({ b: 2, a: 1 })).toBe('{"a":1,"b":2}');
    expect(canonicalJson({ a: 1, b: 2 })).toBe(canonicalJson({ b: 2, a: 1 }));
  });

  it("keeps array order significant", () => {
    expect(canonicalJson([1, 2])).not.toBe(canonicalJson([2, 1]));
  });

  it("handles nested structures, null, and booleans", () => {
    expect(
      canonicalJson({
        grid: [
          [1, null],
          [true, "x"],
        ],
        meta: { z: 1, a: 2 },
      }),
    ).toBe('{"grid":[[1,null],[true,"x"]],"meta":{"a":2,"z":1}}');
  });

  it("ignores undefined object members", () => {
    expect(canonicalJson({ a: 1, b: undefined })).toBe('{"a":1}');
  });
});

describe("sameJsonPayload", () => {
  it("accepts structurally equal payloads regardless of key order", () => {
    expect(
      sameJsonPayload({ rows: [{ b: 2, a: 1 }] }, { rows: [{ a: 1, b: 2 }] }),
    ).toBe(true);
  });

  it("rejects different values, shapes, and array order", () => {
    expect(sameJsonPayload({ a: 1 }, { a: 2 })).toBe(false);
    expect(sameJsonPayload([1, 2], [2, 1])).toBe(false);
    expect(sameJsonPayload({ a: 1 }, [1])).toBe(false);
  });

  it("enforces depth, key-count, and byte-size limits without throwing in sameJsonPayload", () => {
    let deep: unknown = { leaf: 1 };
    for (let i = 0; i < CANONICAL_JSON_MAX_DEPTH; i++) {
      deep = { child: deep };
    }
    expect(() => canonicalJson(deep)).toThrow(CanonicalJsonLimitError);
    expect(sameJsonPayload(deep, deep)).toBe(false);

    const manyKeys: Record<string, number> = {};
    for (let i = 0; i <= CANONICAL_JSON_MAX_KEYS; i++) {
      manyKeys[`k${i}`] = 1;
    }
    expect(() => canonicalJson(manyKeys)).toThrow(CanonicalJsonLimitError);
    expect(sameJsonPayload(manyKeys, manyKeys)).toBe(false);

    const huge = { s: "a".repeat(CANONICAL_JSON_MAX_BYTES) };
    expect(() => canonicalJson(huge)).toThrow(CanonicalJsonLimitError);
    expect(sameJsonPayload(huge, huge)).toBe(false);
  });
});
