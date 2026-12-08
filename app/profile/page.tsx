import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import type { SocialProvider } from "@/components/auth/social-buttons";
import { ProfileScreen } from "@/components/profile/profile-screen";
import { auth } from "@/lib/auth";
import { describeAuthError } from "@/lib/auth-forms";
import { getSession } from "@/lib/auth-session";
import { getServerEnv, resolveSocialProviders } from "@/lib/env.server";
import { pageOpenGraph } from "@/lib/open-graph";
import { NOINDEX_ROBOTS } from "@/lib/seo";

const DESCRIPTION = "حسابك في مدارك: بياناتك وتقدّمك المحفوظ على الخادم.";

// Every section depends on the session (guests get redirected) — a blocking
// route per the Cache Components migration guide; the page has no static
// shell worth splitting out.
export const instant = false;

export const metadata: Metadata = {
  title: "الملف الشخصي",
  description: DESCRIPTION,
  robots: NOINDEX_ROBOTS,
  openGraph: pageOpenGraph({
    title: "الملف الشخصي",
    description: DESCRIPTION,
    url: "/profile",
  }),
};

function isSupportedSocialProvider(value: string): value is SocialProvider {
  return value === "google" || value === "github";
}

export default async function ProfilePage({ searchParams }: PageProps<"/profile">) {
  const session = await getSession();

  if (!session) {
    redirect("/signin?next=/profile");
  }

  const params = await searchParams;
  const errorParam = Array.isArray(params.error) ? params.error[0] : params.error;
  const initialLifecycleError = errorParam
    ? describeAuthError({ code: errorParam })
    : null;

  const socialProviders = resolveSocialProviders(getServerEnv());
  const availableProviders: SocialProvider[] = [
    ...(socialProviders.google ? (["google"] as const) : []),
    ...(socialProviders.github ? (["github"] as const) : []),
  ];

  let linkedProviders: SocialProvider[] = [];
  try {
    const accounts = await auth.api.listUserAccounts({ headers: await headers() });
    linkedProviders = Array.from(
      new Set(
        accounts.map((account) => account.providerId).filter(isSupportedSocialProvider),
      ),
    );
  } catch {
    linkedProviders = [];
  }

  const { user } = session;

  return (
    <ProfileScreen
      initialUser={{
        name: user.name,
        email: user.email,
        createdAtIso: user.createdAt.toISOString(),
      }}
      availableProviders={availableProviders}
      linkedProviders={linkedProviders}
      initialLifecycleError={initialLifecycleError}
    />
  );
}
