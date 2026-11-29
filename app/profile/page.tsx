import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { MadarikMark } from "@/components/madarik-mark";
import { ImportOffer } from "@/components/progress-import/import-offer";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { getSession } from "@/lib/auth-session";
import { pageOpenGraph } from "@/lib/open-graph";

const DESCRIPTION = "حسابك في مدارك: بياناتك وتقدّمك المحفوظ على الخادم.";

// Every section depends on the session (guests get redirected) — a blocking
// route per the Cache Components migration guide; the page has no static
// shell worth splitting out.
export const instant = false;

export const metadata: Metadata = {
  title: "الملف الشخصي",
  description: DESCRIPTION,
  openGraph: pageOpenGraph({
    title: "الملف الشخصي",
    description: DESCRIPTION,
    url: "/profile",
  }),
};

// Western digits (PRD §10) with Arabic month names — a fixed locale, never
// the visitor's.
const DATE_FORMAT = new Intl.DateTimeFormat("ar-u-nu-latn", { dateStyle: "long" });

export default async function ProfilePage() {
  const session = await getSession();

  if (!session) {
    redirect("/signin?next=/profile");
  }

  const { user } = session;
  const initial = [...(user.name ?? "").trim()][0] ?? "";

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-8 px-4 py-12 sm:py-16">
      <div className="flex flex-col gap-3">
        <MadarikMark className="size-8" />
        <h1 className="text-3xl font-bold leading-snug">الملف الشخصي</h1>
      </div>

      <section className="flex items-center gap-4">
        {/* Identity block: the initial circle is a weight/background mark, not
            a color-only signal, and falls back to an icon when the name is
            empty. */}
        <div
          aria-hidden="true"
          className="flex size-14 shrink-0 items-center justify-center rounded-full bg-primary text-xl font-semibold text-primary-foreground"
        >
          {initial || <MadarikMark className="size-6" />}
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <p className="truncate text-lg font-semibold leading-snug">{user.name}</p>
          <p className="truncate text-sm text-muted-foreground">
            <bdi>{user.email}</bdi>
          </p>
          <p className="text-sm text-muted-foreground">
            عضو منذ <bdi>{DATE_FORMAT.format(user.createdAt)}</bdi>
          </p>
        </div>
      </section>

      {/* The one-time import offer (PRD §5.6): the default post-sign-in
          landing, so a device bridging Phase 1 data sees it immediately. */}
      <ImportOffer />

      {/* P1.5 shell boundary: progression data (streak, XP, rank, achievements)
          lands here through P2/P3 — the section stays honest until then. */}
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <MadarikMark className="size-4" />
          </EmptyMedia>
          <EmptyTitle>تقدّمك يظهر هنا قريبًا</EmptyTitle>
          <EmptyDescription>
            السلسلة اليومية، نقاط الخبرة، الرتبة، والإنجازات: كلها تُحفَظ على الخادم باسمك
            عند تفعيل أنظمة التقدّم.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    </div>
  );
}
