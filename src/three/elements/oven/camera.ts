import type { Framing, Lighting, Theme, Vec3, Viewport } from '../../types';
import { PREHEAT_EYE } from '../../shared/enamel';
import { framing as doughFraming, lighting as doughLighting } from '../dough/camera';
import { mix, ramp } from './ease';
import type { OvenAct } from './index';

type Anchor = readonly [x: number, y: number];
interface Shot { position: Vec3; target: Vec3; focal: number; anchor: Anchor }

const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const between = (a: Shot, b: Shot, t: number): Shot => ({
  position: lerp3(a.position, b.position, t), target: lerp3(a.target, b.target, t), focal: mix(a.focal, b.focal, t),
  anchor: [mix(a.anchor[0], b.anchor[0], t), mix(a.anchor[1], b.anchor[1], t)],
});
/** elevation in degrees, distance to the target, height of the target. */
const orbit = (elevation: number, distance: number, height: number, focal: number, anchor: Anchor): Shot => {
  const a = (elevation * Math.PI) / 180;
  return shot([0, height + distance * Math.sin(a), distance * Math.cos(a)], [0, height, 0], focal, anchor);
};
/** Between two shots that look at the pizza, around it instead of straight across. */
const around = (a: Shot, b: Shot, t: number): Shot => {
  const polar = ({ position: [, y, z], target }: Shot): [number, number] => [Math.atan2(y - target[1], z), Math.hypot(y - target[1], z)];
  const [ea, da] = polar(a), [eb, db] = polar(b), d = mix(da, db, t);
  const at = orbit((mix(ea, eb, t) * 180) / Math.PI, d, mix(a.target[1], b.target[1], t), 1, [mix(a.anchor[0], b.anchor[0], t), mix(a.anchor[1], b.anchor[1], t)]);
  return { ...at, focal: d * mix(a.focal / da, b.focal / db, t) };
};
const shot = (position: Vec3, target: Vec3, focal: number, anchor: Anchor): Shot => ({ position, target, focal, anchor });

// Desktop, then portrait.
const STARS = [shot(PREHEAT_EYE, [-0.105, 0.045, -0.2], 28, [0, 0]), shot(PREHEAT_EYE, [-0.105, 0.045, -0.2], 42, [0, 0])] as const;
const INSIDE = [shot([-0.03, 0.052, 0.235], [-0.012, 0.043, -0.2], 25, [0, 0.36]), shot([-0.02, 0.054, 0.17], [-0.008, 0.045, -0.2], 21, [0, 0.44])] as const;
const OUTSIDE = [shot([0, 0.05, 0.78], [0, 0.0, -0.2], 27, [0, 0.2]), shot([0, 0.06, 0.95], [0, 0, -0.2], 26, [0, 0.36])] as const;
/**
 * The bakes orbit around the pizza. Going round at a steady distance, with a focal length that follows it,
 * keeps the disc, some 29 cm once the rim has risen, the same size all the way: whole, on the right of the text.
 */
const GRAZE = [orbit(13, 0.48, 0.012, 29, [0.36, 0.1]), orbit(14, 0.5, 0.012, 25, [0, 0.36])] as const;
const LEAVE = [orbit(20, 0.52, 0.012, 31.2, [0.36, 0.02]), orbit(21, 0.54, 0.012, 26.7, [0, 0.36])] as const;
const TOPPING = [orbit(63.4, 0.894, 0, 51, [0.36, 0]), orbit(72.5, 0.996, 0, 51.5, [0, 0.42])] as const;
const GRILL = [orbit(21.8, 0.646, 0.01, 38.5, [0.36, -0.08]), orbit(21.3, 0.687, 0.01, 34.3, [0, 0.33])] as const;
const FINISH = [orbit(20.8, 0.535, 0.01, 32.4, [0.36, -0.06]), orbit(19.3, 0.636, 0.01, 32, [0, 0.36])] as const;

export function framing(p: number, act: OvenAct, viewport: Viewport): Framing {
  const v = viewport.portrait ? 1 : 0;
  switch (act) {
    case 'preheat':
      return p < 0.86 ? between(STARS[v], INSIDE[v], ramp(0.2, 0.8, p)) : between(INSIDE[v], OUTSIDE[v], ramp(0.86, 1, p));
    case 'bake1':
      if (p < 0.24) return around(overhead(viewport), GRAZE[v], ramp(0, 0.22, p));
      return around(GRAZE[v], LEAVE[v], 0.3 * ramp(0.24, 0.8, p) + 0.7 * ramp(0.72, 1, p));
    case 'bake2':
      if (p < 0.34) return around(LEAVE[v], TOPPING[v], ramp(0, 0.2, p));
      return p < 0.9 ? around(TOPPING[v], GRILL[v], ramp(0.34, 0.48, p)) : around(GRILL[v], FINISH[v], ramp(0.9, 1, p));
  }
}

/** Where the tray is along z: 0 under the pizza. It slides in from behind to take it, once the text above has left its way, and goes back into the oven at the end. */
export function traySlide(p: number, act: OvenAct): number {
  if (act === 'bake1') return -0.62 * (1 - ramp(0.09, 0.17, p));
  return act === 'bake2' ? -0.744 * ramp(0.922, 0.957, p) : 0;
}
/** How much of the pizza stands on the tray, 0..1. */
export const onTray = (p: number, act: OvenAct): number => 1 - ramp(0.04, 0.33, -traySlide(p, act));

/** Asked of `dough` itself, so the cut from `stretch` stays exact if its camera changes. */
function overhead(viewport: Viewport): Shot {
  const { position, target, focal, anchor } = doughFraming(1, 'stretch', viewport, []);
  return { position, target, focal, anchor: anchor ?? [0, 0] };
}

/** The key light plays the grill on whatever stands on the tray: almost straight down. */
export function lighting(p: number, act: OvenAct, theme: Theme): Lighting {
  switch (act) {
    // The change of colour happens once the oven covers the page.
    case 'preheat': return { mood: 'ambient', mix: { mood: 'fire', amount: ramp(0.08, 0.12, p) } };
    case 'bake1': {
      // Leaves the light where the second bake picks it up.
      const inside = ramp(0.05, 0.2, p), leave = 0.5 * ramp(0.85, 1, p);
      const from = doughLighting(1, 'stretch', theme);
      return {
        mood: from.mood, mix: { mood: 'fire', amount: mix(from.mix?.amount ?? 0, 1, ramp(0, 0.12, p)) },
        azimuth: mix(mix(from.azimuth ?? 58, 12, inside), -40, leave), elevation: mix(mix(from.elevation ?? 29, 74, inside), 50, leave),
        darkShadow: mix(from.darkShadow ?? 0, 1, ramp(0.01, 0.1, p)),
        rim: mix(mix(from.rim ?? 1, 0.5, inside), 1.1, leave), key: mix(mix(from.key ?? 1, 1.15, inside), 1, leave), fill: mix(from.fill ?? 1, 1, inside),
      };
    }
    case 'bake2': {
      const inside = Math.max(0.5 * (1 - ramp(0, 0.18, p)), ramp(0.36, 0.5, p) * (1 - ramp(0.9, 1, p)));
      const grill = ramp(0.48, 0.6, p) * (1 - ramp(0.88, 0.97, p));
      return { mood: 'ambient', mix: { mood: 'fire', amount: 1 - ramp(0.92, 1, p) }, darkShadow: 1 - ramp(0.92, 1, p), azimuth: mix(-40, 12, inside), elevation: mix(50, 74, inside), rim: mix(1.1, 0.5, inside), key: mix(1, 1.15, inside) + 0.5 * grill };
    }
  }
}
