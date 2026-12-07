/**
 * Minimal client-safe user identity crossed from Next.js Server Components into
 * Client Components (`ServerSessionBridge`, `ServerSessionProvider`, and
 * `ClientSessionHydrator`). Never includes Better Auth session tokens, session
 * IDs, IP addresses, user agents, emails, or timestamps.
 */
export interface ClientSessionUser {
  readonly id: string;
  readonly name: string;
}

/**
 * Extracts strictly `{ id, name }` from a server user record so no extra fields
 * on `session.user` or `session.session` can ever serialize into RSC HTML.
 */
export function toClientSessionUser(
  user: { readonly id: string; readonly name: string } | null | undefined,
): ClientSessionUser | null {
  if (user === null || user === undefined) {
    return null;
  }

  return {
    id: user.id,
    name: user.name,
  };
}
