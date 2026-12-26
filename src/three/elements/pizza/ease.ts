export const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
/** Smooth 0..1 between a and b. */
export const ramp = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const pause = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

/** Seeded random numbers, 0..1. */
export function randomFrom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth value noise in 2D, about -0.5..0.5. `wrapX` cells makes it repeat along x. */
export function createNoise(seed: number): (x: number, y: number, wrapX?: number) => number {
  const random = randomFrom(seed);
  const lattice = Float32Array.from({ length: 4096 }, () => random() - 0.5);
  const at = (x: number, y: number, wrap: number): number => lattice[(((wrap ? ((x % wrap) + wrap) % wrap : x) & 63) + ((y & 63) << 6))]!;
  return (x, y, wrap = 0) => {
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = x - x0, fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const top = at(x0, y0, wrap) * (1 - sx) + at(x0 + 1, y0, wrap) * sx;
    const bottom = at(x0, y0 + 1, wrap) * (1 - sx) + at(x0 + 1, y0 + 1, wrap) * sx;
    return top + (bottom - top) * sy;
  };
}
