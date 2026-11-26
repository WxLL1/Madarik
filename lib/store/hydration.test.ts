import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { useMadarikHydration } from "./madarik-store";

function HydrationGuard() {
  const hasHydrated = useMadarikHydration();
  return createElement("span", null, hasHydrated ? "persisted" : "pending");
}

describe("useMadarikHydration", () => {
  it("uses the same pending server snapshot for the first client render", () => {
    expect(renderToString(createElement(HydrationGuard))).toBe("<span>pending</span>");
  });
});
