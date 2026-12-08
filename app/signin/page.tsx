import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldCheckIcon } from "lucide-react";

import { AuthScreen } from "@/components/auth/auth-screen";
import {
  SocialButtons,
  type SocialProviderOption,
} from "@/components/auth/social-buttons";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { describeAuthError, resolveSafeRedirect } from "@/lib/auth-forms";
import { getSession } from "@/lib/auth-session";
import { getServerEnv, resolveSocialProviders } from "@/lib/env.server";
import { pageOpenGraph } from "@/lib/open-graph";
import { NOINDEX_ROBOTS } from "@/lib/seo";

const DESCRIPTION =
  "سجّل الدخول أو أنشئ حسابك بنقرة واحدة عبر Google أو GitHub لحفظ تقدّمك ونقاطك والمشاركة في لوحة الصدارة. يمكنك اللعب زائرًا دون حفظ.";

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
  // ?next= / ?error= / ?reauth= may arrive as repeated params; the first value wins.
  const params = await searchParams;
  const nextParam = Array.isArray(params.next) ? params.next[0] : params.next;
  const errorParam = Array.isArray(params.error) ? params.error[0] : params.error;
  const reauthParam = Array.isArray(params.reauth) ? params.reauth[0] : params.reauth;
  const target = resolveSafeRedirect(nextParam, "/profile");
  const initialError = errorParam ? describeAuthError({ code: errorParam }) : null;
  const isReauth = reauthParam === "1";

  // Already signed in? Straight to the target unless confirming a fresh session.
  const session = await getSession();
  if (session && !isReauth) {
    redirect(target);
  }

  // Only availability flags cross the client boundary — never the credentials.
  const socialProviders = resolveSocialProviders(getServerEnv());
  const providers: SocialProviderOption[] = [
    { id: "google", enabled: Boolean(socialProviders.google) },
    { id: "github", enabled: Boolean(socialProviders.github) },
  ];

  const guestReturnHref = target !== "/profile" ? target : "/";

  return (
    <AuthScreen
      title={isReauth ? "تأكيد الهوية للمتابعة" : "تسجيل الدخول"}
      description={
        isReauth ? (
          <>
            لتنفيذ هذا الإجراء الحساس بأمان، أعد تسجيل الدخول بنفس حسابك عبر{" "}
            <bdi>Google</bdi> أو <bdi>GitHub</bdi>.
          </>
        ) : (
          <>
            سجّل الدخول أو أنشئ حسابك بنقرة واحدة عبر <bdi>Google</bdi> أو{" "}
            <bdi>GitHub</bdi> لحفظ تقدّمك ونقاطك والمشاركة في لوحة الصدارة. يمكنك اللعب
            زائرًا دون حفظ.
          </>
        )
      }
    >
      {isReauth && session ? (
        <Alert>
          <ShieldCheckIcon className="size-4" aria-hidden="true" />
          <AlertDescription className="leading-relaxed">
            أنت مسجَّل حاليًا بالبريد <bdi>{session.user.email}</bdi>؛ اختر مزوّد الدخول
            المرتبط بحسابك لتجديد الجلسة.
          </AlertDescription>
        </Alert>
      ) : null}

      <SocialButtons
        providers={providers}
        callbackPath={target}
        initialError={initialError}
      />

      <div className="flex flex-col gap-3">
        <p className="text-sm leading-relaxed text-muted-foreground">
          إن كان بريدك مسجَّلًا بأحد المزوّدَين، فسيُربط المزوّد الآخر بنفس الحساب تلقائيًا.
          ويمكنك تغيير اسمك الظاهر لاحقًا من ملفك الشخصي.
        </p>
        <div>
          <Link
            href={guestReturnHref}
            prefetch={false}
            className="inline-flex min-h-11 items-center rounded-md text-sm font-medium text-primary underline-offset-4 outline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
          >
            {isReauth
              ? "العودة إلى الملف الشخصي"
              : target !== "/profile"
                ? "العودة إلى اللعب زائرًا"
                : "العودة إلى الرئيسية"}
          </Link>
        </div>
      </div>
    </AuthScreen>
  );
}
