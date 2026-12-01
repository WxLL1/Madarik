import { DifficultyLegend } from "@/components/difficulty-legend";
import { GameCardsGrid } from "@/components/home/game-cards-grid";
import { HomeLeaderboardSection } from "@/components/home/home-leaderboard-section";
import { ProfileStreakStrip } from "@/components/home/profile-streak-strip";
import { ImportOffer } from "@/components/progress-import/import-offer";
import { MadarikMark } from "@/components/madarik-mark";
import { TodayPuzzleCard } from "@/components/today-puzzle-card";

export default function Home() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-10 px-4 py-12 sm:py-16">
      <div className="flex flex-col items-start gap-4">
        <MadarikMark className="size-12" />
        <h1 className="text-4xl font-bold leading-snug sm:text-5xl">مدارك</h1>
        <p className="max-w-prose text-lg leading-relaxed text-muted-foreground">
          تحدٍّ ذهني ترفيهي قصير، جديد كل يوم، بالعربية الفصحى
        </p>
      </div>
      <div className="flex flex-col gap-4">
        <ImportOffer />
        <TodayPuzzleCard />
        <ProfileStreakStrip />
      </div>
      <section
        aria-labelledby="brain-challenge-heading"
        className="flex flex-col gap-6"
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2
              id="brain-challenge-heading"
              className="text-2xl font-semibold leading-snug"
            >
              تحديات الدماغ
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              اختر التحدّي المناسب لك وابدأ اللعب مباشرة.
            </p>
          </div>
          <GameCardsGrid />
        </div>
        <HomeLeaderboardSection />
      </section>
      <DifficultyLegend />
    </div>
  );
}
