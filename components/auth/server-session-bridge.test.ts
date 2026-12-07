import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  connection: vi.fn(async () => undefined),
  getSession: vi.fn(),
  getCachedRequestMeSummary: vi.fn(),
}));

vi.mock("next/server", () => ({
  connection: mocks.connection,
}));

vi.mock("@/lib/auth-session", () => ({
  getSession: mocks.getSession,
}));

vi.mock("@/lib/api/user-state-server", () => ({
  getCachedRequestMeSummary: mocks.getCachedRequestMeSummary,
}));

import { buildMeResponse } from "@/lib/api/me";
import type { MadarikSession } from "@/lib/auth-session";
import { toClientSessionUser, type ClientSessionUser } from "@/lib/auth-user";
import { ServerSessionProvider } from "@/lib/hooks/server-session-hint";
import {
  ClientSessionHydrator,
  type ClientSessionHydratorProps,
} from "./client-session-hydrator";
import { ServerAccountMenu } from "./server-account-menu";
import { ServerSessionBridge } from "./server-session-bridge";

afterEach(() => {
  vi.resetAllMocks();
});

const SECRET_TOKEN = "secret-session-token-must-never-serialize";
const SECRET_SESSION_ID = "session-id-9876";
const SECRET_IP = "203.0.113.42";
const SECRET_UA = "Mozilla/5.0 SecretBrowser";
const USER_EMAIL = "private-user@example.com";

const fullServerSession: MadarikSession = {
  session: {
    id: SECRET_SESSION_ID,
    userId: "user-42",
    token: SECRET_TOKEN,
    expiresAt: new Date("2026-12-20T00:00:00Z"),
    ipAddress: SECRET_IP,
    userAgent: SECRET_UA,
  },
  user: {
    id: "user-42",
    name: "خالد العتيبي",
    email: USER_EMAIL,
    emailVerified: true,
    image: "https://example.com/avatar.png",
    createdAt: new Date("2026-11-23T00:00:00Z"),
    updatedAt: new Date("2026-12-01T00:00:00Z"),
  },
};

const sampleMe = buildMeResponse({
  today: "2026-12-07",
  profile: { display_name: "خالد", timezone: "Asia/Riyadh" },
  stats: {
    total_xp: 500,
    xp_today: 50,
    xp_day: "2026-12-07",
    current_streak: 2,
    best_streak: 4,
    streak_last_day: "2026-12-07",
  },
  progress: [],
  achievementCatalog: [],
  unlockedAchievements: [],
  challengeCompleted: false,
});

describe("toClientSessionUser", () => {
  it("returns null for nullish inputs and strips all fields except id and name", () => {
    expect(toClientSessionUser(null)).toBeNull();
    expect(toClientSessionUser(undefined)).toBeNull();

    const minimal = toClientSessionUser(fullServerSession.user);
    expect(minimal).toEqual({
      id: "user-42",
      name: "خالد العتيبي",
    });
    expect(Object.keys(minimal!)).toEqual(["id", "name"]);
  });
});

describe("ClientSessionHydrator prop contract", () => {
  it("only accepts user ({ id, name }) and me — never session or session.token", () => {
    expectTypeOf<keyof ClientSessionHydratorProps>().toEqualTypeOf<"user" | "me">();
    expectTypeOf<keyof ClientSessionUser>().toEqualTypeOf<"id" | "name">();
    expectTypeOf<
      ClientSessionHydratorProps["user"]
    >().toEqualTypeOf<ClientSessionUser | null>();
    expectTypeOf<
      "session" extends keyof ClientSessionHydratorProps ? true : false
    >().toEqualTypeOf<false>();
    expectTypeOf<
      "token" extends keyof ClientSessionUser ? true : false
    >().toEqualTypeOf<false>();
  });
});

describe("ServerSessionBridge", () => {
  it("passes null user and null me for guests", async () => {
    mocks.getSession.mockResolvedValue(null);

    const element = await ServerSessionBridge();

    expect(element.type).toBe(ClientSessionHydrator);
    expect(element.props).toEqual({ user: null, me: null });
    expect(Object.keys(element.props)).toEqual(["user", "me"]);
  });

  it("handles getSession failures gracefully as guest", async () => {
    mocks.getSession.mockRejectedValue(new Error("cookie read failed"));

    const element = await ServerSessionBridge();

    expect(element.type).toBe(ClientSessionHydrator);
    expect(element.props).toEqual({ user: null, me: null });
  });

  it("passes strictly { id, name } to ClientSessionHydrator and strips session token, IP, UA, and email", async () => {
    mocks.getSession.mockResolvedValue(fullServerSession);
    mocks.getCachedRequestMeSummary.mockResolvedValue(sampleMe);

    const element = await ServerSessionBridge();

    expect(element.type).toBe(ClientSessionHydrator);
    expect(Object.keys(element.props)).toEqual(["user", "me"]);
    expect(element.props.user).toEqual({
      id: "user-42",
      name: "خالد العتيبي",
    });
    expect(Object.keys(element.props.user)).toEqual(["id", "name"]);
    expect(element.props.me).toEqual(sampleMe);

    const serialized = JSON.stringify(element.props);
    expect(serialized).not.toContain(SECRET_TOKEN);
    expect(serialized).not.toContain(SECRET_SESSION_ID);
    expect(serialized).not.toContain(SECRET_IP);
    expect(serialized).not.toContain(SECRET_UA);
    expect(serialized).not.toContain(USER_EMAIL);
    expect(serialized).not.toContain('"token"');
    expect(serialized).not.toContain('"session"');
  });
});

describe("ServerAccountMenu", () => {
  it("passes strictly { id, name } to ServerSessionProvider without leaking session metadata or email", async () => {
    mocks.getSession.mockResolvedValue(fullServerSession);
    mocks.getCachedRequestMeSummary.mockResolvedValue(sampleMe);

    const element = await ServerAccountMenu();

    expect(element.type).toBe(ServerSessionProvider);
    expect(element.props.user).toEqual({
      id: "user-42",
      name: "خالد العتيبي",
    });
    expect(Object.keys(element.props.user)).toEqual(["id", "name"]);
  });
});
