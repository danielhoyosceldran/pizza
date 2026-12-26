import type { Framing, Lighting, Theme, Viewport } from '../../types';
import { framing as doughFraming, lighting as doughLighting } from '../dough/camera';
import { framing as ovenFraming, lighting as ovenLighting } from '../oven/camera';
import { mix, ramp } from './ease';
import type { PizzaAct } from './index';

/** Turn around the pizza and elevation in degrees, distance, target, focal and anchor. */
interface View { turn: number; rise: number; far: number; target: readonly [number, number, number]; focal: number; anchor: readonly [number, number] }
/** Desktop, then portrait. The slice leaves to the right, and its cut face looks at the camera. */
const OPENED: readonly View[] = [
  { turn: -40, rise: 27, far: 0.70, target: [0.022, 0.008, 0.034], focal: 43, anchor: [0.36, -0.04] },
  { turn: -30, rise: 33, far: 0.86, target: [0.02, 0.008, 0.03], focal: 38, anchor: [0, 0.34] },
];

function finish(p: number, viewport: Viewport): Framing {
  const start = ovenFraming(1, 'bake2', viewport), to = OPENED[viewport.portrait ? 1 : 0]!, t = ramp(0.12, 0.62, p);
  const [sx, sy, sz] = start.target, dx = start.position[0] - sx, dy = start.position[1] - sy, dz = start.position[2] - sz;
  const flat = Math.hypot(dx, dz), far0 = Math.hypot(flat, dy);
  const turn = mix(Math.atan2(dx, dz), (to.turn * Math.PI) / 180, t), rise = mix(Math.atan2(dy, flat), (to.rise * Math.PI) / 180, t), far = mix(far0, to.far, t);
  const target = [mix(sx, to.target[0], t), mix(sy, to.target[1], t), mix(sz, to.target[2], t)] as const;
  return {
    position: [target[0] + Math.sin(turn) * Math.cos(rise) * far, target[1] + Math.sin(rise) * far, target[2] + Math.cos(turn) * Math.cos(rise) * far],
    // The pizza keeps its size on screen while the lens gets longer.
    target, focal: far * mix(start.focal / far0, to.focal / to.far, t),
    anchor: [mix(start.anchor?.[0] ?? 0, to.anchor[0], t), mix(start.anchor?.[1] ?? 0, to.anchor[1], t)],
  };
}

/** From above, so that every topping can be told apart, but low enough to see it stand on the pizza. */
const IDEAS: readonly View[] = [
  { turn: 0, rise: 54, far: 0.82, target: [0, 0.008, 0], focal: 47.5, anchor: [0.36, 0] },
  { turn: 0, rise: 60, far: 0.94, target: [0, 0.008, 0], focal: 48, anchor: [0, 0.40] },
];
function ideas(p: number, viewport: Viewport): Framing {
  const v = viewport.portrait ? 1 : 0, a = OPENED[v]!, b = IDEAS[v]!, t = ramp(0.02, 0.40, p), far = mix(a.far, b.far, t);
  const turn = (mix(a.turn, b.turn, t) * Math.PI) / 180, rise = (mix(a.rise, b.rise, t) * Math.PI) / 180;
  const target = [mix(a.target[0], b.target[0], t), mix(a.target[1], b.target[1], t), mix(a.target[2], b.target[2], t)] as const;
  return {
    position: [target[0] + Math.sin(turn) * Math.cos(rise) * far, target[1] + Math.sin(rise) * far, target[2] + Math.cos(turn) * Math.cos(rise) * far],
    target, focal: far * mix(a.focal / a.far, b.focal / b.far, t), anchor: [mix(a.anchor[0], b.anchor[0], t), mix(a.anchor[1], b.anchor[1], t)],
  };
}

/** Others own the camera until the pizza is out of the oven: ask them, so that the pizza alone looks as it will with them. */
export function framing(p: number, act: PizzaAct, viewport: Viewport): Framing {
  if (act === 'finish') return finish(p, viewport);
  if (act === 'ideas') return ideas(p, viewport);
  return act === 'stretch' ? doughFraming(p, act, viewport, []) : ovenFraming(p, act, viewport);
}

export function lighting(p: number, act: PizzaAct, theme: Theme): Lighting {
  if (act === 'finish') {
    const from = ovenLighting(1, 'bake2', theme), t = ramp(0.15, 0.6, p);
    // It follows the camera around, so that the crumb is lit from the side and the steam from behind.
    return { ...from, azimuth: mix(from.azimuth ?? -40, -88, t), elevation: mix(from.elevation ?? 50, 44, t), rim: mix(from.rim ?? 1, theme === 'light' ? 0.9 : 0.6, t) };
  }
  if (act === 'ideas') {
    const from = lighting(1, 'finish', theme), t = ramp(0.02, 0.4, p);
    // From behind, as food is photographed: oil, sauce and cheese shine towards the camera.
    return { ...from, azimuth: mix(from.azimuth ?? -88, -128, t), elevation: mix(from.elevation ?? 44, 46, t), rim: mix(from.rim ?? 1, theme === 'light' ? 1 : 0.7, t) };
  }
  return act === 'stretch' ? doughLighting(p, act, theme) : ovenLighting(p, act, theme);
}
