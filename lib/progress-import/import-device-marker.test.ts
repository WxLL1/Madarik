import { describe, expect, it, vi } from "vitest";

import { IMPORT_DEVICE_MARKER_KEY, LEGACY_STAGING_KEY } from "./import-keys";
import { markImportHandled, readImportHandled } from "./import-device-marker";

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
  key(): string | null {
    return null;
  }
  removeItem(key: string): void {
    this.values.delete(key);
  }
  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

describe("import device marker", () => {
  it("reads as unhandled on an empty storage", () => {
    expect(readImportHandled({ getStorage: () => new MemoryStorage() })).toBe(false);
  });

  it("reads as unhandled without any storage", () => {
    expect(readImportHandled({ getStorage: () => undefined })).toBe(false);
  });

  it("marks the device as handled once and discards the legacy staging copy", () => {
    const storage = new MemoryStorage();
    storage.setItem(LEGACY_STAGING_KEY, "{}");

    markImportHandled({ getStorage: () => storage });

    expect(storage.getItem(IMPORT_DEVICE_MARKER_KEY)).toBe("1");
    expect(readImportHandled({ getStorage: () => storage })).toBe(true);
    expect(storage.getItem(LEGACY_STAGING_KEY)).toBeNull();
  });

  it("treats a failing write as unhandled and a failing read as unhandled", () => {
    const failing = new MemoryStorage();
    vi.spyOn(failing, "setItem").mockImplementation(() => {
      throw new DOMException("Storage full", "QuotaExceededError");
    });
    expect(() => markImportHandled({ getStorage: () => failing })).not.toThrow();

    const unreadable = new MemoryStorage();
    vi.spyOn(unreadable, "getItem").mockImplementation(() => {
      throw new DOMException("Storage unavailable", "SecurityError");
    });
    expect(readImportHandled({ getStorage: () => unreadable })).toBe(false);
  });
});
