import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { GameResultSummary } from "@/lib/api/game-result";
import { GameProgressionSummary } from "./game-progression-summary";

function buildSummary(overrides: Partial<GameResultSummary> = {}): GameResultSummary {
  return {
    result_id: 1,
    base_xp: 80,
    xp_awarded: 80,
    total_xp: 420,
    streak: { current: 5, best: 9 },
    freezes_available: 1,
    freeze_used: false,
    challenge_credited: false,
    new_milestones: [],
    new_achievements: [],
    ...overrides,
  };
}

describe("GameProgressionSummary", () => {
  it("renders GuestSavePrompt with signInHref and conversion context for guests", () => {
    render(
      <GameProgressionSummary
        signedIn={false}
        summary={null}
        signInHref="/signin?next=/matrix"
        guestConversion={{ potentialXp: 40, game: "matrix" }}
      />,
    );

    expect(screen.getByText("40")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "تسجيل الدخول" })).toHaveAttribute(
      "href",
      "/signin?next=/matrix",
    );
  });

  it("renders pending state, XP awarded, freeze badge, daily challenge (+50), Arabic milestones, and achievements", () => {
    render(
      <GameProgressionSummary
        signedIn
        finishPending
        summary={buildSummary({
          xp_awarded: 130,
          freeze_used: true,
          challenge_credited: true,
          new_milestones: [14, 30],
          new_achievements: ["matrix_level_5"],
        })}
        achievementCatalog={[
          {
            key: "matrix_level_5",
            title: "ذاكرة حادة",
            description: "الوصول إلى المستوى 5",
            unlockedAt: "2026-12-09T12:00:00Z",
          },
        ]}
      />,
    );

    expect(screen.getByRole("status")).toHaveTextContent("جارٍ حفظ النتيجة…");
    expect(screen.getByText("+130")).toBeInTheDocument();
    expect(screen.getByText("استُخدِم تجميد واحد لحماية سلسلتك.")).toBeInTheDocument();
    expect(screen.getByText("+50")).toBeInTheDocument();
    expect(
      screen.getByText(
        (_, element) =>
          element?.tagName === "SPAN" &&
          !element.hasAttribute("data-slot") &&
          /إنجاز سلسلة\s+14\s+يومًا/.test(element.textContent ?? ""),
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        (_, element) =>
          element?.tagName === "SPAN" &&
          !element.hasAttribute("data-slot") &&
          /إنجاز سلسلة\s+30\s+يومًا/.test(element.textContent ?? ""),
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/إنجاز مفتوح: ذاكرة حادة/)).toBeInTheDocument();
  });

  it("displays the daily XP cap notice when base_xp > 0 but xp_awarded is 0", () => {
    render(
      <GameProgressionSummary
        signedIn
        summary={buildSummary({ base_xp: 60, xp_awarded: 0 })}
      />,
    );

    expect(screen.getByText(/وصلتَ إلى الحدّ اليومي لنقاط الخبرة/)).toBeInTheDocument();
    expect(screen.getByText("1,000")).toBeInTheDocument();
  });

  it("shows retry button only for retryable failures and links to signin on UNAUTHORIZED", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();

    const { rerender } = render(
      <GameProgressionSummary
        signedIn
        summary={null}
        finishFailure={{ code: "NETWORK_ERROR" }}
        onRetryFinish={onRetry}
      />,
    );

    const retryButton = screen.getByRole("button", { name: "أعد الحفظ" });
    await user.click(retryButton);
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(
      <GameProgressionSummary
        signedIn
        summary={null}
        finishFailure={{ code: "UNAUTHORIZED" }}
        signInHref="/signin?next=/sudoku"
        onRetryFinish={onRetry}
      />,
    );

    expect(screen.queryByRole("button", { name: "أعد الحفظ" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "تسجيل الدخول" })).toHaveAttribute(
      "href",
      "/signin?next=/sudoku",
    );
  });
});
