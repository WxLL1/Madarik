"use client";

import { useState } from "react";
import { CheckCircle2Icon, ListFilterIcon, ShuffleIcon } from "lucide-react";
import { cn } from "cn";

import { Badge } from "@/components/ui/badge";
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
import type { LogicCatalogItem } from "@/lib/api/logic";
import { LOGIC_XP_REWARD, type LogicGridSize } from "@/lib/game/logic-grid";

interface LogicPuzzlePickerProps {
  readonly activePuzzleId: number;
  readonly activePuzzleTitle: string;
  readonly activeSizeFilter: LogicGridSize | null;
  readonly catalog: readonly LogicCatalogItem[];
  readonly signedIn: boolean;
  readonly disabled?: boolean;
  readonly onSelectSizeFilter: (size: LogicGridSize | null) => void;
  readonly onSelectPuzzle: (item: LogicCatalogItem) => void;
  readonly onPickRandom: () => void;
}

const SIZE_FILTER_OPTIONS: readonly {
  readonly value: LogicGridSize | null;
  readonly label: string;
  readonly ariaLabel: string;
}[] = [
  { value: null, label: "الكل", ariaLabel: "عرض كل الأحجام" },
  { value: 3, label: "3×3", ariaLabel: "ألغاز 3 فئات" },
  { value: 4, label: "4×4", ariaLabel: "ألغاز 4 فئات" },
];

/**
 * Size filter + catalog picker dialog for /logic-grid (PRD §5.13). Lets
 * players switch between 3×3 and 4×4 pools, pick any approved puzzle by its
 * Arabic title (with solved badges for signed-in users), or jump to another
 * unsolved puzzle.
 */
export function LogicPuzzlePicker({
  activePuzzleId,
  activePuzzleTitle,
  activeSizeFilter,
  catalog,
  signedIn,
  disabled = false,
  onSelectSizeFilter,
  onSelectPuzzle,
  onPickRandom,
}: LogicPuzzlePickerProps) {
  const [open, setOpen] = useState(false);
  const [dialogSize, setDialogSize] = useState<LogicGridSize | null>(activeSizeFilter);

  const visibleCatalog =
    dialogSize === null ? catalog : catalog.filter((item) => item.size === dialogSize);

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setDialogSize(activeSizeFilter);
    }
    setOpen(nextOpen);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div
          role="group"
          aria-label="تصفية حجم اللغز"
          className="grid grid-cols-3 gap-1.5 sm:min-w-52 sm:flex-1"
        >
          {SIZE_FILTER_OPTIONS.map((option) => {
            const isSelected = activeSizeFilter === option.value;
            return (
              <Button
                key={option.label}
                type="button"
                variant={isSelected ? "default" : "outline"}
                size="lg"
                disabled={disabled}
                aria-pressed={isSelected}
                aria-label={option.ariaLabel}
                onClick={() => onSelectSizeFilter(option.value)}
                className="h-11 px-2"
              >
                {option.value === null ? (
                  option.label
                ) : (
                  <bdi className="tabular-nums">{option.label}</bdi>
                )}
              </Button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <Dialog open={open} onOpenChange={handleOpenChange}>
            <DialogTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="lg"
                disabled={disabled || catalog.length === 0}
                className="h-11 flex-1 sm:flex-initial"
              >
                <ListFilterIcon data-icon="inline-start" aria-hidden="true" />
                اختر لغزًا
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>اختيار لغز منطقي</DialogTitle>
                <DialogDescription>
                  اختر أي لغز من القائمة للبدء فورًا، مع عرض نقاط الخبرة لكل حجم.
                </DialogDescription>
              </DialogHeader>

              <div
                role="group"
                aria-label="تصفية قائمة الألغاز"
                className="grid grid-cols-3 gap-1.5"
              >
                {SIZE_FILTER_OPTIONS.map((option) => {
                  const isSelected = dialogSize === option.value;
                  return (
                    <Button
                      key={`dialog-${option.label}`}
                      type="button"
                      variant={isSelected ? "default" : "outline"}
                      size="lg"
                      aria-pressed={isSelected}
                      onClick={() => setDialogSize(option.value)}
                      className="h-11 px-2"
                    >
                      {option.value === null ? (
                        option.label
                      ) : (
                        <bdi className="tabular-nums">{option.label}</bdi>
                      )}
                    </Button>
                  );
                })}
              </div>

              <div className="flex max-h-[52vh] flex-col gap-2 overflow-y-auto pe-1">
                {visibleCatalog.map((item) => {
                  const isCurrent = item.id === activePuzzleId;
                  const xpReward = LOGIC_XP_REWARD[item.size];

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        onSelectPuzzle(item);
                      }}
                      className={cn(
                        "flex min-h-11 w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-start outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
                        isCurrent
                          ? "border-primary bg-primary/10"
                          : "bg-card hover:bg-muted/50",
                      )}
                    >
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <span className="truncate text-sm font-semibold leading-snug text-foreground">
                          {item.title}
                        </span>
                        <span className="text-xs leading-relaxed text-muted-foreground">
                          <bdi className="tabular-nums">
                            {item.size}×{item.size}
                          </bdi>{" "}
                          — <bdi className="tabular-nums">{xpReward}</bdi> نقطة خبرة
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {signedIn && item.solved && (
                          <Badge variant="secondary" className="gap-1">
                            <CheckCircle2Icon aria-hidden="true" />
                            تم حلّه
                          </Badge>
                        )}
                        {isCurrent && <Badge variant="default">الحالي</Badge>}
                      </div>
                    </button>
                  );
                })}
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  size="lg"
                  className="h-11"
                  onClick={() => {
                    setOpen(false);
                    onPickRandom();
                  }}
                >
                  <ShuffleIcon data-icon="inline-start" aria-hidden="true" />
                  لغز آخر عشوائي
                </Button>
                <DialogClose asChild>
                  <Button type="button" variant="outline" size="lg" className="h-11">
                    إغلاق
                  </Button>
                </DialogClose>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={disabled}
            onClick={onPickRandom}
            aria-label={`لغز آخر غير ${activePuzzleTitle}`}
            className="h-11 flex-1 sm:flex-initial"
          >
            <ShuffleIcon data-icon="inline-start" aria-hidden="true" />
            لغز آخر
          </Button>
        </div>
      </div>
    </div>
  );
}
