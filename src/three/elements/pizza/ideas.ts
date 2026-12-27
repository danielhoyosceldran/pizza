import { DataUtils, type DataTexture } from 'three';
import { breathe } from '../../shared/breathe';
import { createMap, FIELD, HALF, MARKS, shadeUnder, type Fields } from './fields';
import { clamp01, createNoise, ramp, randomFrom } from './ease';
import { HAM, ROUND, SLAB, STRIP } from './garnish';
import { lobes, place, scatter, spread, strew, type Piece } from './layout';

/** Kinds of solid topping an idea may ask for. Each one is a draw call. */
export type Garnish = 'pepperoni' | 'basil' | 'parmesan' | 'garlic' | 'herbs' | 'rounds' | 'slabs' | 'ham' | 'strips' | 'burrata';

/** Melted cheese starts from these: x, z, half size. */
type Puddle = readonly [x: number, z: number, size: number];

/** One of the ideas, in the order of `recipe.ideas`. Everything on it comes from its own list of ingredients. */
export interface Idea {
  /** Sauce, times the amount of the recipe. 0 = without tomato. */
  sauce: number;
  /** 0..1 how much water the sauce has lost. */
  dry: number;
  cheese: readonly Puddle[];
  /** Blue veined cheese and yellow cheese among the white one. */
  blue?: readonly Puddle[];
  yellow?: readonly Puddle[];
  /** Spooned over after the oven. */
  pesto?: readonly Puddle[];
  cream?: readonly Puddle[];
  /** How toasted the cheese gets, and how much it bubbles. */
  brown: number;
  boil: number;
  /** Threads of oil over everything, 0..2, and how much of it is chilli oil. */
  oil: number;
  spice: number;
  /** Fat the meat lets go. */
  fat: number;
  garnish: Partial<Record<Garnish, readonly Piece[]>>;
  /** What goes on when the pizza is out of the oven. It lands last and keeps its raw look. */
  fresh?: readonly Garnish[];
}

const margherita = (): Idea => ({
  sauce: 1.1, dry: 0.82, brown: 0.42, boil: 0.5, oil: 1, spice: 0, fat: 0,
  cheese: [[0.004, 0.028, 0.0235], [-0.058, 0.020, 0.0225], [0.048, -0.022, 0.0225], [-0.022, -0.050, 0.024], [0.058, 0.052, 0.0195], [-0.030, 0.083, 0.0185], [0.026, -0.086, 0.0175], [-0.088, -0.034, 0.0155], [0.094, 0.004, 0.0135]],
  garnish: { basil: place([[-0.012, -0.010, 0.0265], [0.016, 0.004, 0.0245], [-0.006, 0.013, 0.0205], [0.062, 0.020, 0.0225], [-0.062, -0.016, 0.0235], [0.020, 0.074, 0.0225], [0.018, -0.060, 0.0225], [-0.060, 0.058, 0.0195]], 71) },
  fresh: ['basil'],
});

const marinara = (): Idea => ({
  sauce: 1.35, dry: 0.62, brown: 1, boil: 0, oil: 2, spice: 0, fat: 0, cheese: [],
  garnish: {
    garlic: spread(place([[0.010, 0.012, 0.0116], [-0.034, 0.020, 0.0106], [0.044, 0.030, 0.0121], [0.024, -0.036, 0.0111], [-0.022, -0.034, 0.0124], [-0.066, -0.010, 0.0114], [0.070, -0.012, 0.0103], [0.002, 0.060, 0.0119], [-0.050, 0.056, 0.0108], [-0.058, -0.058, 0.0116], [0.006, -0.080, 0.0114], [0.058, -0.060, 0.0119], [0.048, 0.078, 0.0106], [-0.090, 0.028, 0.0103], [0.092, 0.030, 0.0111], [-0.010, 0.094, 0.0100], [-0.028, -0.092, 0.0098], [-0.006, -0.010, 0.0100], [0.020, 0.020, 0.0098], [-0.046, 0.030, 0.0095]], 83), 1.05),
    herbs: scatter(230, 0.106, 0.0011, 0.0034, 87),
  },
});

const diavola = (): Idea => ({
  sauce: 1, dry: 1, brown: 1, boil: 0.55, oil: 1, spice: 1, fat: 1,
  cheese: [[0.016, 0.020, 0.0215], [-0.048, 0.044, 0.0205], [-0.040, -0.034, 0.0225], [0.054, -0.032, 0.0205], [0.066, 0.046, 0.0190], [0.006, 0.086, 0.0175], [0.010, -0.078, 0.0195], [-0.092, 0.006, 0.0165], [-0.074, -0.066, 0.0125], [0.096, 0.004, 0.0130]],
  garnish: { pepperoni: spread(place([[0.002, -0.006, 0.0200], [0.040, 0.012, 0.0185], [-0.034, 0.016, 0.0195], [0.018, -0.046, 0.0190], [-0.024, -0.052, 0.0180], [0.012, 0.050, 0.0195], [-0.030, 0.066, 0.0185], [0.052, 0.058, 0.0180], [0.076, 0.012, 0.0185], [0.064, -0.040, 0.0190], [0.034, -0.084, 0.0180], [-0.026, -0.092, 0.0175], [-0.068, -0.030, 0.0190], [-0.076, 0.030, 0.0185], [0.022, 0.092, 0.0165], [-0.068, -0.072, 0.0160]], 101), 0.92) },
});

const quattroFormaggi = (): Idea => ({
  sauce: 0, dry: 1, brown: 1, boil: 1, oil: 0, spice: 0, fat: 0,
  cheese: [[0.004, 0.010, 0.0388], [-0.050, 0.030, 0.0353], [0.054, 0.026, 0.0342], [0.028, -0.042, 0.0365], [-0.032, -0.044, 0.0376], [0.012, 0.070, 0.0331], [-0.076, -0.018, 0.0274], [0.080, -0.022, 0.0262], [-0.036, 0.082, 0.0239], [0.066, 0.068, 0.0228], [-0.008, -0.088, 0.0251], [0.054, -0.076, 0.0239], [-0.070, -0.066, 0.0228], [-0.088, 0.044, 0.0194]],
  yellow: [[-0.052, 0.036, 0.024], [0.056, 0.012, 0.024], [-0.012, -0.066, 0.025], [0.030, 0.084, 0.020], [-0.084, -0.036, 0.017], [0.070, -0.066, 0.018]],
  blue: [[0.012, 0.020, 0.0135], [-0.032, -0.014, 0.0125], [0.034, -0.040, 0.0140], [-0.018, 0.068, 0.0125], [0.076, 0.050, 0.0120], [-0.078, 0.006, 0.0120], [-0.050, -0.066, 0.0125], [0.016, -0.092, 0.0110], [0.092, -0.016, 0.0100], [-0.064, 0.072, 0.0095]],
  garnish: { parmesan: scatter(190, 0.106, 0.0018, 0.0050, 131) },
});

const prosciuttoFunghi = (): Idea => {
  const [hamOver, mushrooms] = strew([{ count: 7, size: [0.0265, 0.0310], reach: 0.92, kind: HAM.fresh, wide: 0.75 }, { count: 13, size: [0.0135, 0.0165], reach: 0.80, kind: SLAB.mushroom, wide: 0.8 }], 211);
  return {
    sauce: 1, dry: 0.9, brown: 0.75, boil: 0.5, oil: 0, spice: 0, fat: 0,
    cheese: [[0.010, 0.018, 0.0275], [-0.052, 0.030, 0.0255], [0.050, -0.026, 0.0265], [-0.030, -0.044, 0.0275], [0.060, 0.048, 0.0235], [-0.008, 0.080, 0.0225], [0.020, -0.084, 0.0215], [-0.086, -0.020, 0.0195], [0.094, 0.008, 0.0165], [-0.066, 0.074, 0.0145]],
    garnish: { slabs: mushrooms!, ham: hamOver! }, fresh: ['ham'],
  };
};

const napoli = (): Idea => {
  /** Anchovies like the spokes of a wheel, as this pizza is always drawn, by an unsteady hand. */
  const anchovies: readonly Piece[] = Array.from({ length: 8 }, (_, i) => {
    const random = randomFrom(500 + i * 17), a = (i / 8) * 6.283 + 0.35 * (random() - 0.5), r = 0.060 + 0.010 * (random() - 0.5);
    return { x: Math.cos(a) * r, z: Math.sin(a) * r, yaw: a + 0.4 * (random() - 0.5), size: 0.031 + 0.005 * random(), order: (i + random()) / 8, seeds: [random(), random(), random()], kind: STRIP.anchovy, wide: 0.2 };
  });
  const olives: readonly Piece[] = spread(Array.from({ length: 17 }, (_, i) => {
    const random = randomFrom(700 + i * 13), a = ((i % 8) + 0.5) / 8 * 6.283 + 0.25 * (random() - 0.5), r = i < 8 ? 0.082 + 0.012 * random() : (i < 16 ? 0.045 + 0.010 * random() : 0.004);
    return { x: Math.cos(a) * r, z: Math.sin(a) * r, yaw: random() * 6.283, size: 0.0068 + 0.0016 * random(), order: random(), seeds: [random(), random(), random()], kind: ROUND.olive };
  }), 1.1);
  return {
    sauce: 1.25, dry: 0.72, brown: 0.8, boil: 0.5, oil: 0, spice: 0, fat: 0,
    cheese: [[0.020, 0.012, 0.0165], [-0.050, 0.042, 0.0160], [0.064, -0.034, 0.0155], [-0.044, -0.050, 0.0165], [0.036, 0.074, 0.0150], [0.004, -0.088, 0.0130], [-0.090, 0.000, 0.0120]],
    garnish: { strips: anchovies, rounds: olives, herbs: scatter(130, 0.104, 0.0011, 0.0030, 97) },
  };
};

const capricciosa = (): Idea => {
  const [quarters, browned, hamBaked] = strew([{ count: 10, size: [0.0205, 0.0245], reach: 0.78, kind: SLAB.artichoke, wide: 0.85 }, { count: 9, size: [0.0125, 0.0150], reach: 0.80, kind: SLAB.mushroom, wide: 0.8 }, { count: 7, size: [0.0175, 0.0210], reach: 0.80, kind: HAM.baked, wide: 0.75 }], 239);
  return {
    sauce: 1.1, dry: 1, brown: 1, boil: 0.7, oil: 0, spice: 0, fat: 0,
    cheese: [[0.000, 0.022, 0.0255], [-0.056, 0.010, 0.0235], [0.052, 0.018, 0.0245], [0.018, -0.044, 0.0250], [-0.040, -0.058, 0.0225], [-0.030, 0.076, 0.0215], [0.044, 0.078, 0.0190], [0.078, -0.044, 0.0195], [-0.092, -0.022, 0.0140]],
    garnish: { slabs: [...quarters!, ...browned!], ham: hamBaked! },
  };
};

const biancaPatata = (): Idea => {
  /** Sprigs pulled apart: no two have the same needles. */
  const rosemary: readonly Piece[] = strew([{ count: 13, size: [0.006, 0.009], reach: 1.1 }], 263)[0]!.flatMap((sprig, i) => {
    const random = randomFrom(900 + i * 7);
    return Array.from({ length: 4 + (i % 4) }, (_, k): Piece => {
      const along = (k / 7 - 0.5 + 0.12 * random()) * sprig.size * 1.7, side = random() < 0.5 ? 1 : -1, open = side * (0.15 + 0.95 * random() * random());
      const reach = sprig.size * 0.35, a = sprig.yaw + open;
      return { x: sprig.x + Math.cos(sprig.yaw) * along + Math.cos(a) * reach, z: sprig.z + Math.sin(sprig.yaw) * along + Math.sin(a) * reach, yaw: a, size: sprig.size * (0.40 + 0.5 * random()), order: sprig.order, seeds: [random(), random(), random()], kind: STRIP.rosemary };
    });
  });
  const [potatoes] = strew([{ count: 27, size: [0.0170, 0.0215], reach: 0.74, kind: ROUND.potato }], 251);
  const [onions] = strew([{ count: 26, size: [0.0100, 0.0165], reach: 0.6, kind: STRIP.onion }], 257);
  return {
    sauce: 0, dry: 1, brown: 0.8, boil: 0.6, oil: 1, spice: 0, fat: 0,
    cheese: [[0.020, 0.030, 0.0200], [-0.046, -0.010, 0.0205], [0.046, -0.040, 0.0190], [-0.030, 0.066, 0.0185], [0.070, 0.036, 0.0165], [-0.014, -0.074, 0.0180], [-0.086, 0.030, 0.0135]],
    garnish: { rounds: potatoes!, strips: [...onions!, ...rosemary] },
  };
};

const vegetariana = (): Idea => {
  const [courgettes, aubergines, peppers] = strew([{ count: 12, size: [0.0125, 0.0150], reach: 0.88, kind: ROUND.courgette }, { count: 9, size: [0.0170, 0.0205], reach: 0.84, kind: ROUND.aubergine }, { count: 15, size: [0.0150, 0.0205], reach: 0.55, kind: STRIP.pepper, wide: 0.35 }], 277);
  return {
    sauce: 1, dry: 0.95, brown: 0.8, boil: 0.5, oil: 0, spice: 0, fat: 0,
    cheese: [[0.006, 0.010, 0.0215], [-0.050, 0.034, 0.0200], [0.050, 0.026, 0.0205], [0.016, -0.052, 0.0215], [-0.046, -0.044, 0.0200], [0.006, 0.076, 0.0185], [0.078, -0.030, 0.0165], [-0.088, -0.006, 0.0135]],
    garnish: { rounds: [...aubergines!, ...courgettes!], strips: peppers! },
  };
};

const burrataPesto = (): Idea => {
  /** Torn burrata first, in uneven lumps, and the cherry tomatoes in the gaps. */
  const dressed = spread([[-0.040, 0.040, 0.0215], [0.034, 0.030, 0.0200], [0.004, -0.028, 0.0225], [-0.066, -0.034, 0.0170], [0.066, -0.026, 0.0185], [0.010, 0.082, 0.0160], [-0.018, -0.082, 0.0165],
    ...Array.from({ length: 14 }, (_, i) => { const a = i * 2.39996 + 0.9, r = 0.093 * Math.sqrt((i + 0.6) / 14); return [Math.cos(a) * r, Math.sin(a) * r, 0.0090 + 0.0016 * ((i * 0.618) % 1)]; }),
  ].map(([x, z, size], i): Piece => {
    const random = randomFrom(1300 + i * 19);
    return { x: x!, z: z!, size: size!, yaw: random() * 6.283, order: i < 7 ? (i + random()) / 8 : (i - 7 + random()) / 14, seeds: [random(), random(), random()], wide: 1, ...(i < 7 ? {} : { kind: ROUND.cherry }) };
  }), 1.02);
  const torn = dressed.slice(0, 7), cherries = dressed.slice(7);
  return {
    sauce: 0, dry: 1, brown: 0.62, boil: 0.6, oil: 0, spice: 0, fat: 0,
    cheese: [[0.006, 0.012, 0.0360], [-0.052, 0.026, 0.0330], [0.054, 0.030, 0.0325], [0.026, -0.046, 0.0340], [-0.036, -0.046, 0.0345], [0.004, 0.076, 0.0290], [0.080, -0.022, 0.0230], [-0.080, -0.022, 0.0230], [-0.006, -0.090, 0.0215], [-0.052, 0.076, 0.0200], [0.056, -0.076, 0.0200], [0.060, 0.076, 0.0190]],
    pesto: [[-0.022, 0.024, 0.0130], [0.036, 0.000, 0.0145], [-0.054, -0.024, 0.0135], [0.012, 0.064, 0.0140], [0.060, 0.050, 0.0115], [0.010, -0.044, 0.0130], [-0.066, 0.046, 0.0120], [0.070, -0.040, 0.0125], [-0.026, -0.078, 0.0125], [0.040, -0.082, 0.0100], [-0.094, 0.006, 0.0085]],
    cream: torn.map(({ x, z, size }) => [x, z, size * 1.05] as const),
    garnish: { burrata: torn, rounds: cherries }, fresh: ['burrata', 'rounds'],
  };
};

const once = (make: () => Idea): (() => Idea) => {
  let made: Idea | undefined;
  return () => (made ??= make());
};
/** By position in `recipe.ideas`. Sharing out the toppings takes a while, so each one is made the first time it is asked for. */
export const IDEAS: readonly (() => Idea)[] = [margherita, marinara, diavola, quattroFormaggi, prosciuttoFunghi, napoli, capricciosa, biancaPatata, vegetariana, burrataPesto].map(once);
export const PLAIN: Idea = { sauce: 1, dry: 0.9, brown: 1, boil: 0, oil: 0, spice: 0, fat: 0, cheese: [], garnish: {} };

/** A bent strip shades along its own arc, the one `strips` draws, and not along a straight line. */
function along(piece: Piece): Piece[] {
  const anchovy = piece.kind === STRIP.anchovy, bend = (anchovy ? 0.26 : 0.75) * (0.45 + 1.1 * piece.seeds[0]), c = Math.cos(piece.yaw), s = Math.sin(piece.yaw);
  return [-0.8, -0.4, 0, 0.4, 0.8].map((t) => {
    const x = (Math.sin(bend * t) / bend) * piece.size, z = ((1 - Math.cos(bend * t)) / bend - 0.165 * bend + (anchovy ? 0.045 : 0.1) * Math.sin(t * 3 + piece.seeds[1] * 6.283)) * piece.size;
    return { ...piece, x: piece.x + c * x - s * z, z: piece.z + s * x + c * z, size: piece.size * 0.15, wide: 1 };
  });
}

/** Size of the shade each topping leaves under it, over its own. The rest are too small to leave any. */
const SHADE: Partial<Record<Garnish, number>> = { pepperoni: 1, basil: 1, garlic: 0.72, rounds: 1, slabs: 0.82, ham: 0.8, strips: 1, burrata: 1 };

/** What changes in the shaders from one idea to the next. */
export interface IdeaMaps { cheese: DataTexture; marks: DataTexture; kinds: DataTexture; dispose(): void }

const outline = ([px, pz, size]: Puddle, seeds: Piece['seeds'], yaw: number, x: number, z: number): number => {
  const dx = x - px, dz = z - pz, far = Math.hypot(dx, dz);
  return far - size * lobes(Math.atan2(dz, dx) + yaw, seeds);
};

/** The same channels as the maps of `createFields`, whose noise they borrow, read in another direction for each idea. */
export async function createIdeaMaps(idea: Idea, turn: number, shared: Fields): Promise<IdeaMaps> {
  const random = randomFrom(3001 + turn * 97), noise = createNoise(411 + turn), rest = breathe();
  const seeded = (list: readonly Puddle[]) => list.map((puddle) => ({ puddle, yaw: random() * 6.283, seeds: [random(), random(), random()] as const }));
  const white = seeded(idea.cheese), blue = seeded(idea.blue ?? []), yellow = seeded(idea.yellow ?? []), pesto = seeded(idea.pesto ?? []), cream = seeded(idea.cream ?? []);

  const grain = shared.cheese.image.data as Uint16Array;
  const cheese = new Uint16Array(FIELD * FIELD * 4), bubble = new Float32Array(FIELD * FIELD), step = (2 * HALF) / FIELD;
  for (const { puddle: [px, pz, size] } of white) for (let i = 0; i < 24; i++) {
    const a = random() * 6.283, d = size * 1.3 * Math.sqrt(random()), r = 0.0010 + 0.0054 * random() ** 3;
    const cx = (px + Math.cos(a) * d + HALF) / step, cy = (pz + Math.sin(a) * d + HALF) / step, reach = r / step, high = Math.min(1, r / 0.0035);
    for (let y = Math.max(0, Math.ceil(cy - reach)); y < Math.min(FIELD, cy + reach); y++) for (let x = Math.max(0, Math.ceil(cx - reach)); x < Math.min(FIELD, cx + reach); x++) {
      const e = ((x - cx) ** 2 + (y - cy) ** 2) / (reach * reach);
      if (e < 1) bubble[y * FIELD + x] = Math.max(bubble[y * FIELD + x]!, (1 - e) * (1 - 0.35 * e) * high);
    }
  }
  const dry = DataUtils.toHalfFloat(100);
  for (let j = 0; j < FIELD; j++) {
    await rest();
    const z = (j + 0.5) * step - HALF;
    for (let i = 0; i < FIELD; i++) {
      const at = (j * FIELD + i) * 4, x = (i + 0.5) * step - HALF, r = Math.hypot(x, z);
      cheese[at] = dry;
      if (r > 0.124 || !white.length) continue;
      let d = 1, late = 0, weight = 1e-9;
      for (const { puddle, yaw, seeds } of white) {
        const [px, pz, size] = puddle;
        if (Math.abs(x - px) > size * 1.4 + 0.014 || Math.abs(z - pz) > size * 1.4 + 0.014) continue;
        const own = outline(puddle, seeds, yaw, x, z), k = 0.007, h = Math.max(k - Math.abs(d - own), 0) / k;
        d = Math.min(d, own) - (h * h * k) / 4;
        const w = Math.exp(-Math.max(own, 0) / 0.004);
        late += seeds[1] * w; weight += w;
      }
      const u = turn & 1 ? FIELD - 1 - i : i, v = turn & 2 ? FIELD - 1 - j : j, brown = grain[(turn & 4 ? u * FIELD + v : v * FIELD + u) * 4 + 3]!;
      d += 0.0022 * (DataUtils.fromHalfFloat(brown) - 0.5) + 1.6 * Math.max(0, r - 0.107);
      cheese[at] = DataUtils.toHalfFloat(d * 1000);
      cheese[at + 1] = DataUtils.toHalfFloat(late / weight);
      const b = bubble[j * FIELD + i]!;
      if (b) cheese[at + 2] = DataUtils.toHalfFloat(b);
      cheese[at + 3] = brown;
    }
  }

  const kinds = new Uint8Array(MARKS * MARKS * 4);
  for (const [channel, list, soft] of [[0, blue, 0.004], [1, yellow, 0.009], [2, pesto, 0.006], [3, cream, 0.006]] as const) for (const { puddle, yaw, seeds } of list) {
    await rest();
    const [px, pz, size] = puddle, unit = (2 * HALF) / MARKS, reach = size * 1.5 + soft;
    const from = (c: number): number => Math.max(0, Math.floor((c - reach + HALF) / unit)), to = (c: number): number => Math.min(MARKS, Math.ceil((c + reach + HALF) / unit));
    for (let j = from(pz); j < to(pz); j++) for (let i = from(px); i < to(px); i++) {
      const x = (i + 0.5) * unit - HALF, z = (j + 0.5) * unit - HALF;
      const value = 255 * ramp(soft, -soft, outline(puddle, seeds, yaw, x, z) + 0.010 * noise(x * 150, z * 150));
      const at = (j * MARKS + i) * 4 + channel;
      kinds[at] = Math.max(kinds[at]!, value);
    }
  }

  // Potato has none: the mozzarella runs over it, and would be shaded by what it covers.
  const casts = (after: boolean): Piece[] => (Object.keys(SHADE) as Garnish[]).filter((name) => (idea.fresh?.includes(name) ?? false) === after)
    .flatMap((name) => (idea.garnish[name] ?? []).filter(({ kind }) => !(name === 'strips' && (kind === STRIP.rosemary || kind === STRIP.onion)) && !(name === 'rounds' && kind === ROUND.potato)).flatMap((piece) => (name === 'strips' ? along(piece) : [{ ...piece, size: piece.size * SHADE[name]! }])));
  const marks = await shadeUnder(casts(false), casts(true));
  const maps = [createMap(cheese, FIELD), marks, createMap(kinds, MARKS)] as const;
  return { cheese: maps[0], marks: maps[1], kinds: maps[2], dispose() { for (const map of maps) map.dispose(); } };
}

/** The base with nothing on it. */
export function createBareMaps(): IdeaMaps {
  const cheese = createMap(new Uint16Array([DataUtils.toHalfFloat(100), 0, 0, 0]), 1), marks = createMap(new Uint8Array(4), 1);
  return { cheese, marks, kinds: marks, dispose() { cheese.dispose(); marks.dispose(); } };
}

/** How much of an idea is on the disc at each moment of a change: 1 at both ends, 0 half way, when only the base is left. */
export function phase(from: number, to: number, t: number): readonly [idea: number, amount: number] {
  if (from === to) return [to, 1];
  return t < 0.5 ? [from, 1 - 2 * clamp01(t)] : [to, 2 * clamp01(t) - 1];
}
