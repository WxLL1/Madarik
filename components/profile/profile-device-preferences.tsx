"use client";

import { useSyncExternalStore } from "react";
import { VibrateIcon, Volume2Icon, VolumeXIcon } from "lucide-react";
import { cn } from "cn";

import { Button } from "@/components/ui/button";
import { playPuzzleCue, unlockPuzzleAudio } from "@/lib/audio/puzzle-sound";
import {
  toggleMadarikHaptics,
  toggleMadarikSound,
  useMadarikHapticsEnabled,
  useMadarikSoundEnabled,
} from "@/lib/store/madarik-store";

function subscribeNoop(onStoreChange: () => void): () => void {
  void onStoreChange;
  return () => undefined;
}

export function ProfileDevicePreferences() {
  const storeSound = useMadarikSoundEnabled();
  const storeHaptics = useMadarikHapticsEnabled();
  const mounted = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );

  const soundEnabled = mounted ? storeSound : true;
  const hapticsEnabled = mounted ? storeHaptics : true;

  return (
    <section
      aria-labelledby="profile-prefs-heading"
      className="flex flex-col gap-4 rounded-xl border bg-card p-5"
    >
      <div className="flex flex-col gap-1">
        <h2 id="profile-prefs-heading" className="text-xl font-semibold leading-snug">
          تفضيلات التجربة
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          تُحفظ إعدادات الصوت والاهتزاز اللمسي محليًا على هذا الجهاز فقط، وتحترم إعداد
          تقليل الحركة في نظامك.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-background/60 p-3.5">
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            {soundEnabled ? (
              <Volume2Icon
                aria-hidden="true"
                className="mt-0.5 size-5 shrink-0 text-primary"
              />
            ) : (
              <VolumeXIcon
                aria-hidden="true"
                className="mt-0.5 size-5 shrink-0 text-muted-foreground"
              />
            )}
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-semibold leading-snug text-foreground">
                الأصوات التفاعلية
              </span>
              <span className="text-xs leading-relaxed text-muted-foreground">
                تنبيهات هادئة عند التفاعل وإكمال الألغاز.
              </span>
            </div>
          </div>

          <Button
            type="button"
            variant={soundEnabled ? "default" : "outline"}
            size="lg"
            className="h-11 min-w-28 shrink-0"
            aria-pressed={soundEnabled}
            aria-label={
              soundEnabled
                ? "الأصوات التفاعلية: مفعّلة — كتم الأصوات"
                : "الأصوات التفاعلية: مكتومة — تفعيل الأصوات"
            }
            onClick={() => {
              unlockPuzzleAudio();
              const next = toggleMadarikSound();
              if (next) {
                playPuzzleCue("tap");
              }
            }}
          >
            {soundEnabled ? "مفعّلة" : "مكتومة"}
          </Button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-background/60 p-3.5">
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            <VibrateIcon
              aria-hidden="true"
              className={cn(
                "mt-0.5 size-5 shrink-0",
                hapticsEnabled ? "text-primary" : "text-muted-foreground",
              )}
            />
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-semibold leading-snug text-foreground">
                الاهتزاز اللمسي
              </span>
              <span className="text-xs leading-relaxed text-muted-foreground">
                اهتزاز خفيف على الأجهزة الداعمة عند الحسم والأخطاء.
              </span>
            </div>
          </div>

          <Button
            type="button"
            variant={hapticsEnabled ? "default" : "outline"}
            size="lg"
            className="h-11 min-w-28 shrink-0"
            aria-pressed={hapticsEnabled}
            aria-label={
              hapticsEnabled
                ? "الاهتزاز اللمسي: مفعّل — إيقاف الاهتزاز"
                : "الاهتزاز اللمسي: متوقّف — تفعيل الاهتزاز"
            }
            onClick={() => {
              unlockPuzzleAudio();
              const next = toggleMadarikHaptics();
              if (next) {
                playPuzzleCue("conflict");
              }
            }}
          >
            {hapticsEnabled ? "مفعّل" : "متوقّف"}
          </Button>
        </div>
      </div>
    </section>
  );
}
