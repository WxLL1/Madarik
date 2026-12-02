export function noteInteraction(ref: { current: number | null }): void {
  if (ref.current === null) {
    ref.current = Date.now();
  }
}

export function measureElapsedMs(ref: { current: number | null }): number {
  return ref.current === null ? 0 : Math.max(0, Date.now() - ref.current);
}
