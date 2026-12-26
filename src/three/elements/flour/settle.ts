import type { Quality } from '../../types';
import { PLACE } from '../ingredients/layout';
import type { Clouds } from './clouds';
import { mix, ramp, randomFrom } from './ease';

interface Wisp { angle: number; far: number; up: number; size: number; late: number; turn: number; seed: number; shape: number; mirror: boolean }
const wisps = (count: number, seed: number): readonly Wisp[] => {
  const random = randomFrom(seed);
  return Array.from({ length: count }, (_, i) => ({
    angle: i * 2.39996 + random(), far: random(), up: random(), size: random(), late: random(), turn: random() * 6.283, seed: 0.01 + 0.98 * random(), shape: random() < 0.5 ? 0 : 1, mirror: random() < 0.5,
  }));
};
const HEAPS = [wisps(13, 501), wisps(13, 733)] as const;
const ARMS = wisps(14, 1511);
const BOARD = wisps(22, 2203);
const SHARE: Record<Quality, number> = { high: 1, medium: 0.75, low: 0.5 };

/** The cloud of the hero parts in two, comes down on the heaps and goes out. p: the `ingredients` act; over at 0.2. */
export function settle(clouds: Clouds, p: number, quality: Quality): void {
  if (p <= 0 || p >= 0.2) return;
  for (let h = 0; h < 2; h++) {
    const heap = h ? PLACE.strongFlour : PLACE.flour;
    for (let i = 0; i < HEAPS[h]!.length * SHARE[quality]; i++) {
      const w = HEAPS[h]![i]!;
      const start = -0.03 + 0.05 * w.late + 0.03 * h, down = ramp(start, start + 0.1, p);
      const spread = ramp(start + 0.06, start + 0.16, p);
      const far = mix(0.03 + 0.08 * w.far, 0.035 + 0.05 * w.far, down) + 0.06 * spread * (0.4 + w.far);
      const size = mix(0.12 + 0.10 * w.size, 0.075 + 0.06 * w.size, down) + 0.05 * spread;
      const puff = clouds.next();
      puff.x = mix(heap.x * 0.45, heap.x, down) + Math.cos(w.angle) * far;
      puff.z = mix(heap.z, heap.z, down) + Math.sin(w.angle) * far * 0.8;
      puff.y = mix(0.12 + 0.16 * w.up, 0.028 + 0.03 * w.up * (1 - spread), down);
      puff.width = size * (1.1 + 0.9 * spread);
      puff.height = size * (1 - 0.45 * spread);
      puff.turn = w.turn * (1 - spread) + p * 3 * (w.seed - 0.5);
      puff.shape = w.shape;
      puff.mirror = w.mirror;
      puff.seed = w.seed;
      puff.worn = 0.12 + 0.12 * down + 0.2 * spread;
      puff.alpha = 0.95 * (1 - 0.35 * spread) * (1 - ramp(0.09 + 0.05 * w.late, 0.15 + 0.045 * w.late, p));
      puff.lit = 0.8 + 0.2 * w.up;
    }
  }
}

/** Fine dust that the arms of the mix leave in the air. */
export function whirl(clouds: Clouds, p: number, quality: Quality): void {
  const strength = ramp(0.04, 0.16, p) * (1 - ramp(0.42, 0.6, p));
  if (strength <= 0) return;
  const spin = 0.55 + 7.4 * p + 1.5 * p * p, inwards = ramp(0.2, 0.6, p);
  for (let i = 0; i < ARMS.length * SHARE[quality]; i++) {
    const w = ARMS[i]!;
    const far = mix(0.085 + 0.09 * w.far, 0.05 + 0.03 * w.far, inwards);
    const angle = (i % 2) * Math.PI + (w.late - 0.5) * 1.5 - far * 9 + spin * 0.95;
    const size = 0.055 + 0.05 * w.size;
    const puff = clouds.next();
    puff.x = Math.cos(angle) * far;
    puff.z = Math.sin(angle) * far;
    puff.y = 0.05 + 0.05 * w.up;
    // Drawn out along the turn: seen from above, z runs down the screen.
    puff.width = size * 0.8;
    puff.height = size * 1.9;
    puff.turn = -angle + 0.35;
    puff.shape = w.shape;
    puff.mirror = w.mirror;
    puff.seed = w.seed;
    puff.worn = 0.4 + 0.15 * w.late + 0.12 * inwards;
    puff.alpha = 0.5 * strength;
    puff.lit = 0.8;
  }
}

/** A low breath of flour from the board: when the ball lands on it, and when what is left over jumps. t: 0..1. */
export function breath(clouds: Clouds, t: number, radius: number, strength: number, quality: Quality): void {
  if (t <= 0 || t >= 1) return;
  const go = 1 - (1 - t) ** 3;
  for (let i = 0; i < BOARD.length * SHARE[quality]; i++) {
    const w = BOARD[i]!;
    const far = radius + (0.01 + 0.07 * w.far) * go, size = (0.045 + 0.05 * w.size) * (0.45 + 0.85 * go);
    const puff = clouds.next();
    puff.x = Math.cos(w.angle) * far;
    puff.z = Math.sin(w.angle) * far;
    puff.y = 0.006 + size * 0.24 + 0.016 * w.up * go;
    puff.width = size * 2.3;
    puff.height = size * 0.8;
    puff.turn = (w.turn - 3.14) * 0.25;
    puff.shape = w.shape;
    puff.mirror = w.mirror;
    puff.seed = w.seed;
    puff.worn = 0.14 + 0.3 * t;
    puff.alpha = strength * ramp(0, 0.12, t) * (1 - ramp(0.25, 1, t));
    puff.lit = 0.9;
  }
}
