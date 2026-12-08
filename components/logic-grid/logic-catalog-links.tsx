import Link from "next/link";

import { getCachedLogicBaseCatalog } from "@/lib/api/public-cache";
import { LOGIC_XP_REWARD, type LogicGridSize } from "@/lib/game/logic-grid-core";

interface LogicCatalogLinksProps {
  readonly currentPuzzleId?: number;
  readonly filterSize?: LogicGridSize;
  readonly limit?: number;
  readonly heading?: string;
}

/**
 * Server-rendered internal links to individual `/logic-grid/[id]` puzzle pages
 * reading only cached catalog metadata (`id, size, title`) — never solutions.
 */
export async function LogicCatalogLinks({
  currentPuzzleId,
  filterSize,
  limit,
  heading = "فهرس الألغاز المنطقية المعتمدة",
}: LogicCatalogLinksProps) {
  let items;
  try {
    items = await getCachedLogicBaseCatalog();
  } catch {
    return null;
  }

  const filtered = items.filter(
    (item) =>
      (currentPuzzleId === undefined || item.id !== currentPuzzleId) &&
      (filterSize === undefined || item.size === filterSize),
  );
  const visible = limit !== undefined ? filtered.slice(0, limit) : filtered;

  if (visible.length === 0) {
    return null;
  }

  return (
    <nav
      aria-label={heading}
      className="flex flex-col gap-3 rounded-xl border bg-card p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold leading-snug text-foreground">{heading}</h2>
        <span className="text-xs leading-relaxed text-muted-foreground">
          <bdi className="tabular-nums">{filtered.length}</bdi> لغزًا معتمدًا
        </span>
      </div>

      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((item) => (
          <li key={item.id} className="flex">
            <Link
              href={`/logic-grid/${item.id}`}
              prefetch={false}
              className="flex min-h-11 flex-1 items-center justify-between gap-2 rounded-lg border bg-background px-3 py-2 text-sm leading-relaxed text-foreground outline-offset-2 motion-safe:transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span className="min-w-0 flex-1 truncate font-medium">{item.title}</span>
              <span className="shrink-0 text-xs text-muted-foreground">
                <bdi className="tabular-nums">
                  {item.size}×{item.size}
                </bdi>{" "}
                (<bdi className="tabular-nums">{LOGIC_XP_REWARD[item.size]}</bdi>)
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
