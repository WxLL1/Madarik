import { redirect } from "next/navigation";

import { resolveSafeRedirect } from "@/lib/auth-links";

// Legacy route. Profiles are auto-provisioned when an account is created
// (E6.2), so no blocking "choose your name" step remains; old bookmarks and
// in-flight OAuth callbacks continue to their destination. The display name is
// edited from /profile.
export const instant = false;

export default async function CompleteProfilePage({
  searchParams,
}: PageProps<"/complete-profile">) {
  const params = await searchParams;
  const nextParam = Array.isArray(params.next) ? params.next[0] : params.next;

  redirect(resolveSafeRedirect(nextParam, "/profile"));
}
