import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  trackPwaInstallAction: vi.fn(),
}));

vi.mock("next/dynamic", () => ({
  default: () => () => null,
}));

vi.mock("@/lib/analytics/track-analytics-event", () => ({
  trackPwaInstallAction: mocks.trackPwaInstallAction,
}));

import {
  PWA_GAME_COMPLETED_SESSION_KEY,
  PWA_INSTALL_DISMISSED_KEY,
  PWA_INSTALL_ENGAGED_KEY,
} from "@/lib/pwa/install-state";
import { PwaInstallBanner } from "./pwa-install-banner";

const originalUserAgent = navigator.userAgent;
const localStorageDescriptor = Object.getOwnPropertyDescriptor(window, "localStorage");

function setUserAgent(value: string) {
  Object.defineProperty(window.navigator, "userAgent", {
    configurable: true,
    value,
  });
}

describe("PwaInstallBanner", () => {
  beforeEach(() => {
    mocks.trackPwaInstallAction.mockReset();
    if (localStorageDescriptor) {
      Object.defineProperty(window, "localStorage", localStorageDescriptor);
    }
    window.localStorage.clear();
    window.sessionStorage.clear();
    setUserAgent(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
    );
  });

  afterEach(() => {
    if (localStorageDescriptor) {
      Object.defineProperty(window, "localStorage", localStorageDescriptor);
    }
    setUserAgent(originalUserAgent);
  });

  it("stays hidden on first visit before engagement and renders after engagement on mobile", async () => {
    const user = userEvent.setup();

    const { rerender } = render(<PwaInstallBanner />);
    expect(
      screen.queryByRole("complementary", { name: "تثبيت تطبيق مدارك" }),
    ).not.toBeInTheDocument();

    window.localStorage.setItem(PWA_INSTALL_ENGAGED_KEY, "1");
    window.dispatchEvent(new StorageEvent("storage", { key: PWA_INSTALL_ENGAGED_KEY }));
    rerender(<PwaInstallBanner />);

    expect(
      await screen.findByRole("complementary", { name: "تثبيت تطبيق مدارك" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "إخفاء بطاقة التثبيت" }));
    expect(window.localStorage.getItem(PWA_INSTALL_DISMISSED_KEY)).toMatch(/^\d+$/);
    expect(
      screen.queryByRole("complementary", { name: "تثبيت تطبيق مدارك" }),
    ).not.toBeInTheDocument();
  });

  it("handles blocked window.localStorage without throwing during render or dismiss", async () => {
    const user = userEvent.setup();
    window.sessionStorage.setItem(PWA_GAME_COMPLETED_SESSION_KEY, "1");

    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() {
        throw new DOMException("Access denied", "SecurityError");
      },
    });

    expect(() => render(<PwaInstallBanner />)).not.toThrow();

    const banner = await screen.findByRole("complementary", {
      name: "تثبيت تطبيق مدارك",
    });
    expect(banner).toBeInTheDocument();

    await expect(
      user.click(screen.getByRole("button", { name: "إخفاء بطاقة التثبيت" })),
    ).resolves.not.toThrow();
    expect(
      screen.queryByRole("complementary", { name: "تثبيت تطبيق مدارك" }),
    ).not.toBeInTheDocument();
  });
});
