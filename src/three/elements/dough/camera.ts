import type { Framing, Lighting, Theme, Vec3, Viewport } from '../../types';
import { mix, ramp } from './ease';
import type { DoughAct } from './index';

type Anchor = readonly [x: number, y: number];
interface Shot { position: Vec3; target: Vec3; focal: number; anchor: Anchor }

const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const between = (a: Shot, b: Shot, t: number): Framing => ({
  position: lerp3(a.position, b.position, t),
  target: lerp3(a.target, b.target, t),
  focal: mix(a.focal, b.focal, t),
  anchor: [mix(a.anchor[0], b.anchor[0], t), mix(a.anchor[1], b.anchor[1], t)],
});
const shot = (position: Vec3, target: Vec3, focal: number, anchor: Anchor): Shot => ({ position, target, focal, anchor });

/** Start and end of each act: [desktop, desktop end, portrait, portrait end]. The end of one is the start of the next. */
const HERO = [shot([0, 0.09, 1.2], [0, 0.035, 0], 85, [0, -0.1]), shot([0, 0.16, 0.7], [0, 0.05, 0], 50, [0, 0])] as const;
const HERO_TALL = [shot([0, 0.09, 1.2], [0, 0.035, 0], 85, [0, 0.1]), shot([0, 0.16, 0.7], [0, 0.05, 0], 50, [0, 0.1])] as const;
const MIX = shot([0, 0.62, 0.06], [0, 0.08, 0], 36, [0.36, 0]);
const MIX_TALL = shot([0, 0.62, 0.06], [0, 0.08, 0], 34, [0, 0.42]);
/** Tall screens are narrow: wide enough for the ingredients to spin in frame, then closes on the dough. */
const MIX_TALL_OPEN = shot([0, 0.62, 0.06], [0, 0.08, 0], 23, [0, 0.42]);
const REST = shot([0, 0.17, 1.1], [0, 0.03, 0], 118, [0.42, -0.2]);
const REST_TALL = shot([0, 0.17, 1.1], [0, 0.03, 0], 104, [0, 0.36]);
const COLD = shot([0, 0.28, 1.15], [0, 0.03, 0], 108, [0.42, -0.12]);
const COLD_TALL = shot([0, 0.28, 1.15], [0, 0.03, 0], 98, [0, 0.3]);
const DIVIDE = shot([0, 0.35, 0.9], [0, 0.025, 0], 66, [0.4, -0.12]);
const DIVIDE_TALL = shot([0, 0.42, 0.95], [0.01, 0.025, -0.02], 62, [0, 0.3]);
const PROOF = shot([0, 0.12, 0.8], [0, 0.034, 0], 92, [0.42, -0.12]);
const PROOF_TALL = shot([0, 0.12, 0.8], [0, 0.034, 0], 87, [0, 0.36]);
const STRETCH = shot([0, 0.9, 0.3], [0, 0, 0], 60, [0.4, 0]);
const STRETCH_TALL = shot([0, 1, 0.08], [0, 0, 0], 54, [0, 0.42]);

export function framing(progress: number, act: DoughAct, { portrait }: Viewport, lifts: readonly number[]): Framing {
  const pick = (a: Shot, b: Shot): Shot => (portrait ? b : a);
  switch (act) {
    case 'hero': return between(portrait ? HERO_TALL[0] : HERO[0], portrait ? HERO_TALL[1] : HERO[1], ramp(0.2, 1, progress));
    case 'mix':
      if (portrait && progress < 0.5) return between(MIX_TALL_OPEN, MIX_TALL, ramp(0.3, 0.49, progress));
      return between(pick(MIX, MIX_TALL), pick(REST, REST_TALL), ramp(0.6, 0.95, progress));
    case 'rest': return between(pick(REST, REST_TALL), pick(REST, REST_TALL), 0);
    case 'cold': return between(foldShot(1, portrait, lifts), pick(COLD, COLD_TALL), ramp(0, 0.15, progress));
    case 'divide': return between(pick(COLD, COLD_TALL), pick(DIVIDE, DIVIDE_TALL), ramp(0, 0.35, progress));
    case 'proof': return between(pick(DIVIDE, DIVIDE_TALL), pick(PROOF, PROOF_TALL), ramp(0, 0.4, progress));
    case 'stretch': return between(pick(PROOF, PROOF_TALL), pick(STRETCH, STRETCH_TALL), ramp(0, portrait ? 0.24 : 0.32, progress));
    case 'folds': return between(pick(REST, REST_TALL), foldShot(progress, portrait, lifts), ramp(0, 0.04, progress));
  }
}

/** Closer as the pulls get shorter, so the grip always stays above the frame. */
function foldShot(progress: number, portrait: boolean, lifts: readonly number[]): Shot {
  const round = Math.min(3, Math.floor(progress * 4));
  const t = progress * 4 - round;
  const lift = mix(lifts[round]!, lifts[Math.min(3, round + 1)]!, ramp(0.7, 1, t));
  const close = (0.4 - lift) / 0.18;
  return portrait
    ? shot([0, 0.29, 1.2], [0, 0.06, 0], mix(88, 100, close), [0.04, mix(0.24, 0.34, close)])
    : shot([0, 0.3, 1.2], [0, 0.075, 0], mix(85, 112, close), [0.42, mix(-0.22, -0.08, close)]);
}

/** The key light travels: each act starts where the last one left it. */
export function lighting(p: number, act: DoughAct, theme: Theme): Lighting {
  // The pink room is so bright that it hides the wet sheen: less fill lets the key light draw the shape.
  return { ...light(p, act), fill: theme === 'light' ? 0.72 - (act === 'stretch' ? 0.14 * ramp(0.1, 0.4, p) : 0) : 1 };
}

function light(p: number, act: DoughAct): Lighting {
  switch (act) {
    case 'hero': return { mood: 'ambient', azimuth: -48, elevation: 48 };
    case 'mix': return { mood: 'ambient', azimuth: mix(-82, -48, ramp(0.65, 1, p)), elevation: mix(26, 48, ramp(0.65, 1, p)) };
    case 'rest': return { mood: 'ambient', key: 1 - 0.15 * ramp(0, 0.4, p) * (1 - ramp(0.9, 1, p)) };
    case 'folds': return { mood: 'ambient', azimuth: mix(-48, -68, ramp(0, 0.08, p)), elevation: mix(48, 38, ramp(0, 0.08, p)) };
    case 'cold': {
      const cold = ramp(0, 0.1, p) * (1 - ramp(0.9, 1, p));
      const turn = mix(0, 180, ramp(0.05, 0.95, p));
      return { mood: 'ambient', mix: { mood: 'cold', amount: cold }, azimuth: -68 - turn, elevation: mix(38, 30, ramp(0, 0.15, p)), key: 1 + 0.25 * cold };
    }
    case 'divide': return { mood: 'ambient', azimuth: mix(112, 62, ramp(0, 0.3, p)), elevation: mix(30, 40, ramp(0, 0.3, p)) };
    case 'proof': return { mood: 'ambient', azimuth: mix(62, 60, ramp(0, 0.5, p)), elevation: mix(40, 36, ramp(0, 0.5, p)), rim: mix(1, 1.7, ramp(0, 0.5, p)) };
    case 'stretch': return { mood: 'ambient', mix: { mood: 'fire', amount: 0.18 * ramp(0.35, 0.65, p) }, azimuth: mix(60, 58, ramp(0, 0.3, p)), elevation: mix(36, 29, ramp(0.05, 0.35, p)), rim: mix(1.7, 1.2, ramp(0, 0.3, p)) };
  }
}
