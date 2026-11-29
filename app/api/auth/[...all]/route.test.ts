import { afterEach, describe, expect, it, vi } from "vitest";

import { stubValidServerEnv } from "@/lib/testing/server-env";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("auth catch-all route contract", () => {
  it("delegates GET and POST to the Better Auth handler", async () => {
    stubValidServerEnv();
    const { GET, POST } = await import("./route");

    expect(typeof GET).toBe("function");
    expect(typeof POST).toBe("function");
  });
});
