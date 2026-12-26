// No three.js here: the HTML list and the flour element import this file without loading the 3D.

export type IngredientId = 'flour' | 'strongFlour' | 'water' | 'oil' | 'salt' | 'sugar' | 'yeast';
export type IngredientsAct = 'ingredients' | 'mix';

/** Part of the `ingredients` act in which each one settles. The ids are those of src/content/recipe.ts. */
export const SETTLE: Readonly<Record<IngredientId, readonly [start: number, end: number]>> = {
  flour: [0.02, 0.16],
  strongFlour: [0.1, 0.24],
  water: [0.22, 0.36],
  oil: [0.34, 0.45],
  salt: [0.43, 0.53],
  sugar: [0.51, 0.61],
  yeast: [0.6, 0.7],
};
/** From here to the end of `ingredients` bags and glass leave, the camera rises and everything starts to turn. */
export const TURN_START = 0.86;

export const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const ramp = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Metres, on the floor. x to the right, z towards the camera. */
export const PLACE = {
  flour: { x: -0.098, z: 0.0 },
  strongFlour: { x: 0.086, z: -0.03 },
  water: { x: 0.156, z: 0.106 },
  oil: { x: 0.05, z: 0.128 },
  salt: { x: -0.05, z: 0.132 },
  sugar: { x: -0.122, z: 0.118 },
  yeast: { x: -0.012, z: 0.208 },
} as const satisfies Record<IngredientId, { x: number; z: number }>;

/** 230 g of flour at about 0.55 g/ml. */
export const HEAP_RADIUS = 0.0825;
export const HEAP_HEIGHT = 0.058;

export interface Heap { x: number; z: number; radius: number; height: number }

/** 0..1 of the volume that has already landed. */
export const settled = (id: IngredientId, progress: number): number => ramp(SETTLE[id][0], SETTLE[id][1], progress);

/**
 * Flour heap at a point of the `ingredients` act, before the turn. For whoever drops flour on it.
 * The peak stands about 0.1 radii off the centre. Pass `out` to avoid allocating.
 */
export function heapAt(id: 'flour' | 'strongFlour', progress: number, out: Heap = { x: 0, z: 0, radius: 0, height: 0 }): Heap {
  // The first instants belong to the bag, which lands before its flour shows.
  const [start, end] = SETTLE[id];
  const grown = Math.cbrt(ramp(start + 0.02, end, progress));
  out.x = PLACE[id].x;
  out.z = PLACE[id].z;
  out.radius = HEAP_RADIUS * grown;
  out.height = HEAP_HEIGHT * grown;
  return out;
}
