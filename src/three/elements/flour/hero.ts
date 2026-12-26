import type { Quality } from '../../types';
import type { Clouds } from './clouds';
import { clamp01, mix, ramp, randomFrom } from './ease';

/** Seconds from the start of the fall until the dough touches, and to t = 1. Same clock as `dough`. */
export const FALL = 0.9, HIT = 0.55;
/** Radius where the flour is squeezed out from under the dough. */
export const LANDING_RING = 0.088;

interface Jet { angle: number; up: number; reach: number; wide: number; shape: number; mirror: boolean; late: number }

/** Directions the flour is thrown in. Uneven on purpose: a splash has strong and weak sides. */
export const JETS: readonly Jet[] = (() => {
  const random = randomFrom(311);
  return Array.from({ length: 26 }, (_, i) => {
    const angle = (i / 26) * Math.PI * 2 + (random() - 0.5) * 0.3;
    const strong = 0.62 + 0.38 * Math.sin(angle * 2 + 0.8) * Math.sin(angle * 3 + 2.1) + 0.25 * random();
    return { angle, up: 0.2 + 0.85 * random() ** 1.3, reach: 0.10 + 0.13 * strong, wide: 0.5 + 0.45 * random(), shape: random() < 0.45 ? 2 : 3, mirror: random() < 0.5, late: random() * 0.012 };
  });
})();

interface Billow { angle: number; up: number; reach: number; size: number; turn: number; shape: number; mirror: boolean; life: number; order: number; deep: number }
const billows = (count: number, seed: number): readonly Billow[] => {
  const random = randomFrom(seed);
  return Array.from({ length: count }, (_, i) => ({
    angle: i * 2.39996 + random() * 0.7, up: random(), reach: random(), size: 0.7 + 0.6 * random(), turn: random() * 6.283,
    shape: random() < 0.5 ? 0 : 1, mirror: random() < 0.5, life: random(), order: (i + random() * 0.6) / count, deep: random(),
  }));
};
const BURST = billows(20, 77), SHED = billows(30, 905), STREAMS = billows(26, 41);
const SHARE: Record<Quality, number> = { high: 1, medium: 0.7, low: 0.45 };

/** The crown of flour that jumps when the dough lands. seconds: since the hit. */
export function burst(clouds: Clouds, seconds: number, support: number, strength: number, quality: Quality): void {
  if (seconds <= 0 || strength <= 0) return;
  const share = SHARE[quality];
  for (const jet of JETS) {
    const t = seconds - jet.late;
    if (t <= 0) continue;
    const across = Math.cos(jet.angle) * Math.cos(jet.up), high = Math.sin(jet.up);
    const seen = Math.hypot(across, high);
    // Thrown at the lens or straight away from it, a jet is only a blob: the bursts cover those.
    if (seen < 0.42) continue;
    const long = jet.reach * 1.25 * (1 - Math.exp(-9.5 * t)) * seen;
    const sink = 0.10 * t * t;
    const puff = clouds.next();
    const base = LANDING_RING * 0.94;
    puff.x = Math.cos(jet.angle) * base + (across / seen) * long * 0.5;
    puff.y = support + 0.002 + (high / seen) * long * 0.5 - sink;
    puff.z = Math.sin(jet.angle) * (base + 0.03);
    puff.width = long * (0.75 + jet.wide * (0.6 + 1.2 * t));
    puff.height = long;
    puff.turn = -Math.atan2(across, high);
    puff.shape = jet.shape;
    puff.mirror = jet.mirror;
    puff.alpha = strength * (1 - 0.5 * ramp(0.15, 0.6, t));
    puff.worn = 0.08 + ramp(0.05, 1.0, t) * 0.9;
    puff.lit = 1;
  }
  const count = Math.round(BURST.length * share);
  for (let i = 0; i < count; i++) {
    const b = BURST[i]!;
    const life = 0.8 + 1.0 * b.life;
    const go = 1 - Math.exp(-7 * seconds);
    const far = LANDING_RING * 0.85 + (0.02 + 0.10 * b.reach) * go;
    const puff = clouds.next();
    const size = (0.03 + 0.06 * go + 0.05 * seconds) * b.size;
    puff.x = Math.cos(b.angle) * far;
    puff.z = Math.sin(b.angle) * far;
    puff.y = support + size * 0.26 + (0.012 + 0.10 * b.up * b.up) * go - 0.02 * seconds * seconds;
    puff.width = size * (1.15 + 0.5 * b.life * go);
    puff.height = size;
    puff.turn = b.turn + seconds * 0.35 * (b.life - 0.5);
    puff.shape = b.shape;
    puff.mirror = b.mirror;
    puff.seed = b.size;
    puff.alpha = strength * 0.95 * (1 - ramp(0.25 * life, 1.25 * life, seconds));
    puff.worn = 0.12 + 0.2 * ramp(0, life, seconds) ** 0.7;
    puff.lit = 0.75 + 0.25 * b.up;
  }
}

interface Plume { angle: number; long: number; wide: number; bend: number; lean: number; high: number; born: number; back: number; shape: number; mirror: boolean; seed: number }
/** Few, uneven and curved: the air bends what the dough lets go. */
const PLUMES: readonly Plume[] = (() => {
  const random = randomFrom(4409);
  return Array.from({ length: 13 }, (_, i) => ({
    // Towards one side or the other, never straight up: that would be a horn.
    angle: (i % 2) * Math.PI + (random() - 0.5) * 1.7, long: 0.04 + 0.10 * random() ** 1.4, wide: 0.75 + 0.8 * random(), bend: (random() < 0.5 ? -1 : 1) * (0.22 + 0.4 * random()),
    lean: 0.05 + 0.6 * random(), high: 0.012 + 0.045 * random(), born: 0.3 + 0.45 * random(), back: random(), shape: random() < 0.4 ? 2 : 3, mirror: random() < 0.5, seed: random(),
  }));
})();

/** The dough turns to dust. d: dissolve, past 1 once it is all gone; base: height of the dough; fill: 0..1 the cloud takes the frame. */
export function shed(clouds: Clouds, d: number, base: number, fill: number, strength: number, quality: Quality): void {
  if (d <= 0 || strength <= 0) return;
  const count = Math.round(SHED.length * SHARE[quality]);
  for (let i = 0; i < count; i++) {
    const b = SHED[i]!;
    const age = d - 0.02 - 0.76 * b.order;
    if (age <= 0) continue;
    const grown = 1 - Math.exp(-3.2 * age);
    const high = 0.068 * clamp01(b.order * 1.1);
    const waist = 0.074 * Math.sqrt(Math.max(0.05, 1 - ((high - 0.03) / 0.042) ** 2));
    const far = waist + 0.10 * grown * (0.3 + b.reach);
    const swirl = b.angle + age * 0.6 * (b.life - 0.3);
    // Many small, a few large, none at the same height as the one beside it.
    // They leave one after another, not all half transparent at once.
    const stay = 1 - ramp(0.55 * b.life, 0.55 * b.life + 0.45, 1 - strength);
    if (stay <= 0) continue;
    const kind = 0.42 + 1.15 * b.deep ** 2.2;
    const size = (0.03 + 0.10 * grown + 0.13 * fill) * kind;
    const puff = clouds.next();
    puff.x = Math.cos(swirl) * far * 0.9 * (1 + 0.7 * fill);
    puff.y = base + high + (-0.012 + 0.085 * b.up ** 1.4 - 0.035 * b.life * (1 - b.up)) * grown + 0.03 * fill * (b.up - 0.3);
    puff.z = Math.sin(swirl) * far * (1 + 0.5 * fill);
    puff.width = size * (0.95 + 0.75 * b.life);
    puff.height = size * (1.1 - 0.3 * b.life);
    puff.turn = b.turn + age * 0.8 * (b.life - 0.5);
    puff.shape = b.shape;
    puff.mirror = b.mirror;
    puff.seed = b.size;
    puff.worn = mix(mix(0.66, 0.26, ramp(0, 0.4, age)), 0.16, fill) + 0.34 * b.reach * ramp(0.3, 1.1, age);
    // Once the veil closes, what is behind it is only cost.
    puff.alpha = stay * ramp(0, 0.1, age) * (1 - ramp(0.35, 0.8, fill) * (b.deep < 0.5 ? 1 : 0)) * mix(0.95, 0.75, fill);
    puff.lit = 0.7 + 0.3 * b.up;
  }
  for (const f of PLUMES) {
    const age = d - f.born;
    if (age <= 0) continue;
    const grown = 1 - Math.exp(-3.4 * age);
    const long = f.long * (0.35 + 0.65 * grown) + 0.10 * fill * (0.4 + f.long * 6);
    const across = Math.cos(f.angle + age * 0.3);
    const way = Math.atan2(across * (0.6 + 0.5 * f.lean), f.lean * 0.9 - 0.12) + f.bend * 0.25 * grown;
    const from = 0.035 + 0.05 * grown + 0.07 * fill;
    const puff = clouds.next();
    // Its root is deep inside and behind the billows, so only the end comes out.
    puff.x = across * from + Math.sin(way) * long * 0.5;
    puff.y = base + f.high + 0.02 * grown + Math.cos(way) * long * 0.5;
    puff.z = -0.02 - 0.08 * f.back;
    puff.width = long * f.wide * (1 + 0.5 * grown);
    puff.height = long;
    puff.turn = -way;
    puff.shape = f.shape;
    puff.mirror = f.mirror;
    puff.seed = f.seed;
    puff.bend = f.bend * (0.5 + 0.5 * grown);
    puff.worn = 0.2 + 0.4 * ramp(0.1, 1.0, age) * (1 - 0.6 * fill);
    puff.alpha = strength * ramp(0, 0.2, age) * (1 - ramp(0.5, 0.9, fill));
    puff.lit = 0.85;
  }
  // Under the front it runs down in threads, like flour through a sieve.
  for (let i = 0; i < STREAMS.length * SHARE[quality]; i++) {
    const s = STREAMS[i]!;
    const age = d - 0.5 * s.order;
    if (age <= 0) continue;
    const front = 0.068 * clamp01(1.3 * Math.min(d, 0.8) - 0.12);
    const long = Math.min(base + front, (0.022 + 0.045 * s.reach) * (1 - Math.exp(-6 * age)) + 0.035 * age);
    const puff = clouds.next();
    puff.x = Math.cos(s.angle) * 0.068 * (0.35 + 0.65 * s.deep);
    puff.z = Math.sin(s.angle) * 0.07;
    puff.y = base + front + 0.004 - long * 0.5;
    puff.width = long * (0.45 + 0.4 * s.up);
    puff.height = long;
    puff.turn = Math.PI + (s.life - 0.5) * 0.25;
    puff.shape = 2 + (i % 2);
    puff.mirror = s.mirror;
    puff.alpha = 0.85 * strength * ramp(0, 0.08, age) * (1 - ramp(0.35, 0.8, age));
    puff.worn = 0.22 + 0.5 * ramp(0.05, 0.7, age);
    puff.lit = 0.95;
  }
  // A low mist rides on the front itself and hides where the skin ends.
  const riding = ramp(0.08, 0.24, d) * (1 - ramp(0.6, 0.85, d)) * strength;
  if (riding > 0) for (let i = 0; i < STREAMS.length * 0.7 * SHARE[quality]; i++) {
    const s = STREAMS[i]!;
    const front = 0.068 * clamp01(1.3 * Math.min(d, 0.8) - 0.12);
    const size = (0.026 + 0.03 * s.reach + 0.03 * d) * s.size;
    const waist = 0.076 * Math.sqrt(Math.max(0.1, 1 - ((front - 0.03) / 0.045) ** 2));
    const a = s.angle * 1.7 + d * 0.8 * (s.life - 0.5);
    const puff = clouds.next();
    puff.x = Math.cos(a) * waist;
    puff.z = Math.sin(a) * waist * 1.12;
    puff.y = base + front - 0.006 + 0.012 * (s.up - 0.6) - 0.02 * d * s.deep;
    puff.width = size * 1.5;
    puff.height = size;
    puff.turn = (s.turn - 3.14) * 0.3 + d * 2 * (s.deep - 0.5);
    puff.shape = s.shape;
    puff.mirror = s.mirror;
    puff.seed = s.size;
    puff.alpha = riding * 0.85;
    puff.worn = 0.42 + 0.2 * s.life;
    puff.lit = 0.95;
  }
  // The last rags of dough are thin and streaky: dense bursts close over them.
  const cover = ramp(0.45, 0.72, d) * strength;
  if (cover <= 0) return;
  for (let i = 0; i < 4; i++) {
    const puff = clouds.next();
    const side = i % 2 ? 1 : -1;
    const size = (0.075 + 0.055 * ramp(0.45, 1, d) + 0.08 * fill) * (1.15 - 0.17 * i);
    puff.x = side * (0.014 + 0.012 * i) * (1 + 1.5 * fill);
    puff.y = base + 0.046 + 0.007 * (i - 1.5) + 0.02 * ramp(0.5, 1.2, d);
    puff.z = 0.05 + 0.02 * i;
    puff.width = size * 1.35;
    puff.height = size;
    puff.turn = i * 1.9 + d * 0.3 * side;
    puff.shape = i % 2;
    puff.mirror = i > 1;
    puff.seed = i * 0.27;
    puff.alpha = cover * mix(1, 0.6, fill) * (1 - ramp(0.6, 0.9, fill));
    puff.worn = 0.10 + 0.35 * (1 - ramp(0.45, 0.68, d));
    puff.lit = 0.9;
  }
}
