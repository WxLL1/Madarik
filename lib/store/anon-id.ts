import { z } from "zod";

export const anonIdSchema = z.uuid();

function formatUuidV4(bytes: Uint8Array): string {
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20, 32),
  ].join("-");
}

/**
 * Returns a cryptographically random RFC 4122 version 4 UUID. Browsers only
 * expose `crypto.randomUUID` in secure contexts, so a phone opening the dev
 * server over the LAN falls back to `crypto.getRandomValues` with the same
 * version and variant bits instead of failing to start.
 */
export function generateAnonId(): string {
  const cryptoApi: Partial<Crypto> | undefined = globalThis.crypto;

  if (typeof cryptoApi?.randomUUID === "function") {
    return anonIdSchema.parse(cryptoApi.randomUUID());
  }

  if (typeof cryptoApi?.getRandomValues === "function") {
    const bytes = cryptoApi.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    return anonIdSchema.parse(formatUuidV4(bytes));
  }

  throw new Error("Web Crypto is unavailable; cannot generate an anonymous ID.");
}
