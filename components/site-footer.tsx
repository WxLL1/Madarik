import { MadarikMark } from "@/components/madarik-mark";

/** Required disclaimer, PRD §2 — must stay byte-identical. */
const DISCLAIMER =
  "مدارك تحدٍّ ذهني ترفيهي وليس أداة علاجية أو طبية، ولا يَعِد بتحسين الذاكرة أو التركيز.";

export function SiteFooter() {
  return (
    <footer className="border-t border-border/70 pb-safe">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-3 px-4 py-8">
        <div className="flex items-center gap-2">
          <MadarikMark className="size-5" />
          <span className="text-base font-semibold leading-snug">مدارك</span>
        </div>
        <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">
          {DISCLAIMER}
        </p>
      </div>
    </footer>
  );
}
