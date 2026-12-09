"use client";

import { useState } from "react";
import { CircleHelpIcon } from "lucide-react";

import { BidiText } from "@/components/bidi-text";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { GAME_GUIDES, type SeoGameKey } from "@/lib/seo/game-guides";

interface HowToPlayDialogProps {
  readonly game: Extract<
    SeoGameKey,
    "daily" | "word_connections" | "sudoku" | "logic_grid" | "roots"
  >;
  readonly triggerClassName?: string;
}

/**
 * Lightweight «كيف تلعب؟» onboarding dialog for the 4 instant-board games
 * (E8.3), reusing the canonical Arabic rules in `GAME_GUIDES`.
 */
export function HowToPlayDialog({ game, triggerClassName }: HowToPlayDialogProps) {
  const [open, setOpen] = useState(false);
  const guide = GAME_GUIDES[game];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="lg"
          className={triggerClassName ?? "h-11 shrink-0 px-3"}
        >
          <CircleHelpIcon data-icon="inline-start" aria-hidden="true" />
          كيف تلعب؟
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            كيف تلعب {guide.titleBidi ? <bdi>{guide.title}</bdi> : guide.title}؟
          </DialogTitle>
          <DialogDescription className="leading-relaxed">
            <BidiText text={guide.summary} />
          </DialogDescription>
        </DialogHeader>

        <ol className="flex list-decimal flex-col gap-2 ps-5 text-sm leading-relaxed text-foreground">
          {guide.rules.map((rule, index) => (
            <li key={index}>
              <BidiText text={rule} />
            </li>
          ))}
        </ol>

        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" size="lg" className="h-11">
              فهمت
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
