import { describe, expect, it } from "vitest";

import {
  describeAuthError,
  resolveSafeRedirect,
  signInSchema,
  signUpSchema,
} from "@/lib/auth-forms";

describe("signInSchema", () => {
  it("accepts a well-formed sign-in payload", () => {
    const parsed = signInSchema.safeParse({
      email: "user@example.com",
      password: "كلمة-المرور-1",
    });

    expect(parsed.success).toBe(true);
  });

  it("rejects a malformed email with the Arabic message", () => {
    const parsed = signInSchema.safeParse({
      email: "not-an-email",
      password: "x",
    });

    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(
        parsed.error.issues.some((issue) =>
          issue.message.includes("بريدًا إلكترونيًا صحيحًا"),
        ),
      ).toBe(true);
    }
  });

  it("rejects an empty password instead of hitting the server", () => {
    const parsed = signInSchema.safeParse({
      email: "user@example.com",
      password: "",
    });

    expect(parsed.success).toBe(false);
  });
});

describe("signUpSchema", () => {
  const valid = {
    name: "عبد الله",
    email: "user@example.com",
    password: "كلمة-مرور-طويلة-1",
  };

  it("accepts a valid Arabic sign-up payload", () => {
    expect(signUpSchema.safeParse(valid).success).toBe(true);
  });

  it("trims surrounding whitespace in the name", () => {
    const parsed = signUpSchema.parse({ ...valid, name: "  عبد الله  " });

    expect(parsed.name).toBe("عبد الله");
  });

  it("requires the display name to be MSA Arabic", () => {
    const parsed = signUpSchema.safeParse({ ...valid, name: "Abdullah" });

    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(
        parsed.error.issues.some((issue) => issue.message.includes("بالعربية")),
      ).toBe(true);
    }
  });

  it("enforces the 8-character minimum matching Better Auth", () => {
    const parsed = signUpSchema.safeParse({ ...valid, password: "قصير1" });

    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(
        parsed.error.issues.some((issue) => issue.message.includes("8 محارف")),
      ).toBe(true);
    }
  });
});

describe("describeAuthError", () => {
  it("maps known codes to Arabic messages", () => {
    expect(describeAuthError({ code: "INVALID_EMAIL_OR_PASSWORD", status: 401 })).toBe(
      "البريد الإلكتروني أو كلمة المرور غير صحيحين.",
    );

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
    expect(describeAuthError({ status: 401 })).toContain("غير صحيحين");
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
