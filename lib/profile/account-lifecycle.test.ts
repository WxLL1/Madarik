import { describe, expect, it } from "vitest";

import {
  ACCOUNT_LIFECYCLE_MESSAGES,
  DELETE_ACCOUNT_CONFIRMATION_PHRASE,
  isDeleteConfirmationValid,
} from "@/lib/profile/account-lifecycle";

describe("isDeleteConfirmationValid", () => {
  it("accepts the exact phrase, tolerating surrounding and repeated whitespace", () => {
    expect(isDeleteConfirmationValid(DELETE_ACCOUNT_CONFIRMATION_PHRASE)).toBe(true);
    expect(isDeleteConfirmationValid("  احذف   حسابي  ")).toBe(true);
  });

  it("rejects empty, partial, different, or letter-folded input", () => {
    expect(isDeleteConfirmationValid("")).toBe(false);
    expect(isDeleteConfirmationValid("احذف")).toBe(false);
    expect(isDeleteConfirmationValid("احذف حسابك")).toBe(false);
    expect(isDeleteConfirmationValid("delete my account")).toBe(false);
    expect(isDeleteConfirmationValid("احذف حسابي!")).toBe(false);
  });
});

describe("ACCOUNT_LIFECYCLE_MESSAGES", () => {
  it("never leaks English text or Arabic-Indic digits", () => {
    for (const message of Object.values(ACCOUNT_LIFECYCLE_MESSAGES)) {
      expect(message).not.toMatch(/[A-Za-z]/);
      expect(message).not.toMatch(/[٠-٩۰-۹]/);
    }
  });
});
