import { GuestSavePrompt } from "@/components/guest-save-prompt";
import { LeaderboardPanel } from "@/components/leaderboards/leaderboard-panel";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { MatrixGrid } from "./matrix-grid";
import { MatrixSurface } from "./matrix-surface";

/* Deterministic illustration for the rules screen — never engine output, so
 * the server and client render the same grid. */
const DEMO_PATTERN = [1, 4, 6];

interface MatrixStartStateProps {
  readonly bestLevel: number;
  readonly plays: number;
  /** Whether the session (and, for a signed-in user, the server profile) is
   *  still resolving — a skeleton holds the stats line's shape meanwhile. */
  readonly signedIn: boolean;
  readonly currentDisplayName?: string | null;
  readonly statsPending: boolean;
  readonly onStart: () => void;
}

/** Rules and entry point of the practice game (PRD §5.2). The recorded best
 *  lives on the server: numbers only for a signed-in user with completed
 *  games, the pinned sign-in prompt for a guest. */
export function MatrixStartState({
  bestLevel,
  plays,
  signedIn,
  currentDisplayName,
  statsPending,
  onStart,
}: MatrixStartStateProps) {
  return (
    <MatrixSurface aria-label="ذاكرة المصفوفة">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold leading-snug">ذاكرة المصفوفة</h1>
        <p className="leading-relaxed text-muted-foreground">
          تدريب ترفيهي قصير: راقب البلاطات المضيئة، ثم أعد إنتاجها من ذاكرتك.
        </p>
      </div>

      {statsPending && signedIn ? (
        <Skeleton className="h-6 w-64" aria-hidden="true" />
      ) : signedIn ? (
        plays > 0 && (
          <p className="leading-relaxed text-muted-foreground">
            أفضل مستوى وصلتَ إليه: <bdi className="tabular-nums">{bestLevel}</bdi>، وعدد
            الجولات المكتملة: <bdi className="tabular-nums">{plays}</bdi>.
          </p>
        )
      ) : (
        <GuestSavePrompt />
      )}

      <div className="flex flex-col items-center gap-3">
        <MatrixGrid
          mode="reveal"
          gridSize={3}
          litIndices={DEMO_PATTERN}
          className="w-full max-w-56"
          aria-hidden="true"
        />
        <p className="text-sm leading-relaxed text-muted-foreground">
          هكذا تظهر البلاطات المضيئة في المستوى الأول.
        </p>
      </div>

      <ol className="flex list-decimal flex-col gap-2 ps-5 text-sm leading-relaxed">
        <li>
          تبدأ الشبكة <bdi>3×3</bdi> بثلاث بلاطات مضيئة.
        </li>
        <li>تبقى البلاطات ظاهرة لثانيتين ثم تُخفى جميعها.</li>
        <li>انقر على البلاطات التي تتذكر مواضعها، ثم أرسل إجابتك.</li>
        <li>
          الإجابة الصحيحة تنقلك إلى المستوى التالي وتضيف بلاطة مضيئة جديدة، فتتوسع
          الشبكة تدريجيًا حتى <bdi>6×6</bdi>.
        </li>
        <li>
          الإجابة الخاطئة تخسرك واحدة من ثلاث أرواح، ويعاد المستوى نفسه بنمط جديد.
        </li>
        <li>عند نفاد الأرواح ينتهي التدريب، وتكون نتيجتك أعلى مستوى وصلت إليه.</li>
        <li>يُحفظ أفضل مستوى في حسابك عند تسجيل الدخول.</li>
      </ol>

      <Button size="lg" className="h-11 min-w-32 self-start" onClick={onStart}>
        ابدأ اللعب
      </Button>

      <LeaderboardPanel
        game="matrix"
        currentDisplayName={currentDisplayName}
        signedIn={signedIn}
      />
    </MatrixSurface>
  );
}
