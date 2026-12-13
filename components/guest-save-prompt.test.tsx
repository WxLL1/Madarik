import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  trackAuthCtaClicked: vi.fn(),
}));

vi.mock("@/lib/analytics/track-analytics-event", () => ({
  trackAuthCtaClicked: mocks.trackAuthCtaClicked,
}));

import { GuestSavePrompt } from "./guest-save-prompt";

describe("GuestSavePrompt", () => {
  beforeEach(() => {
    mocks.trackAuthCtaClicked.mockReset();
  });

  it("renders the bare honest guest notice when no conversion context is passed", () => {
    render(<GuestSavePrompt />);

    expect(
      screen.getByText("سجّل الدخول لحفظ تقدّمك ونقاطك والمشاركة في لوحة الصدارة."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("renders potential XP, challenge bonus, Blitz rank, and sign-in link with ?next= preservation", async () => {
    const user = userEvent.setup();
    const onSignInClick = vi.fn((event: React.MouseEvent<HTMLAnchorElement>) => {
      event.preventDefault();
    });

    render(
      <GuestSavePrompt
        signInHref="/signin?next=/speed-blitz"
        potentialXp={95}
        challengeBonusXp={50}
        potentialBlitzRank={4}
        game="speed_blitz"
        action="claim_and_signin"
        onSignInClick={onSignInClick}
      />,
    );

    expect(screen.getByText("95")).toBeInTheDocument();
    expect(screen.getByText("50")).toBeInTheDocument();
    expect(screen.getByText("4")).toBeInTheDocument();
    expect(screen.getByText("احفظ نتيجة هذه الجولة في حسابك")).toBeInTheDocument();

    const signInLink = screen.getByRole("link", { name: "تسجيل الدخول" });
    expect(signInLink).toHaveAttribute("href", "/signin?next=/speed-blitz");

    await user.click(signInLink);
    expect(onSignInClick).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(mocks.trackAuthCtaClicked).toHaveBeenCalledWith({
        surface: "result_guest_prompt",
        action: "claim_and_signin",
        game: "speed_blitz",
      }),
    );
  });
});
