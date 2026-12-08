import { readFileSync } from "node:fs";
import { join } from "node:path";
import { connection } from "next/server";

import { buildServiceWorkerScript } from "@/lib/pwa/service-worker-script";

let cachedBuildId: string | null = null;

function resolveBuildId(): string {
  if (cachedBuildId !== null) {
    return cachedBuildId;
  }

  try {
    const diskBuildId = readFileSync(
      join(process.cwd(), ".next", "BUILD_ID"),
      "utf8",
    ).trim();
    if (diskBuildId.length > 0) {
      cachedBuildId = diskBuildId;
      return cachedBuildId;
    }
  } catch {
    // Development runs or environments without .next/BUILD_ID fall back to deploy metadata.
  }

  cachedBuildId =
    process.env.VERCEL_DEPLOYMENT_ID ??
    process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) ??
    process.env.NEXT_BUILD_ID ??
    "dev";

  return cachedBuildId;
}

/**
 * Dynamic `/sw.js` route handler stamping `CACHE_NAME` with the active build
 * identifier so new deployments cleanly purge stale `/_next/static/*` caches.
 */
export async function GET(): Promise<Response> {
  await connection();
  const body = buildServiceWorkerScript(resolveBuildId());

  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-cache, no-store, must-revalidate",
      "Content-Security-Policy": "default-src 'self'; script-src 'self'",
      "Service-Worker-Allowed": "/",
    },
  });
}
