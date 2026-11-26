import { HeartCrackIcon, RotateCcwIcon, SparklesIcon } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MatrixSurface } from "./matrix-surface";

interface MatrixGameOverStateProps {
  /** The highest level the player reached this game — the score. */
  readonly level: number;
  /** The recorded best after this game was committed to the local store. */
  readonly bestLevel: number;
  /** Whether this game set a best that did not exist before it. */
  readonly isNewBest: boolean;
  readonly onReplay: () => void;
}

/**
 * The end of a practice game: score, recorded best, and replay. The best and
 * play count are already persisted by the time this mounts; replay starts a
 * fresh session and accumulates.
 */
export function MatrixGameOverState({
  level,
  bestLevel,
  isNewBest,
  onReplay,
}: MatrixGameOverStateProps) {
  return (
    <MatrixSurface aria-label="انتهى التدريب">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold leading-snug">انتهى التدريب</h1>
        <Badge variant="destructive" className="h-7 px-3 text-sm">
          <HeartCrackIcon aria-hidden="true" />
          نفدت الأرواح
        </Badge>
      </div>
      <p className="leading-relaxed text-muted-foreground">
        وصلتَ إلى المستوى <bdi className="tabular-nums">{level}</bdi>، وأفضل
        مستوى سُجّل لك: <bdi className="tabular-nums font-semibold">{bestLevel}</bdi>.
      </p>
      {isNewBest && (
        <Badge variant="secondary" className="h-7 px-3 text-sm">
          <SparklesIcon aria-hidden="true" />
          أفضل مستوى جديد
        </Badge>
      )}
      <div className="flex justify-center gap-2">
        <Button
          type="button"
          size="lg"
          className="h-11 min-w-32"
          onClick={onReplay}
        >
          <RotateCcwIcon data-icon="inline-start" />
          العب مجددًا
        </Button>
        <Button asChild variant="outline" size="lg" className="h-11 min-w-32">
          <Link href="/">الصفحة الرئيسية</Link>
        </Button>
      </div>
    </MatrixSurface>
  );
}
