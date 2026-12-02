import Link from "next/link";

import { MadarikMark } from "@/components/madarik-mark";

/**
 * The shared auth-surface shell (P1.5): reading-page calm per the locked
 * system in docs/design.md — one centered measure, indigo actions, no cards
 * inside cards. The form itself is the screen's single idea.
 */
export function AuthScreen({
  title,
  description,
  children,
  switchHref,
  switchQuestion,
  switchAction,
}: {
  title: string;
  description: React.ReactNode;
  children: React.ReactNode;
  switchHref?: string;
  switchQuestion?: string;
  switchAction?: string;
}) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-8 px-4 py-12 sm:py-16">
      <div className="flex flex-col gap-3">
        <MadarikMark className="size-8" />
        <h1 className="text-3xl font-bold leading-snug">{title}</h1>
        <p className="leading-relaxed text-muted-foreground">{description}</p>
      </div>

      {children}

      {switchHref && switchQuestion && switchAction ? (
        <p className="flex flex-wrap items-center gap-1 text-sm leading-relaxed text-muted-foreground">
          <span>{switchQuestion}</span>
          <Link
            href={switchHref}
            className="inline-flex min-h-11 items-center rounded-md px-1.5 font-medium text-primary underline-offset-4 outline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
          >
            {switchAction}
          </Link>
        </p>
      ) : null}
    </div>
  );
}
