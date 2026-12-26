import type { StepId } from './recipe';

/** The dough at each step, seen from the side. Box of 48 x 30, floor at 26. */
export const silhouettes: Record<StepId, string> = {
  mix: '<path d="M4 26c0-4 3-6 6-6s3-4 7-4 4 3 7 3 3-6 9-6 10 5 10 13z"/><circle cx="13" cy="9" r="2.6"/><circle cx="25" cy="6" r="1.7"/>',
  rest: '<path d="M4 26c0-7 8-11 20-11s20 4 20 11z"/>',
  folds: '<path d="M9 26c0-7 8-8 10-15 1-3 0-6-1-9h12c-1 3-2 6-1 9 2 7 10 8 10 15z"/>',
  cold: '<path d="M5 26C5 14 13 8 24 8s19 6 19 18z"/>',
  divide: '<path d="M3 26c0-7 4-11 9.5-11S22 19 22 26z"/><path d="M27 21c0-6 4-10 9-10s9 4 9 10z"/>',
  proof: '<path d="M3 26C2 12 11 4 24 4s22 8 21 22z"/><circle cx="16" cy="18" r="1.8"/><circle cx="29" cy="12" r="3.2"/>',
  preheat: '<path d="M5 3h38v23H5z"/><path d="M11 9h26M9 19h30"/>',
  stretch: '<path d="M2 26c0-4 2-6 5-6s3 2 6 2h22c3 0 3-2 6-2s5 2 5 6z"/>',
  bake1: '<path d="M2 26c-1-8 3-12 7-12 5 0 6 4 7 7h16c1-3 2-7 7-7 4 0 8 4 7 12z"/>',
  bake2: '<path d="M2 26c-1-8 3-12 7-12 5 0 6 4 7 7h16c1-3 2-7 7-7 4 0 8 4 7 12z"/><path d="M17 20c0-3 5-4 6 0M25 20c1-6 6-5 6 0"/>',
};
