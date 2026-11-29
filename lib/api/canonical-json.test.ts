import { describe, expect, it } from "vitest";

import { canonicalJson, sameJsonPayload } from "@/lib/api/canonical-json";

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
});
