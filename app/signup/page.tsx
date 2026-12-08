import { redirect } from "next/navigation";

import { buildSignupRedirectHref } from "@/lib/auth-links";

// A pure redirect: account creation and sign-in share one OAuth screen
// (/signin). `?next=` and `?error=` are preserved so no deep link is lost.
export const instant = false;

export default async function SignUpPage({ searchParams }: PageProps<"/signup">) {
  const params = await searchParams;
  const nextParam = Array.isArray(params.next) ? params.next[0] : params.next;
  const errorParam = Array.isArray(params.error) ? params.error[0] : params.error;

  redirect(buildSignupRedirectHref(nextParam, errorParam));
}
