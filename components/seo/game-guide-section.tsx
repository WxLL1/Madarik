import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronLeftIcon } from "lucide-react";

import { BidiText } from "@/components/bidi-text";
import { GAME_GUIDES, type SeoGameKey } from "@/lib/seo/game-guides";

interface GameGuideSectionProps {
  readonly game: SeoGameKey;
  readonly puzzleTitle?: string;
  readonly showBreadcrumb?: boolean;
  readonly children?: ReactNode;
}

/**
 * Clean below-the-fold guide & Arabic FAQ section rendered server-side outside
 * interactive `<Suspense>` boundaries so crawlers receive full rules, internal
 * breadcrumbs, and FAQ answers synced 1:1 with `FAQPage` JSON-LD.
 */
export function GameGuideSection({
  game,
  puzzleTitle,
  showBreadcrumb = true,
  children,
}: GameGuideSectionProps) {
  const guide = GAME_GUIDES[game];
  const headingId = `game-guide-heading-${game}`;

  return (
    <section
      aria-labelledby={headingId}
      className="mx-auto w-full max-w-5xl px-4 pb-8 pt-4 sm:pb-12 sm:pt-6"
    >
      <div className="flex flex-col gap-6 border-t border-border/70 pt-8">
        {showBreadcrumb && (
          <nav
            aria-label="مسار الصفحة"
            className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground"
          >
            <Link
              href="/"
              className="inline-flex min-h-11 items-center rounded-md px-2 underline-offset-4 outline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-ring"
            >
              الرئيسية
            </Link>
            <ChevronLeftIcon
              className="size-4 shrink-0 rtl:rotate-0 ltr:rotate-180"
              aria-hidden="true"
            />
            {puzzleTitle !== undefined ? (
              <>
                <Link
                  href={guide.path}
                  className="inline-flex min-h-11 items-center rounded-md px-2 underline-offset-4 outline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {guide.titleBidi ? <bdi>{guide.title}</bdi> : guide.title}
                </Link>
                <ChevronLeftIcon
                  className="size-4 shrink-0 rtl:rotate-0 ltr:rotate-180"
                  aria-hidden="true"
                />
                <span className="px-2 font-medium text-foreground">{puzzleTitle}</span>
              </>
            ) : (
              <span className="px-2 font-medium text-foreground">
                {guide.titleBidi ? <bdi>{guide.title}</bdi> : guide.title}
              </span>
            )}
          </nav>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:gap-8">
          <div className="flex flex-col gap-4 rounded-xl border bg-card p-5">
            <h2
              id={headingId}
              className="text-xl font-bold leading-snug text-foreground"
            >
              دليل لعب {guide.titleBidi ? <bdi>{guide.title}</bdi> : guide.title}
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              <BidiText text={guide.summary} />
            </p>
            <ol className="flex list-decimal flex-col gap-2 ps-5 text-sm leading-relaxed text-foreground">
              {guide.rules.map((rule, index) => (
                <li key={index}>
                  <BidiText text={rule} />
                </li>
              ))}
            </ol>
          </div>

          <div className="flex flex-col gap-4 rounded-xl border bg-card p-5">
            <h2 className="text-xl font-bold leading-snug text-foreground">
              الأسئلة الشائعة
            </h2>
            <dl className="flex flex-col gap-4">
              {guide.faqs.map((faq, index) => (
                <div
                  key={index}
                  className="flex flex-col gap-1.5 border-b border-border/60 pb-4 last:border-b-0 last:pb-0"
                >
                  <dt className="text-base font-semibold leading-snug text-foreground">
                    <BidiText text={faq.question} />
                  </dt>
                  <dd className="text-sm leading-relaxed text-muted-foreground">
                    <BidiText text={faq.answer} />
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        {children}
      </div>
    </section>
  );
}
