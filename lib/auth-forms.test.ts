import { describe, expect, it } from "vitest";

import {
  buildAuthHref,
  describeAuthError,
  displayNameSchema,
  isValidIanaTimezone,
  profileUpdateSchema,
  resolveSafeRedirect,
  timezoneSchema,
} from "@/lib/auth-forms";

describe("displayNameSchema", () => {
  it("accepts a valid Arabic display name", () => {
    expect(displayNameSchema.safeParse("عبد الله").success).toBe(true);
  });

  it("trims surrounding whitespace in the display name", () => {
    expect(displayNameSchema.parse("  عبد الله  ")).toBe("عبد الله");
  });

  it("rejects names shorter than 2 characters", () => {
    const parsed = displayNameSchema.safeParse("ع");
    expect(parsed.success).toBe(false);
  });

  it("requires the display name to contain Arabic letters", () => {
    const parsed = displayNameSchema.safeParse("Abdullah");
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(
        parsed.error.issues.some((issue) => issue.message.includes("بالعربية")),
      ).toBe(true);
    }
  });
});

describe("timezoneSchema", () => {
  it("accepts valid IANA timezones", () => {
    expect(isValidIanaTimezone("Asia/Riyadh")).toBe(true);
    expect(timezoneSchema.safeParse("Asia/Riyadh").success).toBe(true);
    expect(timezoneSchema.safeParse("Europe/London").success).toBe(true);
  });

  it("rejects invalid timezones", () => {
    expect(isValidIanaTimezone("Not/A_Timezone")).toBe(false);
    expect(timezoneSchema.safeParse("Not/A_Timezone").success).toBe(false);
  });
});

describe("profileUpdateSchema", () => {
  it("accepts displayName with optional timezone", () => {
    expect(
      profileUpdateSchema.safeParse({
        displayName: "سارة",
        timezone: "Asia/Riyadh",
      }).success,
    ).toBe(true);
    expect(profileUpdateSchema.safeParse({ displayName: "سارة" }).success).toBe(true);
  });

  it("rejects unknown extra fields", () => {
    expect(
      profileUpdateSchema.safeParse({ displayName: "سارة", extra: "bad" }).success,
    ).toBe(false);
  });
});

describe("describeAuthError", () => {
  it("maps known codes (including lowercase OAuth query codes) to Arabic messages", () => {
    expect(describeAuthError({ code: "OAUTH_ACCESS_DENIED", status: 400 })).toContain(
      "إلغاء",
    );
    expect(describeAuthError({ code: "access_denied" })).toContain("إلغاء");
    expect(describeAuthError({ code: "account_not_linked" })).toContain("غير مرتبط");

    expect(
      describeAuthError({
        code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL",
        status: 422,
      }),
    ).toContain("مسجَّل مسبقًا");
  });

  it("maps a bare 429 (rate limiting has no code) to the retry message", () => {
    expect(describeAuthError({ status: 429 })).toContain("محاولات كثيرة");
  });

  it("maps a bare 401 to the credentials message", () => {
    expect(describeAuthError({ status: 401 })).toContain("غير صحيحة");
  });

  it("maps server failures to the server message", () => {
    expect(describeAuthError({ code: "FAILED_TO_CREATE_USER", status: 500 })).toContain(
      "تعذّر إنشاء الحساب",
    );
    expect(describeAuthError({ status: 503 })).toContain("الخادم");
  });

  it("never leaks the raw English message for unknown errors", () => {
    expect(describeAuthError({ code: "SOMETHING_ELSE", status: 400 })).toContain(
      "تعذّر إكمال العملية",
    );
    expect(describeAuthError(null)).toContain("تعذّر إكمال العملية");
  });
});

describe("resolveSafeRedirect", () => {
  it("returns the fallback for null, empty, or external values", () => {
    expect(resolveSafeRedirect(null)).toBe("/");
    expect(resolveSafeRedirect("")).toBe("/");
    expect(resolveSafeRedirect("https://evil.example")).toBe("/");
    expect(resolveSafeRedirect("//evil.example")).toBe("/");
    expect(resolveSafeRedirect("/\\evil.example")).toBe("/");
  });

  it("keeps internal paths", () => {
    expect(resolveSafeRedirect("/daily")).toBe("/daily");
    expect(resolveSafeRedirect("/profile")).toBe("/profile");
    expect(resolveSafeRedirect("/daily", "/")).toBe("/daily");
  });
});

describe("buildAuthHref", () => {
  it("appends ?next=<currentPath> for public and game routes", () => {
    expect(buildAuthHref("/signin", "/")).toBe("/signin?next=/");
    expect(buildAuthHref("/signin", "/sudoku")).toBe("/signin?next=/sudoku");
    expect(buildAuthHref("/signup", "/speed-blitz")).toBe("/signup?next=/speed-blitz");
  });

  it("omits ?next= on auth and offline routes to prevent redirect loops", () => {
    expect(buildAuthHref("/signin", "/signin")).toBe("/signin");
    expect(buildAuthHref("/signup", "/signin")).toBe("/signup");
    expect(buildAuthHref("/signin", "/signup")).toBe("/signin");
    expect(buildAuthHref("/signin", "/complete-profile")).toBe("/signin");
    expect(buildAuthHref("/signin", "/offline")).toBe("/signin");
    expect(buildAuthHref("/signin", null)).toBe("/signin");
    expect(buildAuthHref("/signin", "//evil.example")).toBe("/signin");
  });
});
