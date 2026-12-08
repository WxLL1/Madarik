import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSessionApi: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  auth: { api: { getSession: mocks.getSessionApi } },
}));

vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
}));

import { getSession, requireUser, UnauthorizedError } from "@/lib/auth-session";

afterEach(() => {
  vi.resetAllMocks();
});

const validSession = {
  session: {
    id: "session-1",
    userId: "user-1",
    token: "token-1",
    expiresAt: new Date("2026-12-04T00:00:00Z"),
    ipAddress: null,
    userAgent: null,
  },
  user: {
    id: "user-1",
    name: "عبد الله",
    email: "user@example.com",
    emailVerified: false,
    image: null,
    createdAt: new Date("2026-11-27T00:00:00Z"),
    updatedAt: new Date("2026-11-27T00:00:00Z"),
  },
};

describe("getSession", () => {
  it("returns null for a guest without touching the schema", async () => {
    mocks.getSessionApi.mockResolvedValue(null);

    expect(await getSession()).toBeNull();
    expect(mocks.getSessionApi).toHaveBeenCalledWith({
      headers: expect.any(Headers),
    });
  });

  it("returns the Zod-validated session for an authenticated request", async () => {
    mocks.getSessionApi.mockResolvedValue(validSession);

    const session = await getSession();

    expect(session).not.toBeNull();
    expect(session?.user.id).toBe("user-1");
    expect(session?.session.userId).toBe("user-1");
  });

  it("accepts ISO date strings from serialization paths", async () => {
    mocks.getSessionApi.mockResolvedValue({
      ...validSession,
      session: { ...validSession.session, expiresAt: "2026-12-04T00:00:00.000Z" },
    });

    const session = await getSession();

    expect(session?.session.expiresAt).toBeInstanceOf(Date);
  });

  it("passes disableCookieCache=true when authoritative database verification is requested", async () => {
    mocks.getSessionApi.mockResolvedValue(validSession);

    const session = await getSession({ disableCookieCache: true });

    expect(session?.user.id).toBe("user-1");
    expect(mocks.getSessionApi).toHaveBeenCalledWith({
      headers: expect.any(Headers),
      query: { disableCookieCache: true },
    });
  });

  it("throws a readable Arabic error on an unexpected session shape", async () => {
    mocks.getSessionApi.mockResolvedValue({
      session: { id: "session-1" }, // userId/token/expiresAt missing
      user: validSession.user,
    });

    await expect(() => getSession()).rejects.toThrow(/شكل جلسة غير متوقع/);
  });
});

describe("requireUser", () => {
  it("returns the session for an authenticated request", async () => {
    mocks.getSessionApi.mockResolvedValue(validSession);

    const session = await requireUser();

    expect(session.user.id).toBe("user-1");
  });

  it("throws UnauthorizedError for a guest", async () => {
    mocks.getSessionApi.mockResolvedValue(null);

    await expect(requireUser()).rejects.toBeInstanceOf(UnauthorizedError);
    await expect(requireUser()).rejects.toThrow(/تتطلب تسجيل الدخول/);
  });

  it("forwards disableCookieCache to getSession when checking authoritative sessions", async () => {
    mocks.getSessionApi.mockResolvedValue(null);

    await expect(requireUser({ disableCookieCache: true })).rejects.toBeInstanceOf(
      UnauthorizedError,
    );
    expect(mocks.getSessionApi).toHaveBeenCalledWith({
      headers: expect.any(Headers),
      query: { disableCookieCache: true },
    });
  });
});
