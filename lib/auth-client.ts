import { createAuthClient } from "better-auth/react";

/**
 * Better Auth client for React components (P1.2). The base URL is inferred
 * from the current origin, so the same build works on every deployment.
 */
export const authClient = createAuthClient({
  sessionOptions: {
    refetchOnWindowFocus: false,
  },
});
