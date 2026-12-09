import { readMadarikPrefs } from "@/lib/store/madarik-store";
import type { MadarikPrefs } from "@/lib/store/schema";

export type PuzzleSoundCue =
  | "tap"
  | "deselect"
  | "groupReveal"
  | "oneAway"
  | "mistake"
  | "conflict"
  | "solve"
  | "step"
  | "lifeLoss"
  | "nbackCorrect"
  | "nbackWrong"
  | "blitzCorrect"
  | "blitzWrong"
  | "blitzEnd"
  | "win"
  | "achievement";

export interface PuzzleCueOptions {
  readonly difficulty?: 1 | 2 | 3 | 4;
  readonly combo?: number;
}

interface ToneSpec {
  readonly freq: number;
  readonly delaySec: number;
  readonly durationSec: number;
  readonly gain: number;
  readonly type: OscillatorType;
  readonly endFreq?: number;
}

interface CueRecipe {
  readonly tones: readonly ToneSpec[];
  readonly reducedTones?: readonly ToneSpec[];
  readonly haptic?: number | readonly number[];
}

export interface AudioNodeLike {
  connect(destination: AudioNodeLike): void;
}

export interface GainParamLike {
  setValueAtTime(value: number, time: number): void;
  exponentialRampToValueAtTime(value: number, time: number): void;
}

export interface AudioGainLike extends AudioNodeLike {
  readonly gain: GainParamLike;
}

export interface AudioOscillatorLike extends AudioNodeLike {
  type: OscillatorType;
  readonly frequency: GainParamLike;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface AudioContextLike {
  readonly currentTime: number;
  readonly state: AudioContextState | "interrupted";
  readonly destination: AudioNodeLike;
  resume(): Promise<void> | void;
  createOscillator(): AudioOscillatorLike;
  createGain(): AudioGainLike;
}

const GROUP_FREQS: Readonly<Record<1 | 2 | 3 | 4, readonly [number, number]>> = {
  1: [523.25, 659.25],
  2: [587.33, 739.99],
  3: [659.25, 830.61],
  4: [783.99, 987.77],
};

function resolveCueRecipe(cue: PuzzleSoundCue, options?: PuzzleCueOptions): CueRecipe {
  switch (cue) {
    case "tap":
      return {
        tones: [
          { freq: 440, delaySec: 0, durationSec: 0.04, gain: 0.055, type: "sine" },
        ],
      };
    case "deselect":
      return {
        tones: [
          {
            freq: 330,
            endFreq: 260,
            delaySec: 0,
            durationSec: 0.048,
            gain: 0.045,
            type: "sine",
          },
        ],
      };
    case "groupReveal": {
      const [first, second] = GROUP_FREQS[options?.difficulty ?? 1];
      return {
        tones: [
          { freq: first, delaySec: 0, durationSec: 0.09, gain: 0.06, type: "sine" },
          {
            freq: second,
            delaySec: 0.065,
            durationSec: 0.14,
            gain: 0.065,
            type: "sine",
          },
        ],
        reducedTones: [
          { freq: first, delaySec: 0, durationSec: 0.09, gain: 0.055, type: "sine" },
        ],
        haptic: 15,
      };
    }
    case "oneAway":
      return {
        tones: [
          { freq: 440, delaySec: 0, durationSec: 0.07, gain: 0.055, type: "sine" },
          {
            freq: 493.88,
            delaySec: 0.075,
            durationSec: 0.09,
            gain: 0.055,
            type: "sine",
          },
        ],
        haptic: [16, 28, 16],
      };
    case "mistake":
      return {
        tones: [
          {
            freq: 220,
            endFreq: 180,
            delaySec: 0,
            durationSec: 0.13,
            gain: 0.06,
            type: "triangle",
          },
        ],
        haptic: [30, 30, 30],
      };
    case "conflict":
      return {
        tones: [
          { freq: 247, delaySec: 0, durationSec: 0.065, gain: 0.05, type: "triangle" },
        ],
        haptic: 18,
      };
    case "step":
      return {
        tones: [
          { freq: 587.33, delaySec: 0, durationSec: 0.045, gain: 0.035, type: "sine" },
        ],
      };
    case "lifeLoss":
      return {
        tones: [
          {
            freq: 293.66,
            endFreq: 196,
            delaySec: 0,
            durationSec: 0.17,
            gain: 0.065,
            type: "triangle",
          },
        ],
        haptic: [40, 30, 40],
      };
    case "nbackCorrect":
      return {
        tones: [
          { freq: 659.25, delaySec: 0, durationSec: 0.065, gain: 0.05, type: "sine" },
        ],
      };
    case "nbackWrong":
      return {
        tones: [
          { freq: 210, delaySec: 0, durationSec: 0.08, gain: 0.05, type: "triangle" },
        ],
        haptic: 25,
      };
    case "blitzCorrect": {
      const combo = options?.combo ?? 1;
      if (combo >= 10) {
        return {
          tones: [
            {
              freq: 783.99,
              delaySec: 0,
              durationSec: 0.055,
              gain: 0.055,
              type: "sine",
            },
            {
              freq: 987.77,
              delaySec: 0.045,
              durationSec: 0.085,
              gain: 0.055,
              type: "sine",
            },
          ],
          reducedTones: [
            { freq: 783.99, delaySec: 0, durationSec: 0.065, gain: 0.05, type: "sine" },
          ],
        };
      }
      if (combo >= 3) {
        return {
          tones: [
            {
              freq: 587.33,
              delaySec: 0,
              durationSec: 0.055,
              gain: 0.055,
              type: "sine",
            },
            {
              freq: 698.46,
              delaySec: 0.045,
              durationSec: 0.075,
              gain: 0.055,
              type: "sine",
            },
          ],
          reducedTones: [
            { freq: 587.33, delaySec: 0, durationSec: 0.065, gain: 0.05, type: "sine" },
          ],
        };
      }
      return {
        tones: [
          { freq: 523.25, delaySec: 0, durationSec: 0.06, gain: 0.05, type: "sine" },
        ],
      };
    }
    case "blitzWrong":
      return {
        tones: [
          { freq: 196, delaySec: 0, durationSec: 0.085, gain: 0.055, type: "triangle" },
        ],
        haptic: 28,
      };
    case "blitzEnd":
      return {
        tones: [
          { freq: 523.25, delaySec: 0, durationSec: 0.1, gain: 0.055, type: "sine" },
          { freq: 392, delaySec: 0.1, durationSec: 0.16, gain: 0.055, type: "sine" },
        ],
        reducedTones: [
          { freq: 440, delaySec: 0, durationSec: 0.1, gain: 0.05, type: "sine" },
        ],
        haptic: [20, 30, 20],
      };
    case "solve":
    case "win":
      return {
        tones: [
          { freq: 523.25, delaySec: 0, durationSec: 0.09, gain: 0.06, type: "sine" },
          { freq: 659.25, delaySec: 0.07, durationSec: 0.1, gain: 0.06, type: "sine" },
          {
            freq: 783.99,
            delaySec: 0.14,
            durationSec: 0.18,
            gain: 0.065,
            type: "sine",
          },
        ],
        reducedTones: [
          { freq: 659.25, delaySec: 0, durationSec: 0.12, gain: 0.055, type: "sine" },
        ],
        haptic: [20, 30, 35],
      };
    case "achievement":
      return {
        tones: [
          { freq: 659.25, delaySec: 0, durationSec: 0.08, gain: 0.06, type: "sine" },
          {
            freq: 783.99,
            delaySec: 0.065,
            durationSec: 0.09,
            gain: 0.06,
            type: "sine",
          },
          { freq: 1046.5, delaySec: 0.13, durationSec: 0.2, gain: 0.065, type: "sine" },
        ],
        reducedTones: [
          { freq: 783.99, delaySec: 0, durationSec: 0.12, gain: 0.055, type: "sine" },
        ],
        haptic: [20, 30, 40],
      };
  }
}

export interface PuzzleSoundControllerOptions {
  readonly getPrefs: () => MadarikPrefs;
  readonly createAudioContext: () => AudioContextLike | null;
  readonly vibrate: (pattern: number | readonly number[]) => void;
  readonly prefersReducedMotion: () => boolean;
}

export interface PuzzleSoundController {
  unlock(): void;
  isUnlocked(): boolean;
  play(cue: PuzzleSoundCue, options?: PuzzleCueOptions): void;
}

/**
 * Creates a zero-asset Web Audio synthesizer + optional haptic feedback
 * controller. Never instantiates or plays audio until `unlock()` is called by
 * a real user gesture, and degrades to a silent no-op in unsupported/SSR envs.
 */
export function createPuzzleSoundController(
  deps: PuzzleSoundControllerOptions,
): PuzzleSoundController {
  let context: AudioContextLike | null = null;
  let unlocked = false;

  const ensureContext = (): AudioContextLike | null => {
    if (!unlocked) {
      return null;
    }
    if (context === null) {
      try {
        context = deps.createAudioContext();
      } catch {
        return null;
      }
    }
    if (context === null) {
      return null;
    }
    if (context.state === "suspended") {
      try {
        void context.resume();
      } catch {
        return null;
      }
    }
    return context;
  };

  return {
    unlock: () => {
      unlocked = true;
      if (deps.getPrefs().soundEnabled) {
        void ensureContext();
      }
    },
    isUnlocked: () => unlocked,
    play: (cue, options) => {
      if (!unlocked) {
        return;
      }

      const prefs = deps.getPrefs();
      const reducedMotion = deps.prefersReducedMotion();
      const recipe = resolveCueRecipe(cue, options);

      if (prefs.soundEnabled) {
        const ctx = ensureContext();
        if (ctx !== null) {
          const tones =
            reducedMotion && recipe.reducedTones ? recipe.reducedTones : recipe.tones;
          const baseTime = ctx.currentTime;
          for (const tone of tones) {
            try {
              const osc = ctx.createOscillator();
              const gainNode = ctx.createGain();
              const startAt = baseTime + tone.delaySec;
              const endAt = startAt + tone.durationSec;

              osc.type = tone.type;
              osc.frequency.setValueAtTime(tone.freq, startAt);
              if (tone.endFreq !== undefined) {
                osc.frequency.exponentialRampToValueAtTime(tone.endFreq, endAt);
              }

              gainNode.gain.setValueAtTime(0.0001, startAt);
              gainNode.gain.exponentialRampToValueAtTime(
                tone.gain,
                startAt + Math.min(0.012, tone.durationSec * 0.25),
              );
              gainNode.gain.exponentialRampToValueAtTime(0.0001, endAt);

              osc.connect(gainNode);
              gainNode.connect(ctx.destination);
              osc.start(startAt);
              osc.stop(endAt + 0.01);
            } catch {
              // Audio synthesis failures must never disrupt puzzle gameplay.
            }
          }
        }
      }

      if (prefs.hapticsEnabled && !reducedMotion && recipe.haptic !== undefined) {
        try {
          deps.vibrate(recipe.haptic);
        } catch {
          // Vibration API may be blocked or unsupported.
        }
      }
    },
  };
}

function defaultCreateAudioContext(): AudioContextLike | null {
  if (typeof window === "undefined") {
    return null;
  }
  const win = window as Window & {
    webkitAudioContext?: typeof AudioContext;
  };
  const AudioCtor = window.AudioContext ?? win.webkitAudioContext;
  if (typeof AudioCtor !== "function") {
    return null;
  }
  return new AudioCtor() as unknown as AudioContextLike;
}

function defaultVibrate(pattern: number | readonly number[]): void {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") {
    return;
  }
  navigator.vibrate(typeof pattern === "number" ? pattern : [...pattern]);
}

function defaultPrefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

const singletonController = createPuzzleSoundController({
  getPrefs: () => readMadarikPrefs(),
  createAudioContext: defaultCreateAudioContext,
  vibrate: defaultVibrate,
  prefersReducedMotion: defaultPrefersReducedMotion,
});

let gestureListenersRegistered = false;

function ensureGestureUnlockListeners(): void {
  if (gestureListenersRegistered || typeof window === "undefined") {
    return;
  }
  gestureListenersRegistered = true;

  const onGesture = () => {
    singletonController.unlock();
    window.removeEventListener("pointerdown", onGesture, true);
    window.removeEventListener("keydown", onGesture, true);
  };

  window.addEventListener("pointerdown", onGesture, { capture: true, passive: true });
  window.addEventListener("keydown", onGesture, { capture: true, passive: true });
}

export function unlockPuzzleAudio(): void {
  ensureGestureUnlockListeners();
  singletonController.unlock();
}

export function registerPuzzleAudioGestureUnlock(): void {
  ensureGestureUnlockListeners();
}

export function playPuzzleCue(cue: PuzzleSoundCue, options?: PuzzleCueOptions): void {
  ensureGestureUnlockListeners();
  singletonController.play(cue, options);
}
