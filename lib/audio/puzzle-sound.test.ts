import { describe, expect, it, vi } from "vitest";

import {
  createPuzzleSoundController,
  type AudioContextLike,
  type AudioGainLike,
  type AudioOscillatorLike,
} from "./puzzle-sound";

function createMockAudioContext() {
  const oscillators: Array<{
    type: OscillatorType;
    setValueCalls: Array<[number, number]>;
    rampCalls: Array<[number, number]>;
    startCalls: Array<number | undefined>;
    stopCalls: Array<number | undefined>;
  }> = [];

  const resume = vi.fn();

  const ctx: AudioContextLike = {
    currentTime: 10,
    state: "running",
    destination: { connect: vi.fn() },
    resume,
    createOscillator: (): AudioOscillatorLike => {
      const record = {
        type: "sine" as OscillatorType,
        setValueCalls: [] as Array<[number, number]>,
        rampCalls: [] as Array<[number, number]>,
        startCalls: [] as Array<number | undefined>,
        stopCalls: [] as Array<number | undefined>,
      };
      oscillators.push(record);
      return {
        get type() {
          return record.type;
        },
        set type(value: OscillatorType) {
          record.type = value;
        },
        frequency: {
          setValueAtTime: (v, t) => record.setValueCalls.push([v, t]),
          exponentialRampToValueAtTime: (v, t) => record.rampCalls.push([v, t]),
        },
        connect: vi.fn(),
        start: (when) => record.startCalls.push(when),
        stop: (when) => record.stopCalls.push(when),
      };
    },
    createGain: (): AudioGainLike => ({
      gain: {
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
    }),
  };

  return { ctx, oscillators, resume };
}

describe("createPuzzleSoundController", () => {
  it("produces zero audio and zero haptics before first user interaction", () => {
    const mock = createMockAudioContext();
    const createAudioContext = vi.fn(() => mock.ctx);
    const vibrate = vi.fn();

    const controller = createPuzzleSoundController({
      getPrefs: () => ({ soundEnabled: true, hapticsEnabled: true }),
      createAudioContext,
      vibrate,
      prefersReducedMotion: () => false,
    });

    expect(controller.isUnlocked()).toBe(false);
    controller.play("win");
    controller.play("tap");

    expect(createAudioContext).not.toHaveBeenCalled();
    expect(mock.oscillators).toHaveLength(0);
    expect(vibrate).not.toHaveBeenCalled();
  });

  it("plays cues and pitch-scaled group reveals once unlocked", () => {
    const mock = createMockAudioContext();
    const createAudioContext = vi.fn(() => mock.ctx);
    const vibrate = vi.fn();

    const controller = createPuzzleSoundController({
      getPrefs: () => ({ soundEnabled: true, hapticsEnabled: true }),
      createAudioContext,
      vibrate,
      prefersReducedMotion: () => false,
    });

    controller.unlock();
    expect(controller.isUnlocked()).toBe(true);

    controller.play("groupReveal", { difficulty: 1 });
    controller.play("groupReveal", { difficulty: 4 });

    expect(createAudioContext).toHaveBeenCalledTimes(1);
    expect(mock.oscillators).toHaveLength(4);
    expect(mock.oscillators[0]!.setValueCalls[0]![0]).toBeLessThan(
      mock.oscillators[2]!.setValueCalls[0]![0],
    );
    expect(vibrate).toHaveBeenCalledWith(15);
  });

  it("escalates Speed Blitz feedback for combos >= 3 and >= 10", () => {
    const mock = createMockAudioContext();
    const controller = createPuzzleSoundController({
      getPrefs: () => ({ soundEnabled: true, hapticsEnabled: false }),
      createAudioContext: () => mock.ctx,
      vibrate: vi.fn(),
      prefersReducedMotion: () => false,
    });

    controller.unlock();
    controller.play("blitzCorrect", { combo: 1 });
    controller.play("blitzCorrect", { combo: 4 });
    controller.play("blitzCorrect", { combo: 12 });

    expect(mock.oscillators).toHaveLength(5);
    expect(mock.oscillators[0]!.setValueCalls[0]![0]).toBeCloseTo(523.25);
    expect(mock.oscillators[1]!.setValueCalls[0]![0]).toBeCloseTo(587.33);
    expect(mock.oscillators[3]!.setValueCalls[0]![0]).toBeCloseTo(783.99);
  });

  it("respects soundEnabled = false, hapticsEnabled = false, and prefers-reduced-motion", () => {
    const mock = createMockAudioContext();
    const vibrate = vi.fn();
    let soundEnabled = false;
    let reducedMotion = false;

    const controller = createPuzzleSoundController({
      getPrefs: () => ({ soundEnabled, hapticsEnabled: true }),
      createAudioContext: () => mock.ctx,
      vibrate,
      prefersReducedMotion: () => reducedMotion,
    });

    controller.unlock();
    controller.play("win");
    expect(mock.oscillators).toHaveLength(0);
    expect(vibrate).toHaveBeenCalledTimes(1);

    // Under reduced motion: suppresses vibration and softens celebratory chords to 1 tone.
    soundEnabled = true;
    reducedMotion = true;
    vibrate.mockClear();
    controller.play("win");

    expect(vibrate).not.toHaveBeenCalled();
    expect(mock.oscillators).toHaveLength(1);
  });

  it("safely no-ops when AudioContext is unavailable or throws", () => {
    const controller = createPuzzleSoundController({
      getPrefs: () => ({ soundEnabled: true, hapticsEnabled: true }),
      createAudioContext: () => null,
      vibrate: () => {
        throw new Error("blocked");
      },
      prefersReducedMotion: () => false,
    });

    expect(() => controller.unlock()).not.toThrow();
    expect(() => controller.play("achievement")).not.toThrow();
  });
});
