import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  clearPendingGuestClaim,
  createPendingGuestClaim,
  PENDING_GUEST_CLAIM_STORAGE_KEY,
  PENDING_GUEST_CLAIM_TTL_MS,
  readPendingGuestClaim,
  savePendingGuestClaim,
} from "./pending-guest-claim";

class MemoryStorage implements Storage {
  private readonly store = new Map<string, string>();
  get length(): number {
    return this.store.size;
  }
  clear(): void {
    this.store.clear();
  }
  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }
  key(index: number): string | null {
    return [...this.store.keys()][index] ?? null;
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-08T12:00:00.000Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("pending-guest-claim sessionStorage helper", () => {
  it("saves, reads, and clears a valid signed claim payload strictly via sessionStorage", () => {
    const session = new MemoryStorage();
    const claim = createPendingGuestClaim({
      game: "speed_blitz",
      proof: { kind: "speed_blitz", guest_token: "signed.token" },
    });

    expect(savePendingGuestClaim(claim, { getSessionStorage: () => session })).toBe(
      true,
    );
    expect(session.getItem(PENDING_GUEST_CLAIM_STORAGE_KEY)).not.toBeNull();

    const read = readPendingGuestClaim({ getSessionStorage: () => session });
    expect(read).toEqual({ status: "ready", claim });

    clearPendingGuestClaim({ getSessionStorage: () => session });
    expect(readPendingGuestClaim({ getSessionStorage: () => session })).toEqual({
      status: "none",
    });
  });

  it("evicts expired (>15m) or corrupted entries cleanly without throwing", () => {
    const session = new MemoryStorage();
    const claim = createPendingGuestClaim({
      game: "matrix",
      proof: { kind: "claim_token", claim_token: "abc.def" },
    });
    savePendingGuestClaim(claim, { getSessionStorage: () => session });

    const expired = readPendingGuestClaim({
      getSessionStorage: () => session,
      nowMs: Date.now() + PENDING_GUEST_CLAIM_TTL_MS + 1,
    });
    expect(expired).toEqual({ status: "expired" });
    expect(session.getItem(PENDING_GUEST_CLAIM_STORAGE_KEY)).toBeNull();

    session.setItem(PENDING_GUEST_CLAIM_STORAGE_KEY, "{broken");
    expect(readPendingGuestClaim({ getSessionStorage: () => session })).toEqual({
      status: "none",
    });
    expect(session.getItem(PENDING_GUEST_CLAIM_STORAGE_KEY)).toBeNull();
  });
});
