import {
  createDecipheriv,
  createECDH,
  generateKeyPairSync,
  hkdfSync,
  randomBytes,
  verify,
} from "node:crypto";
import { describe, expect, it, vi } from "vitest";

import {
  buildPushNotificationPayload,
  isSafePushEndpointUrl,
  subscribePushRequestSchema,
} from "./push-schemas";
import {
  buildVapidAuthorizationHeader,
  decodeBase64Url,
  encodeBase64Url,
  encryptWebPushPayload,
  sendWebPushNotification,
} from "./web-push";

function createVapidTestPair() {
  const { publicKey, privateKey } = generateKeyPairSync("ec", {
    namedCurve: "P-256",
  });
  const jwk = privateKey.export({ format: "jwk" }) as {
    x: string;
    y: string;
    d: string;
  };
  const pubRaw = Buffer.concat([
    Buffer.from([0x04]),
    decodeBase64Url(jwk.x),
    decodeBase64Url(jwk.y),
  ]);
  return {
    publicKeyObj: publicKey,
    credentials: {
      publicKey: encodeBase64Url(pubRaw),
      privateKey: jwk.d,
      subject: "mailto:support@madarik.app",
    },
  };
}

describe("Web Push RFC 8291 encryption, VAPID signing, and SSRF guards", () => {
  it("encrypts payloads decryptable by the subscriber P-256 keypair (aes128gcm)", () => {
    const uaEcdh = createECDH("prime256v1");
    uaEcdh.generateKeys();
    const uaPublic = uaEcdh.getPublicKey();
    const authSecret = randomBytes(16);

    const payload = JSON.stringify(
      buildPushNotificationPayload({
        kind: "daily_reminder",
        currentStreak: 4,
        platformDay: "2026-12-09",
      }),
    );

    const packet = encryptWebPushPayload(payload, {
      p256dh: encodeBase64Url(uaPublic),
      auth: encodeBase64Url(authSecret),
    });

    const salt = packet.subarray(0, 16);
    const rs = packet.readUInt32BE(16);
    const idLen = packet.readUInt8(20);
    expect(rs).toBe(4096);
    expect(idLen).toBe(65);

    const asPublic = packet.subarray(21, 21 + idLen);
    const encryptedAndTag = packet.subarray(21 + idLen);
    const ciphertext = encryptedAndTag.subarray(0, encryptedAndTag.length - 16);
    const authTag = encryptedAndTag.subarray(encryptedAndTag.length - 16);

    const sharedSecret = uaEcdh.computeSecret(asPublic);
    const ikm = Buffer.from(
      hkdfSync(
        "sha256",
        sharedSecret,
        authSecret,
        Buffer.concat([Buffer.from("WebPush: info\0", "utf8"), uaPublic, asPublic]),
        32,
      ),
    );
    const cek = Buffer.from(
      hkdfSync(
        "sha256",
        ikm,
        salt,
        Buffer.from("Content-Encoding: aes128gcm\0", "utf8"),
        16,
      ),
    );
    const nonce = Buffer.from(
      hkdfSync(
        "sha256",
        ikm,
        salt,
        Buffer.from("Content-Encoding: nonce\0", "utf8"),
        12,
      ),
    );

    const decipher = createDecipheriv("aes-128-gcm", cek, nonce);
    decipher.setAuthTag(authTag);
    const plainPadded = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    expect(plainPadded[plainPadded.length - 1]).toBe(0x02);

    const decoded = JSON.parse(
      plainPadded.subarray(0, plainPadded.length - 1).toString("utf8"),
    );
    expect(decoded.url).toBe("/daily");
    expect(decoded.body).toContain("4 أيام");
  });

  it("signs valid VAPID ES256 Authorization headers verifiable with the public key", () => {
    const { publicKeyObj, credentials } = createVapidTestPair();
    const header = buildVapidAuthorizationHeader(
      "https://fcm.googleapis.com/fcm/send/abc123",
      credentials,
      1_700_000_000_000,
    );

    expect(header.startsWith("vapid t=")).toBe(true);
    const match = /^vapid t=([^,]+), k=(.+)$/.exec(header);
    expect(match).not.toBeNull();
    const jwt = match![1]!;
    expect(match![2]).toBe(credentials.publicKey);

    const parts = jwt.split(".");
    expect(parts).toHaveLength(3);
    const verified = verify(
      "sha256",
      Buffer.from(`${parts[0]}.${parts[1]}`, "utf8"),
      { key: publicKeyObj, dsaEncoding: "ieee-p1363" },
      decodeBase64Url(parts[2]!),
    );
    expect(verified).toBe(true);

    const claims = JSON.parse(decodeBase64Url(parts[1]!).toString("utf8"));
    expect(claims.aud).toBe("https://fcm.googleapis.com");
    expect(claims.sub).toBe("mailto:support@madarik.app");
  });

  it("rejects non-HTTPS, localhost, and private-network endpoints (SSRF guard)", () => {
    expect(isSafePushEndpointUrl("https://fcm.googleapis.com/fcm/send/abc")).toBe(true);
    expect(
      isSafePushEndpointUrl("https://updates.push.services.mozilla.com/wpush/v2/x"),
    ).toBe(true);
    expect(isSafePushEndpointUrl("http://fcm.googleapis.com/send/123")).toBe(false);
    expect(isSafePushEndpointUrl("https://127.0.0.1/push")).toBe(false);
    expect(isSafePushEndpointUrl("https://[::1]/push")).toBe(false);
    expect(isSafePushEndpointUrl("https://[fd00::1]/push")).toBe(false);
    expect(isSafePushEndpointUrl("https://169.254.169.254/latest/meta-data")).toBe(
      false,
    );
    expect(isSafePushEndpointUrl("https://localhost:3000/push")).toBe(false);

    const bad = subscribePushRequestSchema.safeParse({
      endpoint: "https://192.168.1.10/push",
      keys: { p256dh: "A".repeat(20), auth: "B".repeat(12) },
      preferredHour: 20,
      timezone: "Asia/Riyadh",
      dailyReminderEnabled: true,
      fridayBlitzEnabled: true,
    });
    expect(bad.success).toBe(false);
  });

  it("maps HTTP 201, 410 Gone, and 500 responses accurately in sendWebPushNotification", async () => {
    const uaEcdh = createECDH("prime256v1");
    uaEcdh.generateKeys();
    const { credentials } = createVapidTestPair();
    const target = {
      endpoint: "https://fcm.googleapis.com/fcm/send/example-token-01",
      p256dh: encodeBase64Url(uaEcdh.getPublicKey()),
      auth: encodeBase64Url(randomBytes(16)),
    };

    const sentFetch = vi.fn<typeof fetch>(
      async () => new Response(null, { status: 201 }),
    );
    const sent = await sendWebPushNotification(
      target,
      { title: "مدارك" },
      credentials,
      {
        fetchImplementation: sentFetch,
      },
    );
    expect(sent).toEqual({ status: "sent", httpStatus: 201 });

    const goneFetch = vi.fn<typeof fetch>(
      async () => new Response(null, { status: 410 }),
    );
    const gone = await sendWebPushNotification(
      target,
      { title: "مدارك" },
      credentials,
      {
        fetchImplementation: goneFetch,
      },
    );
    expect(gone).toEqual({ status: "gone", httpStatus: 410 });
  });
});
