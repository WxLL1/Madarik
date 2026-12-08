import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { ProfileScreen } from "@/components/profile/profile-screen";
import { getSession } from "@/lib/auth-session";
import { NOINDEX_ROBOTS } from "@/lib/seo";
import { pageOpenGraph } from "@/lib/open-graph";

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

export default async function ProfilePage() {
  const session = await getSession();

  if (!session) {
    redirect("/signin?next=/profile");
  }

  const { user } = session;

  return (
    <ProfileScreen
      initialUser={{
        name: user.name,
        email: user.email,
        createdAtIso: user.createdAt.toISOString(),
      }}
    />
  );
}
