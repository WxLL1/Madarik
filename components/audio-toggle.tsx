"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Volume2Icon, VolumeXIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  playPuzzleCue,
  registerPuzzleAudioGestureUnlock,
  unlockPuzzleAudio,
} from "@/lib/audio/puzzle-sound";
import { toggleMadarikSound, useMadarikSoundEnabled } from "@/lib/store/madarik-store";

function subscribeNoop(onStoreChange: () => void): () => void {
  void onStoreChange;
  return () => undefined;
}

/**
 * Accessible ≥ 44px Arabic audio mute/unmute toggle (E8.4) mounted in
 * `SiteHeader`, keeping SSR deterministic and attaching passive gesture-unlock
 * listeners so audio never initializes before user interaction.
 */
export function AudioToggle({ className }: { readonly className?: string } = {}) {
  const storeSoundEnabled = useMadarikSoundEnabled();
  const mounted = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );

  useEffect(() => {
    registerPuzzleAudioGestureUnlock();
  }, []);

  const soundEnabled = mounted ? storeSoundEnabled : true;
  const actionLabel = soundEnabled ? "كتم الأصوات" : "تفعيل الأصوات";
  const accessibleName = soundEnabled
    ? "الأصوات التفاعلية مفعّلة — كتم الأصوات"
    : "الأصوات التفاعلية مكتومة — تفعيل الأصوات";

  const handleToggle = () => {
    unlockPuzzleAudio();
    const nextEnabled = toggleMadarikSound();
    if (nextEnabled) {
      playPuzzleCue("tap");
    }
  };

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className={className ?? "size-11 shrink-0 rounded-full"}
      aria-pressed={soundEnabled}
      aria-label={accessibleName}
      title={actionLabel}
      onClick={handleToggle}
    >
      {soundEnabled ? (
        <Volume2Icon aria-hidden="true" />
      ) : (
        <VolumeXIcon aria-hidden="true" className="text-muted-foreground" />
      )}
    </Button>
  );
}
