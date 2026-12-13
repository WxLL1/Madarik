"use client";

import { ShuffleIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { LogicCatalogItem } from "@/lib/api/logic";
import type { LogicGridSize } from "@/lib/game/logic-grid-core";
import {
  LogicPuzzlePickerDialog,
  LogicSizeFilterGroup,
} from "./logic-puzzle-picker-dialog";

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

/**
 * Size filter + catalog picker dialog for /logic-grid (PRD §5.13). Lets
 * players switch between 3×3 and 4×4 pools, open the searchable catalog
 * dialog, or jump to another unsolved puzzle.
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
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <LogicSizeFilterGroup
          value={activeSizeFilter}
          ariaLabel="تصفية حجم اللغز"
          keyPrefix="bar"
          disabled={disabled}
          className="sm:min-w-52 sm:flex-1"
          onSelect={onSelectSizeFilter}
        />

        <div className="flex items-center gap-2">
          <LogicPuzzlePickerDialog
            activePuzzleId={activePuzzleId}
            activeSizeFilter={activeSizeFilter}
            catalog={catalog}
            signedIn={signedIn}
            disabled={disabled}
            onSelectPuzzle={onSelectPuzzle}
            onPickRandom={onPickRandom}
          />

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
