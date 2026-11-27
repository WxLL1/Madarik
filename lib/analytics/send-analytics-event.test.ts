import { describe, expect, it, vi } from "vitest";

import type { AnalyticsEvent } from "@/lib/api/event-schemas";
import { sendAnalyticsEvent } from "./send-analytics-event";

const shareClickedEvent: AnalyticsEvent = {
  anonId: "1b671a64-40d5-491e-99b0-da01ff1f3341",
  event: "share_clicked",
  props: {},
  puzzleDate: "2026-11-26",
};

describe("sendAnalyticsEvent", () => {
  it("posts the serialized event to the events route and returns immediately", () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(null, { status: 204 }));

    const result = sendAnalyticsEvent(shareClickedEvent, {
      fetchImplementation,
    });

    expect(result).toBeUndefined();
    expect(fetchImplementation).toHaveBeenCalledTimes(1);
    expect(fetchImplementation).toHaveBeenCalledWith("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(shareClickedEvent),
      keepalive: true,
    });
  });

  it("swallows an asynchronous transport failure", () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new TypeError("Failed to fetch"));

    expect(() =>
      sendAnalyticsEvent(shareClickedEvent, { fetchImplementation }),
    ).not.toThrow();
  });

  it("swallows a synchronous transport failure", () => {
    const fetchImplementation = vi.fn(() => {
      throw new TypeError("fetch is not a function");
    });

    expect(() =>
      sendAnalyticsEvent(shareClickedEvent, { fetchImplementation }),
    ).not.toThrow();
  });
});
