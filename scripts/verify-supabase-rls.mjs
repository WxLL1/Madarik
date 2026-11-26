import { randomUUID } from "node:crypto";

const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/+$/, "");
const anonKey = process.env.SUPABASE_ANON_KEY;

if (!supabaseUrl || !anonKey) {
  throw new Error(
    "Set SUPABASE_URL and SUPABASE_ANON_KEY before running the RLS verification.",
  );
}

assertAnonKey(anonKey);

await expectDenied("public puzzle reads", "puzzles?select=id&limit=1");
await expectDenied("public event reads", "events?select=id&limit=1");
await expectDenied("public event inserts", "events", {
  method: "POST",
  headers: { Prefer: "return=minimal" },
  body: JSON.stringify({
    anon_id: randomUUID(),
    event: "rls_verification",
    props: {},
  }),
});

console.log("RLS verification passed: the anon key cannot read or insert data.");

async function expectDenied(label, path, init = {}) {
  const response = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
      "Content-Type": "application/json",
      ...init.headers,
    },
  });

  const body = await response.json().catch(() => null);
  const permissionDenied =
    (response.status === 401 || response.status === 403) && body?.code === "42501";

  if (!permissionDenied) {
    throw new Error(
      `${label}: expected PostgreSQL error 42501 with HTTP 401 or 403, received ${response.status}. ${JSON.stringify(body)}`,
    );
  }

  console.log(
    `PASS: ${label} denied with HTTP ${response.status} and PostgreSQL error 42501.`,
  );
}

function assertAnonKey(key) {
  const parts = key.split(".");

  // New publishable keys are not JWTs. Other non-JWT secrets are rejected so
  // this check cannot accidentally send a service key or accept an invalid key.
  if (parts.length !== 3) {
    if (key.startsWith("sb_publishable_")) {
      return;
    }

    throw new Error(
      "SUPABASE_ANON_KEY must be a legacy anon JWT or an sb_publishable_ key.",
    );
  }

  let payload;
  try {
    payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  } catch {
    throw new Error("SUPABASE_ANON_KEY contains an invalid JWT payload.");
  }

  if (payload.role !== "anon") {
    throw new Error(
      `SUPABASE_ANON_KEY must have the anon role; received ${String(payload.role)}.`,
    );
  }
}
