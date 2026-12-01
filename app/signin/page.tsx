import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthScreen } from "@/components/auth/auth-screen";
import { SignInForm } from "@/components/auth/signin-form";
import type { SocialProvider } from "@/components/auth/social-buttons";
import { getSession } from "@/lib/auth-session";
import { resolveSafeRedirect } from "@/lib/auth-forms";
import { getServerEnv, resolveSocialProviders } from "@/lib/env.server";
import { pageOpenGraph } from "@/lib/open-graph";

const DESCRIPTION =
  "سجّل الدخول لحفظ تقدّمك ونقاطك والمشاركة في لوحة الصدارة. يمكنك اللعب زائرًا دون حفظ.";

// The whole page is a session decision (bounce signed-in users, resolve ?next=)
// — a blocking route per the Cache Components migration guide; nothing here
// can belong to a shared static shell.
export const instant = false;

export const metadata: Metadata = {
  title: "تسجيل الدخول",
  description: DESCRIPTION,
  openGraph: pageOpenGraph({
    title: "تسجيل الدخول",
    description: DESCRIPTION,
    url: "/signin",
  }),
};

export default async function SignInPage({ searchParams }: PageProps<"/signin">) {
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
    target !== "/profile" ? `/signup?next=${encodeURIComponent(target)}` : "/signup";

  return (
    <AuthScreen
      title="تسجيل الدخول"
      description={DESCRIPTION}
      switchHref={switchHref}
      switchQuestion="ليس لديك حساب؟"
      switchAction="أنشئ حسابًا جديدًا"
    >
      <SignInForm providers={providers} next={target} />
    </AuthScreen>
  );
}
