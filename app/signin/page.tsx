import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthScreen } from "@/components/auth/auth-screen";
import {
  SocialButtons,
  type SocialProviderOption,
} from "@/components/auth/social-buttons";
import { getSession } from "@/lib/auth-session";
import { describeAuthError, resolveSafeRedirect } from "@/lib/auth-forms";
import { getServerEnv, resolveSocialProviders } from "@/lib/env.server";
import { NOINDEX_ROBOTS } from "@/lib/seo";
import { pageOpenGraph } from "@/lib/open-graph";

const DESCRIPTION =
  "سجّل الدخول عبر Google أو GitHub لحفظ تقدّمك ونقاطك والمشاركة في لوحة الصدارة. يمكنك اللعب زائرًا دون حفظ.";

// The whole page is a session decision (bounce signed-in users, resolve ?next=)
// — a blocking route per the Cache Components migration guide; nothing here
// can belong to a shared static shell.
export const instant = false;

export const metadata: Metadata = {
  title: "تسجيل الدخول",
  description: DESCRIPTION,
  robots: NOINDEX_ROBOTS,
  openGraph: pageOpenGraph({
    title: "تسجيل الدخول",
    description: DESCRIPTION,
    url: "/signin",
  }),
};

export default async function SignInPage({ searchParams }: PageProps<"/signin">) {
  // ?next= / ?error= may arrive as repeated params; the first value wins.
  const params = await searchParams;
  const nextParam = Array.isArray(params.next) ? params.next[0] : params.next;
  const errorParam = Array.isArray(params.error) ? params.error[0] : params.error;
  const target = resolveSafeRedirect(nextParam, "/profile");
  const initialError = errorParam ? describeAuthError({ code: errorParam }) : null;

  // Already signed in? Straight to the target, the form has nothing to offer.
  const session = await getSession();
  if (session) {
    redirect(target);
  }

  // Only availability flags cross the client boundary — never the credentials.
  const socialProviders = resolveSocialProviders(getServerEnv());
  const providers: SocialProviderOption[] = [
    { id: "google", enabled: Boolean(socialProviders.google) },
    { id: "github", enabled: Boolean(socialProviders.github) },
  ];

  const switchHref =
    target !== "/profile" ? `/signup?next=${encodeURIComponent(target)}` : "/signup";

  return (
    <AuthScreen
      title="تسجيل الدخول"
      description={
        <>
          سجّل الدخول عبر <bdi>Google</bdi> أو <bdi>GitHub</bdi> لحفظ تقدّمك ونقاطك
          والمشاركة في لوحة الصدارة. يمكنك اللعب زائرًا دون حفظ.
        </>
      }
      switchHref={switchHref}
      switchQuestion="ليس لديك حساب؟"
      switchAction="أنشئ حسابًا جديدًا"
    >
      <SocialButtons
        providers={providers}
        callbackPath={target}
        mode="signin"
        initialError={initialError}
      />
    </AuthScreen>
  );
}
