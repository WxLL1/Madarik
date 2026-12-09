import { describe, expect, it } from "vitest";

import { formatArabicPushHour, urlBase64ToUint8Array } from "./client-push";

describe("client Web Push helpers", () => {
  it("decodes base64url VAPID keys cleanly into Uint8Array", () => {
    const decoded = urlBase64ToUint8Array("SGVsbG8");
    expect(Array.from(decoded)).toEqual([72, 101, 108, 108, 111]);
  });

  it("formats push hours in MSA with Western digits", () => {
    expect(formatArabicPushHour(0)).toEqual({
      numberText: "12:00",
      suffix: "منتصف الليل",
    });
    expect(formatArabicPushHour(9)).toEqual({
      numberText: "9:00",
      suffix: "صباحًا",
    });
    expect(formatArabicPushHour(12)).toEqual({
      numberText: "12:00",
      suffix: "ظهرًا",
    });
    expect(formatArabicPushHour(20)).toEqual({
      numberText: "8:00",
      suffix: "مساءً",
    });
  });
});
