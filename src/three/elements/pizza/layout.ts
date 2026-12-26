import { mix, randomFrom } from './ease';

/** One topping: metres on the disc, turn in radians, half size, landing order 0..1 and three seeds. */
export interface Piece { x: number; z: number; yaw: number; size: number; order: number; seeds: readonly [number, number, number]; /** Member of its family, for families of several. */ kind?: number; /** Width of its shade over its length, 1 by default. */ wide?: number }

/** Placed by hand so that no two gaps are alike; the seeds shape each one. */
export const place = (list: readonly (readonly [x: number, z: number, size: number])[], seed: number): Piece[] => {
  const random = randomFrom(seed);
  return list.map(([x, z, size], i) => ({ x, z, size, yaw: random() * 6.283, order: (i + 0.5 * random()) / list.length, seeds: [random(), random(), random()] }));
};

/** Torn mozzarella. */
const chunks = place([
  [0.012, 0.012, 0.0175], [-0.046, -0.024, 0.0195], [0.05, -0.038, 0.0165], [-0.026, 0.056, 0.018], [0.052, 0.042, 0.02],
  [-0.004, -0.068, 0.0175], [-0.08, 0.026, 0.0145], [0.086, 0.002, 0.0125], [0.018, 0.085, 0.013], [-0.064, -0.066, 0.011], [-0.022, 0.008, 0.0095],
], 11);
const slices = place([
  [0.018, -0.03, 0.019], [-0.054, 0.014, 0.0185], [0.013, 0.05, 0.0195], [0.066, -0.012, 0.0185], [-0.034, -0.054, 0.0185], [-0.062, 0.064, 0.0175], [0.04, -0.077, 0.018], [0.07, 0.066, 0.0165], [-0.087, -0.028, 0.0165],
], 23);
/** Half length. */
const leaves = place([[-0.012, -0.012, 0.02], [0.037, 0.018, 0.0225], [-0.042, 0.036, 0.0215], [0.03, -0.058, 0.0175], [-0.068, -0.008, 0.016], [0.044, 0.078, 0.0185]], 37);

/** Nudges apart what overlaps too much, and spreads everything over the sauce. */
function settle(groups: readonly (readonly [pieces: Piece[], reach: number])[]): void {
  const all = groups.flatMap(([pieces, reach]) => pieces.map((piece) => ({ piece, radius: piece.size * reach })));
  for (const { piece } of all) { piece.x *= 1.1; piece.z *= 1.1; }
  for (let round = 0; round < 60; round++) for (const [i, a] of all.entries()) {
    for (const b of all.slice(i + 1)) {
      const dx = b.piece.x - a.piece.x, dz = b.piece.z - a.piece.z, d = Math.hypot(dx, dz) || 1e-6;
      const push = ((a.radius + b.radius - d) * 0.25) / d;
      if (push <= 0) continue;
      a.piece.x -= dx * push; a.piece.z -= dz * push;
      b.piece.x += dx * push; b.piece.z += dz * push;
    }
    const r = Math.hypot(a.piece.x, a.piece.z), most = 0.1125 - a.radius;
    if (r > most) { a.piece.x *= most / r; a.piece.z *= most / r; }
  }
}
settle([[chunks, 0.85], [slices, 0.93], [leaves, 0.68]]);
export { chunks as CHUNKS, slices as PEPPERONI, leaves as BASIL };

export function scatter(count: number, reach: number, small: number, large: number, seed: number): Piece[] {
  const random = randomFrom(seed);
  return Array.from({ length: count }, (_, i) => {
    const a = random() * 6.283;
    // In loose drifts: a hand never sprinkles evenly.
    const r = reach * Math.sqrt(random()) * (0.86 + 0.14 * Math.sin(a * 3 + 1));
    return { x: Math.cos(a) * r, z: Math.sin(a) * r, yaw: random() * 6.283, size: mix(small, large, random() ** 2), order: (i / count) * 0.8 + random() * 0.2, seeds: [random(), random(), random()] };
  });
}
/** Shares the disc out among pieces of one kind; below 1 they may overlap. */
export function spread(pieces: Piece[], reach: number): Piece[] {
  for (const piece of pieces) { piece.x /= 1.1; piece.z /= 1.1; }
  settle([[pieces, reach]]);
  return pieces;
}
/** Several kinds strewn over the whole pizza by one hand, so that none keeps to its corner. reach as in `spread`. */
export function strew(groups: readonly { count: number; size: readonly [small: number, large: number]; reach: number; kind?: number; wide?: number }[], seed: number): Piece[][] {
  const random = randomFrom(seed), total = groups.reduce((sum, { count }) => sum + count, 0);
  const spots = Array.from({ length: total }, (_, i) => {
    const a = i * 2.39996 + seed + 0.5 * random(), r = 0.1 * Math.sqrt((i + 0.25 + 0.5 * random()) / total);
    return [Math.cos(a) * r, Math.sin(a) * r] as const;
  });
  // By turns, each piece takes the free spot farthest from the others of its kind.
  const turns = groups.flatMap(({ count }, group) => Array.from({ length: count }, (_, i) => ({ group, at: (i + 0.5) / count }))).sort((a, b) => a.at - b.at || a.group - b.group);
  const taken = groups.map((): (readonly [number, number])[] => []);
  for (const { group } of turns) {
    const own = taken[group]!, room = spots.map(([x, z]) => Math.min(0.11 - 0.3 * Math.hypot(x, z), ...own.map(([u, v]) => Math.hypot(x - u, z - v))));
    own.push(spots.splice(room.indexOf(Math.max(...room)), 1)[0]!);
  }
  const lists = groups.map(({ count, size, kind, wide }, group) => taken[group]!.map(([x, z], i): Piece => {
    return { x: x / 1.1, z: z / 1.1, yaw: random() * 6.283, size: mix(size[0], size[1], random()), order: (i + 0.8 * random()) / count, seeds: [random(), random(), random()], ...(kind === undefined ? {} : { kind }), ...(wide === undefined ? {} : { wide }) };
  }));
  settle(lists.map((list, i) => [list, groups[i]!.reach]));
  return lists;
}
export const SALT = scatter(75, 0.1, 0.00045, 0.00125, 51);
export const PARMESAN = scatter(170, 0.104, 0.0022, 0.0055, 67);
/** Two spoonfuls and a half. */
export const SPOONS: Piece[] = [
  { x: 0.006, z: 0.004, yaw: 0.4, size: 0.019, order: 0, seeds: [0.2, 0.7, 0.4] },
  { x: -0.012, z: -0.006, yaw: 2.1, size: 0.0185, order: 0.4, seeds: [0.8, 0.1, 0.6] },
  { x: 0.01, z: -0.014, yaw: 4, size: 0.0135, order: 0.8, seeds: [0.5, 0.5, 0.9] },
];

/** Outline of a chunk of cheese or a dollop: the same numbers draw the solid and the puddle it leaves. */
export const lobes = (angle: number, [a, b, c]: Piece['seeds']): number =>
  1 + 0.17 * Math.sin(2 * angle + a * 6.283) + 0.11 * Math.sin(3 * angle + b * 6.283) + 0.06 * Math.sin(5 * angle + c * 6.283);

/** The thread of oil: where it lands at t = 0..1. */
export function oilPath(t: number): readonly [x: number, z: number] {
  // A loose wrist: loops that cross themselves, not a spiral.
  const a = t * 9.4 + 0.6 + 0.7 * Math.sin(t * 11), r = 0.012 + 0.074 * t ** 0.8 + 0.017 * Math.sin(t * 23 + 1);
  return [Math.cos(a) * r + 0.008, Math.sin(a) * r * 0.92 - 0.004];
}
/** What the thread leaves: short runs along its path, as chains of x, z, half width and when. */
export const OIL_RUNS: readonly (readonly (readonly [x: number, z: number, half: number, when: number])[])[] = (() => {
  const random = randomFrom(812);
  return Array.from({ length: 9 }, (_, i) => {
    const from = 0.03 + (i + 0.6 * random()) * 0.104, long = 0.010 + 0.026 * random(), half = 0.0019 + 0.0026 * random() ** 1.6;
    return Array.from({ length: 6 }, (_, k) => {
      const t = Math.min(1, from + (long * k) / 5);
      return [...oilPath(t), half * (0.55 + 0.75 * Math.sin(Math.PI * (0.12 + 0.62 * (k / 5) + 0.2 * random()))), t] as const;
    });
  });
})();

/** The slice: the wedge between these two angles, atan2(z, x). It leaves along its own middle. */
export const CUT = [0.54, 1.52] as const;
/** 0..1: a point of the disc belongs to the slice. */
export const inSlice = (x: number, z: number): boolean => {
  const a = Math.atan2(z, x);
  return a > CUT[0] && a < CUT[1];
};
/** Does a cut go through this circle? */
export const isCut = (x: number, z: number, radius: number): boolean => CUT.some((a) => {
  const c = Math.cos(a), s = Math.sin(a);
  return c * x + s * z > -radius && Math.abs(c * z - s * x) < radius;
});

/** Ropes of cheese that hang between the pizza and the slice: which cut, how far from the centre, half width. All three spots lie on a puddle. */
export const STRANDS: readonly Piece[] = ([[1, 0.031, 0.0024], [1, 0.0195, 0.0018], [0, 0.063, 0.0022]] as const).map(([order, r, size], i) => ({
  // Each one gives way at its own distance, all of them before the slice stops.
  x: Math.cos(CUT[order]) * r, z: Math.sin(CUT[order]) * r, yaw: CUT[order], order, size, seeds: [0.4, [1, 0.35, 0.6][i]!, [0.8, 0.3, 0.5][i]!],
}));
