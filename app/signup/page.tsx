import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthScreen } from "@/components/auth/auth-screen";
import { SignUpForm } from "@/components/auth/signup-form";
import type { SocialProvider } from "@/components/auth/social-buttons";
import { getSession } from "@/lib/auth-session";
import { resolveSafeRedirect } from "@/lib/auth-forms";
import { getServerEnv, resolveSocialProviders } from "@/lib/env.server";
import { pageOpenGraph } from "@/lib/open-graph";

const DESCRIPTION = "أنشئ حسابًا لحفظ تقدّمك ونقاطك وسلسلتك والمشاركة في لوحة الصدارة.";

// The whole page is a session decision (bounce signed-in users, resolve ?next=)
// — a blocking route per the Cache Components migration guide; nothing here
// can belong to a shared static shell.
export const instant = false;

export const metadata: Metadata = {
  title: "إنشاء حساب",
  description: DESCRIPTION,
  openGraph: pageOpenGraph({
    title: "إنشاء حساب",
    description: DESCRIPTION,
    url: "/signup",
  }),
};

export default async function SignUpPage({ searchParams }: PageProps<"/signup">) {
  // ?next= may arrive as a repeated param; the first value wins.
  const nextParam = await searchParams.then(({ next }) =>
    Array.isArray(next) ? next[0] : next,
  );
  const target = resolveSafeRedirect(nextParam, "/profile");

  // Already signed in? Straight to the target, the form has nothing to offer.
  const session = await getSession();
  if (session) {
    redirect(target);
  }

  // Only provider names cross the client boundary — never the credentials.
  const socialProviders = resolveSocialProviders(getServerEnv());
  const providers: SocialProvider[] = [
    ...(socialProviders.google ? (["google"] as const) : []),
    ...(socialProviders.github ? (["github"] as const) : []),
  ];

  const switchHref =
    target !== "/profile" ? `/signin?next=${encodeURIComponent(target)}` : "/signin";

  return (
    <AuthScreen
      title="إنشاء حساب"
      description={DESCRIPTION}
      switchHref={switchHref}
      switchQuestion="لديك حساب بالفعل؟"
      switchAction="سجّل الدخول"
    >
      <SignUpForm providers={providers} next={target} />
    </AuthScreen>
  );
}
