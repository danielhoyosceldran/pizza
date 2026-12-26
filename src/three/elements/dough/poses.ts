import type { Vector3, Vector4 } from 'three';

/** Control points of the B-spline that sweeps the body, from the middle of the underside to the pulled tip. */
export const STATIONS = 12;
const FIELDS = 8;

/** One section seen from the front: its two ends, half depth in z, pleats, thinness and hanging edges. */
type Section = readonly [ax: number, ay: number, bx: number, by: number, depth: number, pleat?: number, thin?: number, sag?: number];

/** Ten sections become twelve stations; the mirrored start closes the sheet smoothly. */
function pose(sections: readonly Section[]): Float32Array {
  const out = new Float32Array(STATIONS * FIELDS);
  let previous = 0;
  sections.forEach(([ax, ay, bx, by, depth, pleat = 0, thin = 0, sag = 0], i) => {
    const half = Math.hypot(bx - ax, by - ay) / 2;
    // Unwrapped, so a tongue that bends past 180 degrees does not spin back.
    let tilt = half > 1e-4 ? Math.atan2(by - ay, bx - ax) : previous;
    while (tilt - previous > Math.PI) tilt -= Math.PI * 2;
    while (tilt - previous < -Math.PI) tilt += Math.PI * 2;
    previous = tilt;
    out.set([(ax + bx) / 2, (ay + by) / 2, tilt, half, depth, pleat, thin, sag], (i + 1) * FIELDS);
  });
  const copy = (to: number, from: number, flip: number): void => {
    for (let f = 0; f < FIELDS; f++) out[to * FIELDS + f] = out[from * FIELDS + f]! * (f === 3 || f === 4 ? flip : 1);
  };
  copy(0, 2, -1);
  // Carry on past the end: the shader rounds the lip.
  for (let f = 0; f < FIELDS; f++) out[11 * FIELDS + f] = 2 * out[10 * FIELDS + f]! - out[9 * FIELDS + f]!;
  return out;
}

const FLOOR: readonly Section[] = [[0, 0, 0, 0, 0], [-0.07, 0, 0.07, 0, 0.067], [-0.093, 0.002, 0.093, 0.002, 0.089]];

const DOME = pose([
  ...FLOOR, [-0.093, 0.024, 0.093, 0.024, 0.089], [-0.078, 0.04, 0.078, 0.04, 0.075],
  [-0.06, 0.046, 0.06, 0.046, 0.058], [-0.044, 0.048, 0.044, 0.048, 0.043], [-0.03, 0.049, 0.03, 0.049, 0.03],
  [-0.018, 0.049, 0.018, 0.049, 0.018], [-0.01, 0.049, 0.01, 0.049, 0.01],
]);

/** `lift` is the height of the grip in metres. Later rounds are lower and thicker: the gluten resists. */
function pulled(lift: number, amount: number, tight: number): Float32Array {
  const h = lift * amount;
  // While the hand waits the skin keeps tightening: narrower neck, higher shoulders, and the foot gives way.
  const neck = 1.12 - 0.3 * tight;
  const foot = 1 - 0.09 * tight;
  const thick = Math.sqrt(0.4 / h);
  const at = (x: number, y: number, half: number, depth: number, pleat: number, thin: number, tilt = 0): Section => {
    const c = Math.cos(tilt) * half * thick * neck;
    const s = Math.sin(tilt) * half * thick * neck;
    return [x * amount - c, y - s, x * amount + c, y + s, depth * thick * (1.06 - 0.16 * tight), pleat * (0.8 + 0.35 * tight), thin];
  };
  return pose([
    FLOOR[0]!, [-0.07 * foot, 0, 0.07 * foot, 0, 0.067 * foot], [-0.093 * foot, 0.002, 0.093 * foot, 0.002, 0.089 * foot],
    [-0.094 * foot, 0.03 + 0.004 * tight, 0.092 * foot, 0.028 + 0.004 * tight, 0.087 * foot, 0.05],
    [-0.062 + 0.012 * tight, 0.052 + h * 0.02 + 0.014 * tight, 0.082 - 0.008 * tight, 0.052 + h * 0.03 + 0.014 * tight, 0.068 - 0.006 * tight, 0.3],
    at(0.03, 0.06 + h * 0.13, 0.028, 0.04, 0.75, 0.15, -0.12), at(0.04, 0.055 + h * 0.36, 0.013, 0.03, 1.1, 0.5, -0.05),
    at(0.034, 0.05 + h * 0.62, 0.011, 0.036, 1.1, 0.7, 0.1), at(0.012, 0.04 + h * 0.86, 0.013, 0.05, 0.8, 0.6, 0.35),
    at(-0.012, 0.04 + h, 0.014, 0.055, 0.6, 0.5, 0.6),
  ]);
}

/** The tongue bends over on its way to the far side. */
function arched(lift: number): Float32Array {
  const y = 0.12 + lift * 0.44;
  return pose([
    ...FLOOR, [-0.092, 0.028, 0.093, 0.024, 0.086, 0.04], [-0.044, 0.05, 0.09, 0.05, 0.074, 0.15],
    [0.02, 0.05 + y * 0.2, 0.078, 0.052 + y * 0.22, 0.054, 0.45, 0.1], [0.03, y * 0.62, 0.056, y * 0.68, 0.048, 0.6, 0.4],
    [0.008, y * 0.92, 0.022, y * 1.03, 0.054, 0.6, 0.45, 0.006], [-0.036, y * 0.95, -0.036, y * 1.05, 0.058, 0.5, 0.4, 0.012],
    [-0.066, y * 0.82, -0.078, y * 0.9, 0.056, 0.4, 0.3, 0.014],
  ]);
}

const FALLING = pose([
  ...FLOOR, [-0.094, 0.026, 0.094, 0.021, 0.087, 0.03], [-0.03, 0.04, 0.092, 0.038, 0.076, 0.1],
  [0.036, 0.046, 0.086, 0.062, 0.066, 0.25, 0.05, 0.008], [0.028, 0.058, 0.05, 0.094, 0.062, 0.4, 0.1, 0.02],
  [-0.004, 0.066, 0, 0.104, 0.06, 0.45, 0.12, 0.024], [-0.036, 0.056, -0.046, 0.09, 0.058, 0.5, 0.12, 0.022],
  [-0.058, 0.034, -0.076, 0.06, 0.05, 0.5, 0.1, 0.016],
]);

const LAID = pose([
  ...FLOOR, [-0.096, 0.022, 0.095, 0.018, 0.089, 0.03], [-0.034, 0.034, 0.094, 0.03, 0.081, 0.04],
  [0.044, 0.026, 0.09, 0.047, 0.07, 0.06, 0, 0.004], [0.026, 0.024, 0.048, 0.066, 0.073, 0.18, 0, 0.028],
  [0, 0.024, 0.002, 0.068, 0.065, 0.35, 0, 0.026], [-0.03, 0.02, -0.036, 0.058, 0.061, 0.4, 0, 0.022],
  [-0.05, 0.01, -0.064, 0.04, 0.054, 0.45, 0, 0.014],
]);

/** Highest point of the grip in each round, metres. */
export const LIFTS = [0.4, 0.34, 0.28, 0.22] as const;
const TIMES = [0, 0.13, 0.4, 0.5, 0.6, 0.72, 1] as const;
// The first pull key already takes the grip out of the frame, whatever the lift.
const ROUNDS = LIFTS.map((lift) => [DOME, pulled(lift, Math.min(1, 0.33 / lift), 0), pulled(lift, 1, 1), arched(lift), FALLING, LAID, LAID]);

/** Writes the sections of one round at `t` (0..1) without allocating. */
export function writeRound(round: number, t: number, spine: Vector4[], section: Vector3[], sag: Float32Array): void {
  const keys = ROUNDS[round]!;
  let k = 0;
  while (k < TIMES.length - 2 && t > TIMES[k + 1]!) k++;
  const t0 = TIMES[k]!, t1 = TIMES[k + 1]!;
  const span = t1 - t0;
  const u = Math.min(1, Math.max(0, (t - t0) / span));
  const u2 = u * u, u3 = u2 * u;
  const h1 = 2 * u3 - 3 * u2 + 1, h2 = u3 - 2 * u2 + u, h3 = 1 - h1, h4 = u3 - u2;
  const a = keys[k]!, b = keys[k + 1]!;
  // Still at the start, at the top of the pull and once laid; flowing in between.
  const before = k === 0 || k === 2 || k >= 5 ? null : keys[k - 1]!;
  const after = k === 1 || k >= 4 ? null : keys[k + 2]!;
  const inSpan = before ? span / (t1 - TIMES[k - 1]!) : 0;
  const outSpan = after ? span / (TIMES[k + 2]! - t0) : 0;
  const value = (i: number): number => {
    const m0 = before ? (b[i]! - before[i]!) * inSpan : 0;
    const m1 = after ? (after[i]! - a[i]!) * outSpan : 0;
    return h1 * a[i]! + h2 * m0 + h3 * b[i]! + h4 * m1;
  };
  for (let s = 0; s < STATIONS; s++) {
    const i = s * FIELDS;
    spine[s]!.set(value(i), value(i + 1), value(i + 2), value(i + 3));
    section[s]!.set(value(i + 4), value(i + 5), value(i + 6));
    sag[s] = value(i + 7);
  }
}
