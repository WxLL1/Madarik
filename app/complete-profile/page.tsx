import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthScreen } from "@/components/auth/auth-screen";
import { CompleteProfileForm } from "@/components/auth/complete-profile-form";
import { displayNameSchema, resolveSafeRedirect } from "@/lib/auth-forms";
import { getSession } from "@/lib/auth-session";
import { NOINDEX_ROBOTS } from "@/lib/seo";
import { pageOpenGraph } from "@/lib/open-graph";
import { createSupabaseServiceRoleClient } from "@/lib/supabase.server";

const DESCRIPTION =
  "اختر الاسم العربي الذي يظهر على حسابك وفي لوحة الصدارة في مدارك.";

export const instant = false;

export const metadata: Metadata = {
  title: "اختيار الاسم الظاهر",
  description: DESCRIPTION,
  robots: NOINDEX_ROBOTS,
  openGraph: pageOpenGraph({
    title: "اختيار الاسم الظاهر",
    description: DESCRIPTION,
    url: "/complete-profile",
  }),
};

export default async function CompleteProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const nextParam = await searchParams.then(({ next }) =>
    Array.isArray(next) ? next[0] : next,
  );
  const target = resolveSafeRedirect(nextParam, "/profile");

  const session = await getSession();
  if (!session) {
    const signInHref =
      target !== "/profile" ? `/signin?next=${encodeURIComponent(target)}` : "/signin";
    redirect(signInHref);
  }

  const { data: profile } = await createSupabaseServiceRoleClient()
    .from("profiles")
    .select("display_name")
    .eq("id", session.user.id)
    .maybeSingle();

  // Returning players who already chose a site display name skip straight ahead.
  if (profile?.display_name && profile.display_name.trim().length > 0) {
    redirect(target);
  }

  const suggestedName = displayNameSchema.safeParse(session.user.name).success
    ? session.user.name.trim()
    : "";

  return (
    <AuthScreen title="اختر اسمك الظاهر" description={DESCRIPTION}>
      <CompleteProfileForm next={target} suggestedName={suggestedName} />
    </AuthScreen>
  );
}
