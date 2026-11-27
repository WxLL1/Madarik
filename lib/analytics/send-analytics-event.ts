import type { AnalyticsEvent } from "@/lib/api/event-schemas";

export interface SendAnalyticsEventOptions {
  /** Defaults to the global fetch; injectable for tests. */
  readonly fetchImplementation?: typeof fetch;
}

/**
 * Fire-and-forget delivery of one analytics event to POST /api/events. The
 * request is never awaited by the caller, and every failure — synchronous or
 * asynchronous — is swallowed: analytics must never delay or break the
 * interaction that fired it (PRD §5.5).
 */
export function sendAnalyticsEvent(
  event: AnalyticsEvent,
  { fetchImplementation = fetch }: SendAnalyticsEventOptions = {},
): void {
  try {
    void fetchImplementation("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(event),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Analytics stays invisible to the player, whatever breaks.
  }
}
