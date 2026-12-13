import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import {
  clearServerSessionHint,
  ServerSessionProvider,
} from "@/lib/hooks/server-session-hint";
import { useMadarikSession } from "@/lib/hooks/use-madarik-session";
import { ClientSessionHydrator } from "./client-session-hydrator";

function SessionProbe() {
  const { user, isPending } = useMadarikSession();
  return (
    <output data-testid="session-probe">{JSON.stringify({ user, isPending })}</output>
  );
}

describe("ClientSessionHydrator & ServerSessionProvider", () => {
  beforeEach(() => {
    clearServerSessionHint();
  });

  it("hydrates useMadarikSession with strictly { id, name } and renders no token fields", () => {
    const { container } = render(
      <ServerSessionProvider user={{ id: "user-42", name: "خالد العتيبي" }}>
        <ClientSessionHydrator user={{ id: "user-42", name: "خالد العتيبي" }} />
        <SessionProbe />
      </ServerSessionProvider>,
    );

    const probe = screen.getByTestId("session-probe");
    const parsed = JSON.parse(probe.textContent ?? "{}") as {
      user: Record<string, unknown> | null;
      isPending: boolean;
    };

    expect(parsed.isPending).toBe(false);
    expect(parsed.user).toEqual({ id: "user-42", name: "خالد العتيبي" });
    expect(Object.keys(parsed.user ?? {})).toEqual(["id", "name"]);
    expect(container.innerHTML).not.toContain("token");
  });

  it("switches to guest state when hydrated with null", () => {
    render(
      <ServerSessionProvider user={null}>
        <ClientSessionHydrator user={null} />
        <SessionProbe />
      </ServerSessionProvider>,
    );

    const parsed = JSON.parse(
      screen.getByTestId("session-probe").textContent ?? "{}",
    ) as {
      user: unknown;
      isPending: boolean;
    };

    expect(parsed).toEqual({ user: null, isPending: false });
  });
});
