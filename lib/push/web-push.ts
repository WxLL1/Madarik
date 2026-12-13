import {
  createCipheriv,
  createECDH,
  createPrivateKey,
  hkdfSync,
  randomBytes,
  sign,
  type KeyObject,
} from "node:crypto";

import { isSafePushEndpointUrl } from "@/lib/push/push-schemas";

export interface VapidCredentials {
  readonly publicKey: string;
  readonly privateKey: string;
  readonly subject: string;
}

export interface PushDeliveryTarget {
  readonly endpoint: string;
  readonly p256dh: string;
  readonly auth: string;
}

export type PushSendOutcome = "sent" | "gone" | "failed";

export interface PushSendResult {
  readonly status: PushSendOutcome;
  readonly httpStatus: number | null;
}

export function encodeBase64Url(data: Uint8Array | Buffer): string {
  return Buffer.from(data)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

export function decodeBase64Url(value: string): Buffer {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padding =
    normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + padding, "base64");
}

function buildVapidPrivateKeyObject(
  publicKeyBase64Url: string,
  privateKeyBase64Url: string,
): KeyObject {
  const pub = decodeBase64Url(publicKeyBase64Url);
  const priv = decodeBase64Url(privateKeyBase64Url);

  if (pub.length !== 65 || pub[0] !== 0x04 || priv.length !== 32) {
    throw new RangeError("Invalid P-256 VAPID keypair dimensions.");
  }

  return createPrivateKey({
    key: {
      kty: "EC",
      crv: "P-256",
      x: encodeBase64Url(pub.subarray(1, 33)),
      y: encodeBase64Url(pub.subarray(33, 65)),
      d: encodeBase64Url(priv),
    },
    format: "jwk",
  });
}

/** Builds a VAPID `Authorization` header (RFC 8292 ES256 JWT + raw key). */
export function buildVapidAuthorizationHeader(
  endpoint: string,
  vapid: VapidCredentials,
  nowMs: number = Date.now(),
): string {
  const origin = new URL(endpoint).origin;
  const headerB64 = encodeBase64Url(
    Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" }), "utf8"),
  );
  const expSeconds = Math.floor(nowMs / 1000) + 12 * 60 * 60;
  const payloadB64 = encodeBase64Url(
    Buffer.from(
      JSON.stringify({
        aud: origin,
        exp: expSeconds,
        sub: vapid.subject,
      }),
      "utf8",
    ),
  );

  const signingInput = `${headerB64}.${payloadB64}`;
  const keyObj = buildVapidPrivateKeyObject(vapid.publicKey, vapid.privateKey);
  const rawSignature = sign("sha256", Buffer.from(signingInput, "utf8"), {
    key: keyObj,
    dsaEncoding: "ieee-p1363",
  });

  const jwt = `${signingInput}.${encodeBase64Url(rawSignature)}`;
  return `vapid t=${jwt}, k=${vapid.publicKey}`;
}

/**
 * Encrypts a UTF-8 push payload using RFC 8291 (`aes128gcm`) content encoding
 * with an ephemeral P-256 ECDH keypair and HKDF-SHA256 key schedule.
 */
export function encryptWebPushPayload(
  plaintextUtf8: string,
  subscriberKeys: { readonly p256dh: string; readonly auth: string },
  options?: { readonly salt?: Buffer },
): Buffer {
  const uaPublic = decodeBase64Url(subscriberKeys.p256dh);
  const authSecret = decodeBase64Url(subscriberKeys.auth);

  if (uaPublic.length !== 65 || uaPublic[0] !== 0x04) {
    throw new RangeError("Invalid subscriber p256dh public key.");
  }
  if (authSecret.length !== 16) {
    throw new RangeError("Invalid subscriber auth secret.");
  }

  const salt = options?.salt ?? randomBytes(16);
  if (salt.length !== 16) {
    throw new RangeError("Salt must be 16 bytes.");
  }

  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const sharedSecret = ecdh.computeSecret(uaPublic);

  const keyInfo = Buffer.concat([
    Buffer.from("WebPush: info\0", "utf8"),
    uaPublic,
    asPublic,
  ]);
  const ikm = Buffer.from(hkdfSync("sha256", sharedSecret, authSecret, keyInfo, 32));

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
    hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: nonce\0", "utf8"), 12),
  );

  // Single-record payload padded with 0x02 delimiter per RFC 8188 §2.
  const paddedPlaintext = Buffer.concat([
    Buffer.from(plaintextUtf8, "utf8"),
    Buffer.from([0x02]),
  ]);

  const cipher = createCipheriv("aes-128-gcm", cek, nonce);
  const encrypted = Buffer.concat([cipher.update(paddedPlaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();

  const header = Buffer.alloc(16 + 4 + 1 + asPublic.length);
  salt.copy(header, 0);
  header.writeUInt32BE(4096, 16);
  header.writeUInt8(asPublic.length, 20);
  asPublic.copy(header, 21);

  return Buffer.concat([header, encrypted, authTag]);
}

export interface SendWebPushOptions {
  readonly fetchImplementation?: typeof fetch;
  readonly ttlSeconds?: number;
  readonly nowMs?: number;
  readonly timeoutMs?: number;
}

/**
 * Encrypts and delivers a single Web Push notification, classifying HTTP 2xx as
 * `"sent"`, 404/410 as `"gone"` (stale subscription), and everything else as `"failed"`.
 */
export async function sendWebPushNotification(
  target: PushDeliveryTarget,
  payload: unknown,
  vapid: VapidCredentials,
  options: SendWebPushOptions = {},
): Promise<PushSendResult> {
  if (!isSafePushEndpointUrl(target.endpoint)) {
    return { status: "gone", httpStatus: null };
  }

  const fetchImpl = options.fetchImplementation ?? fetch;
  const ttlSeconds = options.ttlSeconds ?? 4 * 60 * 60;
  const timeoutMs = options.timeoutMs ?? 8_000;

  let body: Buffer;
  let authorization: string;
  try {
    const jsonPayload = JSON.stringify(payload);
    body = encryptWebPushPayload(jsonPayload, {
      p256dh: target.p256dh,
      auth: target.auth,
    });
    authorization = buildVapidAuthorizationHeader(
      target.endpoint,
      vapid,
      options.nowMs,
    );
  } catch {
    return { status: "gone", httpStatus: null };
  }

  try {
    const response = await fetchImpl(target.endpoint, {
      method: "POST",
      headers: {
        TTL: String(ttlSeconds),
        Urgency: "normal",
        Authorization: authorization,
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
      },
      body: new Uint8Array(body),
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (response.status >= 200 && response.status < 300) {
      return { status: "sent", httpStatus: response.status };
    }
    if (response.status === 404 || response.status === 410) {
      return { status: "gone", httpStatus: response.status };
    }
    return { status: "failed", httpStatus: response.status };
  } catch {
    return { status: "failed", httpStatus: null };
  }
}
