import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import type { SocialProvider } from "@/components/auth/social-buttons";
import { ProfileScreen } from "@/components/profile/profile-screen";
import { getCachedRequestMeSummary } from "@/lib/api/user-state-server";
import { auth } from "@/lib/auth";
import { describeAuthError } from "@/lib/auth-forms";
import { getSession } from "@/lib/auth-session";
import { toClientSessionUser } from "@/lib/auth-user";
import { RiyadhTodayProvider } from "@/lib/daily/use-riyadh-today";
import { getServerEnv, resolveSocialProviders } from "@/lib/env.server";
import { getRiyadhToday } from "@/lib/game/riyadh-date";
import { ServerSessionProvider } from "@/lib/hooks/server-session-hint";
import { createQueryClient } from "@/lib/query-client";
import { ME_QUERY_KEY } from "@/lib/query-keys";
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

  const { user } = session;
  const today = getRiyadhToday(new Date());
  const requestHeaders = await headers();

  const [accountsResult, meSummaryResult] = await Promise.allSettled([
    auth.api.listUserAccounts({ headers: requestHeaders }),
    getCachedRequestMeSummary(user.id, today),
  ]);

  let linkedProviders: SocialProvider[] = [];
  if (accountsResult.status === "fulfilled") {
    linkedProviders = Array.from(
      new Set(
        accountsResult.value
          .map((account) => account.providerId)
          .filter(isSupportedSocialProvider),
      ),
    );
  }

  const queryClient = createQueryClient();
  if (meSummaryResult.status === "fulfilled" && meSummaryResult.value !== null) {
    queryClient.setQueryData([ME_QUERY_KEY, user.id], meSummaryResult.value);
  }

  return (
    <ServerSessionProvider user={toClientSessionUser(user)}>
      <RiyadhTodayProvider value={today}>
        <HydrationBoundary state={dehydrate(queryClient)}>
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
        </HydrationBoundary>
      </RiyadhTodayProvider>
    </ServerSessionProvider>
  );
}
