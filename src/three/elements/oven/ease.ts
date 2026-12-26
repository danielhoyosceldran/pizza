export const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
/** Smooth 0..1 between a and b. */
export const ramp = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Lets the page breathe between heavy steps. */
export const pause = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));
