import type { Framing, Lighting, Theme, Vec3, Viewport } from '../../types';
import { framing as doughFraming, lighting as doughLighting } from '../dough/camera';
import { mix, ramp, TURN_START, type IngredientsAct } from './layout';

const WIDE: Framing = { position: [0.014, 0.64, 0.75], target: [0.014, 0.03, 0.0], focal: 45, anchor: [0.375, 0.02] };
const WIDE_TALL: Framing = { position: [0.012, 0.66, 0.75], target: [0.006, 0.062, 0.0], focal: 29, anchor: [0, 0.65] };
/** A small lean towards the yeast. */
const YEAST: Framing = { position: [0.008, 0.545, 0.72], target: [0.009, 0.018, 0.045], focal: 51, anchor: [0.37, -0.04] };
const YEAST_TALL: Framing = { position: [0.008, 0.6, 0.72], target: [0.0, 0.03, 0.05], focal: 34, anchor: [0, 0.62] };

const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const between = (a: Framing, b: Framing, t: number): Framing => ({
  position: lerp3(a.position, b.position, t),
  target: lerp3(a.target, b.target, t),
  focal: mix(a.focal, b.focal, t),
  anchor: [mix(a.anchor?.[0] ?? 0, b.anchor?.[0] ?? 0, t), mix(a.anchor?.[1] ?? 0, b.anchor?.[1] ?? 0, t)],
});
const NO_LIFTS: readonly number[] = [0.4, 0.4, 0.4, 0.4];

/** Starts where the hero ends and ends where the mix begins, both read from the dough so they cannot drift apart. */
export function framing(p: number, act: IngredientsAct, viewport: Viewport): Framing {
  if (act === 'mix') return doughFraming(p, 'mix', viewport, NO_LIFTS);
  const wide = viewport.portrait ? WIDE_TALL : WIDE;
  if (p < 0.2) return between(doughFraming(1, 'hero', viewport, NO_LIFTS), wide, ramp(0, 0.14, p));
  if (p < TURN_START) return between(wide, viewport.portrait ? YEAST_TALL : YEAST, ramp(0.58, 0.66, p) * (1 - ramp(0.7, 0.79, p)));
  return between(wide, doughFraming(0, 'mix', viewport, NO_LIFTS), ramp(TURN_START, 1, p));
}

const REST = { azimuth: -64, elevation: 36 } as const;

export function lighting(p: number, act: IngredientsAct, theme: Theme): Lighting {
  if (act === 'mix') return doughLighting(p, 'mix', theme);
  const from = doughLighting(1, 'hero', theme), to = doughLighting(0, 'mix', theme);
  const down = ramp(0, 0.16, p), low = ramp(TURN_START, 1, p);
  const path = (a: number, b: number, c: number): number => mix(mix(a, b, down), c, low);
  return {
    mood: 'ambient',
    azimuth: path(from.azimuth!, REST.azimuth, to.azimuth!),
    elevation: path(from.elevation!, REST.elevation, to.elevation!),
    fill: from.fill,
  };
}
