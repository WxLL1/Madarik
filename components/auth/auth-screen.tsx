import { MadarikMark } from "@/components/madarik-mark";

/**
 * The shared auth-surface shell (P1.5, E6.1): reading-page calm per the locked
 * system in docs/DESIGN.md — one centered measure, indigo actions, no cards
 * inside cards. The OAuth form itself is the screen's single idea.
 */
export function AuthScreen({
  title,
  description,
  children,
}: {
  title: string;
  description: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-8 px-4 py-12 sm:py-16">
      <div className="flex flex-col gap-3">
        <MadarikMark className="size-8" />
        <h1 className="text-3xl font-bold leading-snug">{title}</h1>
        <p className="leading-relaxed text-muted-foreground">{description}</p>
      </div>

      {children}
    </div>
  );
}
