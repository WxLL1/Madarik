import { afterEach, describe, expect, it, vi } from "vitest";

import { stubValidServerEnv } from "@/lib/testing/server-env";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("auth catch-all route contract", () => {
  it("imports without reading server env eagerly and fails lazily on request when env is missing", async () => {
    vi.stubEnv("SUPABASE_URL", "https://db.madarik.supabase.co");
    vi.stubEnv("SUPABASE_ANON_KEY", "a".repeat(24));
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "b".repeat(24));
    vi.stubEnv("MADARIK_LAUNCH_DATE", "2026-01-01");

    const { GET, POST } = await import("./route");

    expect(typeof GET).toBe("function");
    expect(typeof POST).toBe("function");

    await expect(GET(new Request("http://localhost:3000/api/auth/ok"))).rejects.toThrow(
      /متغيرات بيئة الخادم/,
    );
  });

  it("delegates GET and POST to the Better Auth handler", async () => {
    stubValidServerEnv();
    const handlerMock = vi.fn(async () => new Response("ok", { status: 200 }));
    vi.doMock("@/lib/auth", () => ({
      auth: { handler: handlerMock },
    }));

    const { GET, POST } = await import("./route");
    const getReq = new Request("http://localhost:3000/api/auth/ok");
    const postReq = new Request("http://localhost:3000/api/auth/sign-out", {
      method: "POST",
    });

    const getRes = await GET(getReq);
    const postRes = await POST(postReq);

    expect(getRes.status).toBe(200);
    expect(postRes.status).toBe(200);
    expect(handlerMock).toHaveBeenCalledTimes(2);
    expect(handlerMock).toHaveBeenNthCalledWith(1, getReq);
    expect(handlerMock).toHaveBeenNthCalledWith(2, postReq);
  });

  it("ensures Retry-After is emitted on any 429 response from Better Auth or the outer limiter", async () => {
    stubValidServerEnv();
    const handlerMock = vi.fn(
      async () =>
        new Response("too many", {
          status: 429,
          headers: { "X-Retry-After": "12" },
        }),
    );
    vi.doMock("@/lib/auth", () => ({
      auth: { handler: handlerMock },
    }));

    const { POST } = await import("./route");
    const response = await POST(
      new Request("http://localhost:3000/api/auth/sign-in/social", {
        method: "POST",
        headers: { "x-vercel-forwarded-for": "198.51.100.44" },
      }),
    );

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("12");
  });
});
