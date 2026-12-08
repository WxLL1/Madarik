import { TriangleAlertIcon } from "lucide-react";

import { GuestSavePrompt } from "@/components/guest-save-prompt";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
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
  readonly statsPending: boolean;
  readonly starting?: boolean;
  readonly startErrorMessage?: string | null;
  readonly onStart: () => void;
}

/** Rules and entry point of the practice game (PRD §5.2). The recorded best
 *  lives on the server: numbers only for a signed-in user with completed
 *  games, the pinned sign-in prompt for a guest. */
export function MatrixStartState({
  bestLevel,
  plays,
  signedIn,
  statsPending,
  starting = false,
  startErrorMessage = null,
  onStart,
}: MatrixStartStateProps) {
  return (
    <MatrixSurface wide aria-label="ذاكرة المصفوفة">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,18rem)] lg:items-center lg:gap-10">
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-bold leading-snug sm:text-3xl">
              ذاكرة المصفوفة
            </h1>
            <p className="leading-relaxed text-muted-foreground">
              تدريب ترفيهي قصير: راقب البلاطات المضيئة، ثم أعد إنتاجها من ذاكرتك.
            </p>
          </div>

          {statsPending && signedIn ? (
            <Skeleton className="h-6 w-64" aria-hidden="true" />
          ) : signedIn ? (
            plays > 0 && (
              <p className="leading-relaxed text-muted-foreground">
                أفضل مستوى وصلتَ إليه:{" "}
                <bdi className="tabular-nums font-semibold text-foreground">
                  {bestLevel}
                </bdi>
                ، وعدد الجولات المكتملة:{" "}
                <bdi className="tabular-nums font-semibold text-foreground">
                  {plays}
                </bdi>
                .
              </p>
            )
          ) : (
            <GuestSavePrompt />
          )}

          <ol className="flex list-decimal flex-col gap-2 ps-5 text-sm leading-relaxed">
            <li>
              تبدأ الشبكة <bdi>3×3</bdi> بثلاث بلاطات مضيئة.
            </li>
            <li>تبقى البلاطات ظاهرة لثانيتين ثم تُخفى جميعها.</li>
            <li>
              انقر على البلاطات التي تتذكر مواضعها، وتُرسَل الإجابة تلقائيًا عند اختيار آخر
              بلاطة.
            </li>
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

          {startErrorMessage && (
            <Alert variant="destructive">
              <TriangleAlertIcon aria-hidden="true" />
              <AlertTitle>{startErrorMessage}</AlertTitle>
            </Alert>
          )}

          <Button
            size="lg"
            className="h-11 min-w-36 self-start"
            disabled={starting}
            onClick={onStart}
          >
            {starting && <Spinner aria-hidden="true" data-icon="inline-start" />}
            {starting ? "جارٍ البدء…" : "ابدأ اللعب"}
          </Button>
        </div>

        <div className="flex flex-col items-center gap-3 rounded-xl border bg-card p-5">
          <MatrixGrid
            mode="reveal"
            gridSize={3}
            litIndices={DEMO_PATTERN}
            className="w-full max-w-56"
            aria-hidden="true"
          />
          <p className="text-center text-sm leading-relaxed text-muted-foreground">
            هكذا تظهر البلاطات المضيئة في المستوى الأول.
          </p>
        </div>
      </div>
    </MatrixSurface>
  );
}
