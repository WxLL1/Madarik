"use client";

import { useState } from "react";
import { TrophyIcon, XIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { LeaderboardGame } from "@/lib/api/leaderboards";
import { GAME_LEADERBOARD_CONFIGS } from "@/lib/leaderboards/game-leaderboard";
import { LeaderboardPanel } from "./leaderboard-panel";

interface GameLeaderboardDialogProps {
  readonly game: LeaderboardGame;
  /** Defaults the tab selection to the active size/tier when opening the modal. */
  readonly initialCategory?: string | null;
  readonly currentDisplayName?: string | null;
  readonly signedIn: boolean;
}

/**
 * Accessible header modal trigger for board-first games (/sudoku, /logic-grid)
 * so players can inspect the DB-backed leaderboard without crowding the puzzle
 * canvas. Focus returns automatically to the trigger on close or Escape.
 */
export function GameLeaderboardDialog({
  game,
  initialCategory,
  currentDisplayName,
  signedIn,
}: GameLeaderboardDialogProps) {
  const [open, setOpen] = useState(false);
  const config = GAME_LEADERBOARD_CONFIGS[game];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="h-11 shrink-0 px-3"
        >
          <TrophyIcon aria-hidden="true" data-icon="inline-start" />
          لوحة الصدارة
        </Button>
      </DialogTrigger>

      <DialogContent
        showCloseButton={false}
        className="max-h-[85dvh] overflow-y-auto sm:max-w-md"
      >
        <div className="flex items-start justify-between gap-3">
          <DialogHeader className="flex-1 text-start">
            <DialogTitle className="flex flex-wrap items-center gap-2 text-base font-semibold leading-snug">
              <span>{config.title}</span>
              {config.badgeLabel ? (
                <Badge variant="secondary">{config.badgeLabel}</Badge>
              ) : null}
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed text-muted-foreground">
              {config.subtitle}
            </DialogDescription>
          </DialogHeader>
          <DialogClose asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-lg"
              className="size-11 shrink-0"
              aria-label="إغلاق"
            >
              <XIcon aria-hidden="true" />
            </Button>
          </DialogClose>
        </div>

        {open ? (
          <LeaderboardPanel
            key={`${game}-${initialCategory ?? "default"}`}
            game={game}
            initialCategory={initialCategory}
            currentDisplayName={currentDisplayName}
            signedIn={signedIn}
            variant="embedded"
            showHeader={false}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
