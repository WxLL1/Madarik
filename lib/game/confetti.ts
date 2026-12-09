const RAMP_VARIABLES = ["--d1", "--d2", "--d3", "--d4"] as const;

function readRampColors(): string[] {
  if (typeof document === "undefined") {
    return [];
  }

  const styles = getComputedStyle(document.documentElement);
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const context = canvas.getContext("2d");
  if (context === null) {
    return [];
  }

  return RAMP_VARIABLES.flatMap((name) => {
    const value = styles.getPropertyValue(name).trim();
    if (value.length === 0) {
      return [];
    }

    context.clearRect(0, 0, 1, 1);
    context.fillStyle = value;
    context.fillRect(0, 0, 1, 1);
    const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data;
    return alpha === 0 ? [] : [`rgb(${red} ${green} ${blue})`];
  });
}

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/**
 * Triggers reduced-motion-aware celebratory confetti painted in Madarik's
 * sunset difficulty palette (`--d1..--d4`).
 */
export async function fireMadarikConfetti(options?: {
  readonly isCancelled?: () => boolean;
}): Promise<void> {
  if (typeof window === "undefined" || prefersReducedMotion()) {
    return;
  }

  const { default: confetti } = await import("canvas-confetti");
  if (options?.isCancelled?.()) {
    return;
  }

  confetti({
    particleCount: 110,
    spread: 75,
    origin: { y: 0.6 },
    colors: readRampColors(),
  });
}
