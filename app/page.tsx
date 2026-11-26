import { DifficultyLegend } from "@/components/difficulty-legend";
import { MadarikMark } from "@/components/madarik-mark";
import { StreakCard } from "@/components/streak-card";

export default function Home() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-10 px-4 py-12 sm:py-16">
      <div className="flex flex-col items-start gap-4">
        <MadarikMark className="size-12" />
        <h1 className="text-4xl font-bold leading-snug sm:text-5xl">مدارك</h1>
        <p className="max-w-prose text-lg leading-relaxed text-muted-foreground">
          تحدٍّ ذهني ترفيهي قصير، جديد كل يوم، بالعربية الفصحى، بلا تسجيل.
        </p>
      </div>
      <StreakCard />
      <DifficultyLegend />
    </div>
  );
}
