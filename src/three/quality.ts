import type { Quality } from './types';

const ORDER: readonly Quality[] = ['high', 'medium', 'low'];
export const MAX_PIXEL_RATIO: Record<Quality, number> = { high: 2, medium: 1.5, low: 1 };

export function initialQuality(): Quality {
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const touch = matchMedia('(pointer: coarse)').matches;
  if (memory <= 3 || navigator.hardwareConcurrency <= 4) return touch ? 'low' : 'medium';
  return touch ? 'medium' : 'high';
}

/** Steps quality down when frames stay slow. It never steps back up, so it cannot oscillate. */
export class QualityGovernor {
  readonly #limit: number;
  readonly #onDrop: (quality: Quality) => void;
  #quality: Quality;
  #sum = 0;
  #count = 0;
  #ignoreUntil = 0;

  constructor(quality: Quality, onDrop: (quality: Quality) => void) {
    this.#quality = quality;
    this.#onDrop = onDrop;
    // Slowest acceptable average frame: 50 fps on desktop, 32 on touch devices.
    this.#limit = matchMedia('(pointer: coarse)').matches ? 1000 / 32 : 1000 / 50;
  }

  /** Loading and compiling are slow by nature: do not judge those frames. */
  pause(now: number, duration = 1200): void {
    this.#ignoreUntil = now + duration;
    this.#sum = this.#count = 0;
  }

  sample(now: number, delta: number): void {
    // Long gaps mean the loop was idle or the tab hidden, not a slow frame.
    if (now < this.#ignoreUntil || delta > 250) return;
    this.#sum += delta;
    if (++this.#count < 75) return;
    const average = this.#sum / this.#count;
    this.#sum = this.#count = 0;
    const next = ORDER[ORDER.indexOf(this.#quality) + 1];
    if (average <= this.#limit || !next) return;
    this.#quality = next;
    this.pause(now);
    this.#onDrop(next);
  }
}
