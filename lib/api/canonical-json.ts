/**
 * Canonical JSON: a stable serialization (object keys sorted, arrays in order)
 * so two equal structures always serialize identically. The sudoku and logic
 * submit routes accept a solution by comparing its canonical form with the
 * stored solution's — equality with the stored unique solution is the
 * acceptance criterion (PRD §5.12, §5.13), independent of key order.
 */
export function canonicalJson(value: unknown): string {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean" ||
    typeof value === "number"
  ) {
    return JSON.stringify(value) ?? "null";
  }

  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(",")}]`;
  }

  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, member]) => member !== undefined)
      .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0));

    return `{${entries
      .map(([key, member]) => `${JSON.stringify(key)}:${canonicalJson(member)}`)
      .join(",")}}`;
  }

  return "null";
}

/** The submit-route acceptance check: structural equality of two payloads. */
export function sameJsonPayload(left: unknown, right: unknown): boolean {
  return canonicalJson(left) === canonicalJson(right);
}
