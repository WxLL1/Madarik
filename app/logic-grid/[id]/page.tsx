import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChevronLeftIcon } from "lucide-react";

import { HowToPlayDialog } from "@/components/how-to-play-dialog";
import { LogicCatalogLinks } from "@/components/logic-grid/logic-catalog-links";
import {
  LogicPrefetch,
  LogicPrefetchFallback,
} from "@/components/logic-grid/logic-prefetch";
import { LogicScreen } from "@/components/logic-grid/logic-screen";
import { GameGuideSection } from "@/components/seo/game-guide-section";
import { JsonLd } from "@/components/seo/json-ld";
import { Badge } from "@/components/ui/badge";
import {
  getCachedLogicBaseCatalog,
  getCachedLogicPuzzleById,
} from "@/lib/api/public-cache";
import { publicEnv } from "@/lib/env";
import { LOGIC_XP_REWARD, type LogicGridSize } from "@/lib/game/logic-grid-core";
import { buildGameOgImage, buildPageMetadata } from "@/lib/seo";
import { GAME_GUIDES } from "@/lib/seo/game-guides";
import { buildLogicPuzzleJsonLd } from "@/lib/seo/json-ld";

function parseLogicPuzzleId(rawId: string): number | null {
  if (!/^[1-9]\d*$/.test(rawId)) {
    return null;
  }
  const numeric = Number(rawId);
  return Number.isSafeInteger(numeric) && numeric > 0 ? numeric : null;
}

function buildPuzzleDescription(title: string, size: LogicGridSize): string {
  const xp = LOGIC_XP_REWARD[size];
  return `حلّ لغز «${title}» المنطقي (${size}×${size}، ${xp} نقطة خبرة) بالعربية الفصحى على مدارك: استنتج الروابط الصحيحة بين الفئات من المعطيات دون تعارض.`;
}

export async function generateStaticParams(): Promise<Array<{ id: string }>> {
  try {
    const catalog = await getCachedLogicBaseCatalog();
    if (catalog.length > 0) {
      return catalog.map((item) => ({ id: String(item.id) }));
    }
  } catch {
    // Fallback ensures Cache Components build succeeds when DB env is absent.
  }
  return [{ id: "1" }];
}

export async function generateMetadata({
  params,
}: PageProps<"/logic-grid/[id]">): Promise<Metadata> {
  const { id } = await params;
  const puzzleId = parseLogicPuzzleId(id);
  if (puzzleId === null) {
    notFound();
  }

  let catalog;
  try {
    catalog = await getCachedLogicBaseCatalog();
  } catch {
    notFound();
  }

  const item = catalog.find((entry) => entry.id === puzzleId);
  if (!item) {
    notFound();
  }

  const description = buildPuzzleDescription(item.title, item.size);
  return buildPageMetadata({
    title: `${item.title} — لغز منطقي ${item.size}×${item.size}`,
    description,
    path: `/logic-grid/${item.id}`,
    ogTitle: `${item.title} — الألغاز المنطقية`,
    ogDescription: description,
    ogImage: buildGameOgImage("logic_grid", {
      logicPuzzleId: item.id,
      alt: `لغز ${item.title} (${item.size}×${item.size}) في الألغاز المنطقية على مدارك`,
    }),
  });
}

async function LogicPuzzleDetailContent({
  params,
}: Pick<PageProps<"/logic-grid/[id]">, "params">) {
  const { id } = await params;
  const puzzleId = parseLogicPuzzleId(id);
  if (puzzleId === null) {
    notFound();
  }

  let puzzle;
  try {
    puzzle = await getCachedLogicPuzzleById(puzzleId);
  } catch {
    notFound();
  }

  if (puzzle === null) {
    notFound();
  }

  const xp = LOGIC_XP_REWARD[puzzle.size];
  const description = buildPuzzleDescription(puzzle.payload.title, puzzle.size);

  return (
    <>
      <JsonLd
        data={buildLogicPuzzleJsonLd({
          siteUrl: publicEnv.NEXT_PUBLIC_SITE_URL,
          puzzleId: puzzle.id,
          title: puzzle.payload.title,
          description,
          ogImagePath: `/api/og?game=logic_grid&id=${puzzle.id}`,
          faqs: GAME_GUIDES.logic_grid.faqs,
        })}
      />

      <header className="mx-auto flex w-full max-w-5xl flex-col gap-3 px-4 pt-5 sm:pt-8">
        <nav
          aria-label="مسار اللغز"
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
          <Link
            href="/logic-grid"
            className="inline-flex min-h-11 items-center rounded-md px-2 underline-offset-4 outline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-ring"
          >
            الألغاز المنطقية
          </Link>
          <ChevronLeftIcon
            className="size-4 shrink-0 rtl:rotate-0 ltr:rotate-180"
            aria-hidden="true"
          />
          <span className="px-2 font-medium text-foreground">
            {puzzle.payload.title}
          </span>
        </nav>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-1.5">
            <h1 className="text-2xl font-bold leading-snug text-foreground sm:text-3xl">
              {puzzle.payload.title}
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground">
              استنتج الارتباط الصحيح بين الفئات التالية:{" "}
              {puzzle.payload.categories.map((category) => category.label).join("، ")}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary" className="tabular-nums">
              <bdi>
                {puzzle.size}×{puzzle.size}
              </bdi>
            </Badge>
            <Badge variant="outline" className="tabular-nums">
              <bdi>{xp}</bdi> نقطة خبرة
            </Badge>
            <Badge variant="outline" className="tabular-nums">
              <bdi>{puzzle.payload.clues.length}</bdi> معطيات
            </Badge>
            <HowToPlayDialog game="logic_grid" />
          </div>
        </div>
      </header>

      <Suspense fallback={<LogicPrefetchFallback hideHeading />}>
        <LogicPrefetch initialPuzzleId={puzzle.id}>
          <LogicScreen initialPuzzleId={puzzle.id} hideHeading />
        </LogicPrefetch>
      </Suspense>

      <GameGuideSection
        game="logic_grid"
        puzzleTitle={puzzle.payload.title}
        showBreadcrumb={false}
      >
        <Suspense fallback={null}>
          <LogicCatalogLinks
            currentPuzzleId={puzzle.id}
            filterSize={puzzle.size}
            limit={12}
            heading={`ألغاز منطقية أخرى بحجم ${puzzle.size}×${puzzle.size}`}
          />
        </Suspense>
      </GameGuideSection>
    </>
  );
}

export default function LogicPuzzleDetailPage({
  params,
}: PageProps<"/logic-grid/[id]">) {
  return (
    <Suspense fallback={<LogicPrefetchFallback hideHeading />}>
      <LogicPuzzleDetailContent params={params} />
    </Suspense>
  );
}
