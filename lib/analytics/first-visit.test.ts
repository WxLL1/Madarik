import { describe, expect, it, vi } from "vitest";

import {
  FIRST_VISIT_STORAGE_KEY,
  INITIAL_VISIT_SESSION_KEY,
  isReturningVisitor,
  markFirstVisitSent,
  readFirstVisitSentAnonId,
  readFirstVisitUtmSource,
  shouldSendFirstVisit,
} from "./first-visit";

const ANON_ID = "1b671a64-40d5-491e-99b0-da01ff1f3341";
const OTHER_ANON_ID = "1b671a64-40d5-491e-99b0-da01ff1f3342";

class MemoryStorage implements Storage {
  private readonly values = new Map<string, string>();

  get length(): number {
    return this.values.size;
  }

  clear(): void {
    this.values.clear();
  }

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  key(index: number): string | null {
    return [...this.values.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

describe("shouldSendFirstVisit", () => {
  it("sends when nothing was sent before", () => {
    expect(shouldSendFirstVisit(null, ANON_ID)).toBe(true);
  });

  it("sends for a new anonymous identity", () => {
    expect(shouldSendFirstVisit(OTHER_ANON_ID, ANON_ID)).toBe(true);
  });

  it("skips when the same identity already sent it", () => {
    expect(shouldSendFirstVisit(ANON_ID, ANON_ID)).toBe(false);
  });
});

describe("readFirstVisitSentAnonId", () => {
  it("reads the stored identity from storage", () => {
    const storage = new MemoryStorage();
    storage.setItem(FIRST_VISIT_STORAGE_KEY, ANON_ID);

    expect(readFirstVisitSentAnonId({ getStorage: () => storage })).toBe(ANON_ID);
  });

  it("reads null when the marker was never written", () => {
    expect(
      readFirstVisitSentAnonId({ getStorage: () => new MemoryStorage() }),
    ).toBeNull();
  });

  it("reads null without a storage", () => {
    expect(readFirstVisitSentAnonId({ getStorage: () => undefined })).toBeNull();
  });

  it("reads null when storage throws, without crashing", () => {
    const throwing = new MemoryStorage();
    vi.spyOn(throwing, "getItem").mockImplementation(() => {
      throw new DOMException("denied");
    });

    expect(readFirstVisitSentAnonId({ getStorage: () => throwing })).toBeNull();
  });
});

describe("markFirstVisitSent", () => {
  it("writes the identity under the dedicated key", () => {
    const storage = new MemoryStorage();

    markFirstVisitSent(ANON_ID, { getStorage: () => storage });

    expect(storage.getItem(FIRST_VISIT_STORAGE_KEY)).toBe(ANON_ID);
  });

  it("does nothing without a storage", () => {
    expect(() =>
      markFirstVisitSent(ANON_ID, { getStorage: () => undefined }),
    ).not.toThrow();
  });

  it("swallows a failing write", () => {
    const throwing = new MemoryStorage();
    vi.spyOn(throwing, "setItem").mockImplementation(() => {
      throw new DOMException("quota exceeded");
    });

    expect(() =>
      markFirstVisitSent(ANON_ID, { getStorage: () => throwing }),
    ).not.toThrow();
  });

  it("writes an in-session marker strictly to sessionStorage", () => {
    const localStorage = new MemoryStorage();
    const sessionStorage = new MemoryStorage();

    markFirstVisitSent(ANON_ID, {
      getStorage: () => localStorage,
      getSessionStorage: () => sessionStorage,
    });

    expect(localStorage.getItem(FIRST_VISIT_STORAGE_KEY)).toBe(ANON_ID);
    expect(sessionStorage.getItem(INITIAL_VISIT_SESSION_KEY)).toBe("1");
    expect(
      isReturningVisitor({
        getStorage: () => localStorage,
        getSessionStorage: () => sessionStorage,
      }),
    ).toBe(false);
    expect(
      isReturningVisitor({
        getStorage: () => localStorage,
        getSessionStorage: () => new MemoryStorage(),
      }),
    ).toBe(true);
  });
});

describe("readFirstVisitUtmSource", () => {
  it("extracts safe utm_source tags and drops invalid or missing ones", () => {
    expect(readFirstVisitUtmSource("?utm_source=share")).toBe("share");
    expect(readFirstVisitUtmSource("?utm_source=whatsapp_2026")).toBe("whatsapp_2026");
    expect(readFirstVisitUtmSource("?utm_source=bad value!")).toBeUndefined();
    expect(readFirstVisitUtmSource("?foo=bar")).toBeUndefined();
    expect(readFirstVisitUtmSource("")).toBeUndefined();
  });
});
