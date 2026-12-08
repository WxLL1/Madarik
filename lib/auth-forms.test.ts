import { describe, expect, it } from "vitest";

import {
  buildAuthHref,
  buildSignupRedirectHref,
  describeAuthError,
  displayNameSchema,
  isAutoProvisionedDisplayName,
  isFreshSessionAuthError,
  isValidIanaTimezone,
  profileUpdateSchema,
  resolveProvisionedDisplayName,
  resolveSafeRedirect,
  timezoneSchema,
} from "@/lib/auth-forms";

describe("displayNameSchema", () => {
  it("accepts a valid Arabic display name with optional Western digits and spaces", () => {
    expect(displayNameSchema.safeParse("عبد الله").success).toBe(true);
    expect(displayNameSchema.safeParse("سارة 7").success).toBe(true);
    expect(displayNameSchema.safeParse("لاعب 4821").success).toBe(true);
  });

  it("trims surrounding whitespace and collapses consecutive ASCII spaces", () => {
    expect(displayNameSchema.parse("  عبد   الله  ")).toBe("عبد الله");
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

  it("rejects Bidi overrides, zero-width characters, control characters, and spoofed strings", () => {
    const unsafeSamples = [
      "عبد الله\u202E", // RLO bidi override
      "\u202Dسارة", // LRO bidi override
      "سارة\u2066علي\u2069", // Bidi isolates
      "سارة\u200F", // RLM
      "سارة\u200E", // LRM
      "سارة\u061C", // Arabic letter mark
      "سارة\u200B", // Zero-width space
      "سارة\u200Cعلي", // ZWNJ
      "سارة\u200Dعلي", // ZWJ
      "سارة\uFEFF", // BOM
      "سارة\u00A0علي", // NBSP spoofing space
      "سارة\nعلي", // Control newline
      "سارة Ahmed", // Mixed Latin spoofing
      "سارة\u0430", // Cyrillic homoglyph
      "سارة ١٢", // Arabic-Indic digits
      "ســـارة", // Tatweel elongation
      "سارة_1", // Underscore / punctuation
      "سارة 🔥", // Emoji
      "12345", // Digits only
      "أ1", // Single Arabic letter + digit
    ];

    for (const sample of unsafeSamples) {
      expect(displayNameSchema.safeParse(sample).success, sample).toBe(false);
    }
  });
});

describe("resolveProvisionedDisplayName", () => {
  it("keeps valid Arabic provider names and salvages tashkeel variants", () => {
    expect(resolveProvisionedDisplayName("  سارة  ", "user-1")).toBe("سارة");
    expect(resolveProvisionedDisplayName("مُحَمَّد عبد الله", "user-1")).toBe(
      "محمد عبد الله",
    );
  });

  it("falls back to a deterministic Arabic alias for Latin or spoofed provider names", () => {
    const first = resolveProvisionedDisplayName("Abdullah", "user-abc-123");
    const second = resolveProvisionedDisplayName("octocat\u202E", "user-abc-123");
    const third = resolveProvisionedDisplayName("", "user-xyz-789");

    expect(first).toBe(second);
    expect(first).toMatch(/^لاعب [0-9]{4}$/);
    expect(third).toMatch(/^لاعب [0-9]{4}$/);
    expect(isAutoProvisionedDisplayName(first)).toBe(true);
    expect(isAutoProvisionedDisplayName("عبد الله")).toBe(false);
    expect(displayNameSchema.safeParse(first).success).toBe(true);
    expect(displayNameSchema.safeParse(third).success).toBe(true);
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
  it("maps known codes (including lowercase OAuth query codes and session freshness) to Arabic messages", () => {
    expect(describeAuthError({ code: "OAUTH_ACCESS_DENIED", status: 400 })).toContain(
      "إلغاء",
    );
    expect(describeAuthError({ code: "access_denied" })).toContain("إلغاء");
    expect(describeAuthError({ code: "account_not_linked" })).toContain(
      "طريقة دخول أخرى",
    );
    expect(describeAuthError({ code: "email_does_not_match" })).toContain("لا يطابق");
    expect(
      describeAuthError({ code: "account_already_linked_to_different_user" }),
    ).toContain("مرتبط بالفعل");
    expect(describeAuthError({ code: "session_expired" })).toContain("تسجيل دخول حديث");
    expect(isFreshSessionAuthError({ code: "session_expired" })).toBe(true);
    expect(isFreshSessionAuthError({ code: "SESSION_NOT_FRESH" })).toBe(true);
    expect(isFreshSessionAuthError({ code: "access_denied" })).toBe(false);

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

describe("buildSignupRedirectHref", () => {
  it("sends /signup to the unified /signin screen preserving a safe next and the OAuth error", () => {
    expect(buildSignupRedirectHref(undefined, undefined)).toBe("/signin");
    expect(buildSignupRedirectHref("/sudoku", undefined)).toBe("/signin?next=/sudoku");
    expect(buildSignupRedirectHref("/sudoku", "access_denied")).toBe(
      "/signin?next=/sudoku&error=access_denied",
    );
    expect(buildSignupRedirectHref(undefined, "account_not_linked")).toBe(
      "/signin?error=account_not_linked",
    );
  });

  it("drops unsafe or loop-prone next values", () => {
    expect(buildSignupRedirectHref("//evil.example", undefined)).toBe("/signin");
    expect(buildSignupRedirectHref("/signup", undefined)).toBe("/signin");
    expect(buildSignupRedirectHref("/complete-profile", "x")).toBe("/signin?error=x");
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
