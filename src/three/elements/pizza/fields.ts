import { ClampToEdgeWrapping, DataTexture, DataUtils, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, UnsignedByteType } from 'three';
import { doughDiscHeight } from '../../shared/doughDisc';
import { clamp01, createNoise, mix, pause, ramp, randomFrom } from './ease';
import { BASIL, CHUNKS, lobes, OIL_RUNS, PEPPERONI, type Piece } from './layout';
import { contactRadius, createRing } from './rim';

/** The maps cover the square -HALF..HALF, seen from above. */
export const HALF = 0.15;
const BASE = 160;
export const FIELD = 448;
export const MARKS = 256;
const RIM = [1536, 160] as const;
/** Metres around the rim and across it, from under the outer edge to the inner foot. */
const RIM_METRES = [0.84, 0.068] as const;

export interface Fields {
  /** Metres: raw disc in r, middle of the puffed disc in g (it goes on under the rim). b: millimetres to where the rim leans on it. a: -1..1, how the edge of melted cheese wanders. */
  base: DataTexture;
  /** r sauce in millimetres, g when the spoon gets there, b oil in millimetres, a when the oil gets there. */
  sauce: DataTexture;
  /** r millimetres to the edge of the nearest chunk (negative inside), g how late it melts, b bubbles, a where it browns. */
  cheese: DataTexture;
  /** Shade under pepperoni in r and basil in b, with their landing order in g and a. */
  marks: DataTexture;
  /** The rim's section, one texel per angle. See rim.ts. */
  ring: DataTexture;
  /** Open crumb, 5 cm across: r depth of the cells, g small pores, b shade of each cell. */
  crumb: DataTexture;
  /** Unrolled rim. r large blisters, g small ones, b char, a how much it browns. */
  rim: DataTexture;
  dispose(): void;
}

export const breathe = (): (() => Promise<void>) => {
  let start = performance.now();
  return async () => {
    if (performance.now() - start < 9) return;
    await pause();
    start = performance.now();
  };
};

/** A square map seen from above. */
export function createMap(data: Uint16Array | Uint8Array, size: number): DataTexture {
  const texture = new DataTexture(data, size, size, RGBAFormat, data instanceof Uint16Array ? HalfFloatType : UnsignedByteType);
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.wrapS = texture.wrapT = ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

/** Shade under two groups of pieces, r and b, with their landing order in g and a. */
export async function shadeUnder(first: readonly Piece[], second: readonly Piece[]): Promise<DataTexture> {
  const data = new Uint8Array(MARKS * MARKS * 4), unit = (2 * HALF) / MARKS, rest = breathe();
  for (const [channel, pieces, wide, soft] of [[0, first, 1, 0.0038], [2, second, 0.62, 0.004]] as const) for (const piece of pieces) {
    await rest();
    const c = Math.cos(piece.yaw), s = Math.sin(piece.yaw), reach = piece.size + soft;
    const from = (at: number): number => Math.max(0, Math.floor((at - reach + HALF) / unit)), to = (at: number): number => Math.min(MARKS, Math.ceil((at + reach + HALF) / unit));
    for (let j = from(piece.z); j < to(piece.z); j++) for (let i = from(piece.x); i < to(piece.x); i++) {
      const dx = (i + 0.5) * unit - HALF - piece.x, dz = (j + 0.5) * unit - HALF - piece.z;
      const value = 255 * (1 - ramp(-0.004, soft, Math.hypot(c * dx + s * dz, (-s * dx + c * dz) / (piece.wide ?? wide)) - piece.size)), at = (j * MARKS + i) * 4 + channel;
      if (value <= data[at]!) continue;
      data[at] = value;
      data[at + 1] = piece.order * 255;
    }
  }
  return createMap(data, MARKS);
}

/** One texture row at a time, so that the page can breathe in between. */
async function fill(size: number, sample: (x: number, z: number, out: Float32Array, at: number) => void): Promise<DataTexture> {
  const data = new Uint16Array(size * size * 4);
  const row = new Float32Array(size * 4), rest = breathe();
  for (let j = 0; j < size; j++) {
    row.fill(0);
    for (let i = 0; i < size; i++) sample((((i + 0.5) / size) * 2 - 1) * HALF, (((j + 0.5) / size) * 2 - 1) * HALF, row, i * 4);
    for (let i = 0; i < row.length; i++) data[j * size * 4 + i] = DataUtils.toHalfFloat(row[i]!);
    await rest();
  }
  return createMap(data, size);
}

export async function createFields(): Promise<Fields> {
  const noise = createNoise(77);

  const base = await fill(BASE, (x, z, out, at) => {
    const r = Math.hypot(x, z), a = Math.atan2(z, x), k = Math.min(1, 0.092 / Math.max(r, 1e-6));
    out[at] = doughDiscHeight(x, z);
    out[at + 1] = mix(doughDiscHeight(x * k, z * k), 0.0048, ramp(0.088, 0.108, r));
    out[at + 2] = (contactRadius(a) - r) * 1000;
    out[at + 3] = 1.25 * noise(x * 88 + 5, z * 88) + 0.75 * noise(x * 210, z * 210 + 9);
  });

  const pulp = randomFrom(61);
  const bits = Array.from({ length: 46 }, () => {
    const a = pulp() * 6.283, r = 0.104 * Math.sqrt(pulp());
    return [Math.cos(a) * r, Math.sin(a) * r, 0.0011 + 0.0024 * pulp() ** 2, pulp() * 3.14, 0.55 + 0.4 * pulp()] as const;
  });
  const sauce = await fill(FIELD, (x, z, out, at) => {
    const r = Math.hypot(x, z), a = Math.atan2(z, x);
    if (r > 0.128) { out[at + 1] = out[at + 3] = 1; return; }
    // The spoon stops where the rim begins, never at quite the same distance.
    const edge = 0.1132 + 0.0014 * Math.sin(a * 2 + 0.6) + 0.0012 * Math.sin(a * 5 + 2) + 0.004 * noise(x * 70 + 9, z * 70) + 0.0014 * noise(x * 210, z * 210 + 5);
    const inside = ramp(0, 0.006, edge - r);
    // Ridges the back of the spoon leaves behind, and thin places where the dough shows.
    const turn = r / 0.0145 - a / 6.283;
    const ridge = 0.5 + 0.5 * Math.sin(turn * 6.283 + 2.4 * noise(x * 60, z * 60 + 3));
    const broad = noise(x * 40 + 3.6, z * 40 + 21.5) + 0.35 * noise(x * 95 + 1, z * 95);
    let bit = 0;
    for (const [bx, bz, size, tilt, flat] of bits) {
      const dx = x - bx, dz = z - bz;
      if (Math.abs(dx) > 0.005 || Math.abs(dz) > 0.005) continue;
      const c = Math.cos(tilt), s = Math.sin(tilt), u = (c * dx + s * dz) / size, v = (-s * dx + c * dz) / (size * flat);
      bit = Math.max(bit, ramp(1.25, 0.35, Math.hypot(u, v) + 0.5 * noise(x * 600, z * 600)));
    }
    // Its water runs a little further than the pulp.
    const water = 0.10 * ramp(0, 0.0025, edge + 0.0022 - r);
    out[at] = Math.max(water, inside * Math.max(0.07, 1.22 + 0.36 * (ridge - 0.5) + 1.75 * broad + 0.55 * bit));
    // Its front is a curl, not a circle.
    out[at + 1] = clamp01((r + 0.012 * Math.sin(a - r * 95)) / 0.125 + 0.08 + 0.05 * noise(x * 60, z * 60));
    let film = 0, when = 0, near = 1;
    const ragged = 1 + 1.0 * noise(x * 170 + 4, z * 170) + 0.4 * noise(x * 420, z * 420 + 2);
    for (const run of OIL_RUNS) {
      if (Math.abs(x - run[2]![0]) > 0.035 || Math.abs(z - run[2]![1]) > 0.035) continue;
      for (let k = 1; k < run.length; k++) {
        const [ax, az, ah, at0] = run[k - 1]!, [bx, bz, bh, at1] = run[k]!, vx = bx - ax, vz = bz - az;
        const h = clamp01(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz)), half = mix(ah, bh, h) * ragged;
        const d = Math.hypot(x - ax - vx * h, z - az - vz * h) - half;
        if (d < near) { near = d; when = mix(at0, at1, h); }
        // Flat on top, with a short slope all around.
        if (d < 0) film = Math.max(film, clamp01(-d / Math.min(half, 0.0016)));
      }
    }
    out[at + 2] = film;
    out[at + 3] = when;
  });

  const random = randomFrom(905);
  const bubbles = Array.from({ length: 260 }, () => {
    const chunk = CHUNKS[Math.floor(random() * CHUNKS.length)]!;
    const a = random() * 6.283, d = chunk.size * 1.35 * Math.sqrt(random());
    return [chunk.x + Math.cos(a) * d, chunk.z + Math.sin(a) * d, 0.0010 + 0.0056 * random() ** 3] as const;
  });
  const cheese = await fill(FIELD, (x, z, out, at) => {
    let d = 1, late = 0, weight = 1e-9;
    for (const chunk of CHUNKS) {
      const dx = x - chunk.x, dz = z - chunk.z;
      const far = Math.hypot(dx, dz);
      const own = far - chunk.size * lobes(Math.atan2(dz, dx) + chunk.yaw, chunk.seeds);
      // Smooth union: puddles that meet flow into one another.
      const k = 0.007, h = Math.max(k - Math.abs(d - own), 0) / k;
      d = Math.min(d, own) - (h * h * k) / 4;
      const w = Math.exp(-Math.max(own, 0) / 0.004);
      late += chunk.seeds[1] * w;
      weight += w;
    }
    d += 0.0016 * noise(x * 520 + 3, z * 520);
    d += 1.6 * Math.max(0, Math.hypot(x, z) - 0.107);
    let bubble = 0;
    for (const [bx, bz, br] of bubbles) {
      const e = ((x - bx) ** 2 + (z - bz) ** 2) / (br * br);
      if (e < 1) bubble = Math.max(bubble, (1 - e) * (1 - 0.35 * e) * Math.min(1, br / 0.0035));
    }
    out[at] = d * 1000;
    out[at + 1] = late / weight;
    out[at + 2] = bubble;
    out[at + 3] = clamp01(0.5 + 0.95 * noise(x * 46 + 2, z * 46 + 6) + 0.5 * noise(x * 150, z * 150 + 1) + 0.25 * noise(x * 420, z * 420));
  });

  const marks = await shadeUnder(PEPPERONI, BASIL);

  return {
    base, sauce, cheese, marks, ring: createRing(), crumb: await createCrumb(), rim: await createRim(),
    dispose() { for (const value of Object.values(this)) if (value instanceof DataTexture) value.dispose(); },
  };
}

/** Holes the gas left: a few long and large, many small, thin walls between them. */
async function createCrumb(): Promise<DataTexture> {
  const size = 256, metres = 0.05, data = new Uint8Array(size * size * 4), random = randomFrom(1789), noise = createNoise(55), rest = breathe();
  const add = async (count: number, small: number, large: number, channel: 0 | 1): Promise<void> => {
    for (let i = 0; i < count; i++) {
      const radius = mix(small, large, random() ** 1.8), oval = 0.55 + 0.4 * random(), tilt = (random() - 0.5) * 1.5, shade = random();
      const cx = random() * size, cy = random() * size, reach = Math.ceil((radius * 1.35 * size) / (metres * oval));
      const c = Math.cos(tilt), s = Math.sin(tilt);
      const at = (x: number, y: number): number => ((((y % size) + size) % size) * size + (((x % size) + size) % size)) * 4;
      // Bubbles press against each other instead of overlapping.
      if (data[at(Math.round(cx), Math.round(cy)) + channel]! > 20) continue;
      for (let y = -reach; y <= reach; y++) for (let x = -reach; x <= reach; x++) {
        const dx = (x * metres) / size, dy = (y * metres) / size;
        const e = Math.hypot(((c * dx + s * dy) * oval) / radius, (-s * dx + c * dy) / (radius * oval)) + 0.42 * noise(cx + dx * 330, cy + dy * 330);
        if (e >= 1) continue;
        const k = at(Math.round(cx) + x, Math.round(cy) + y), deep = 255 * Math.min(1, (1 - e) * 2.4);
        if (deep <= data[k + channel]!) continue;
        data[k + channel] = deep;
        if (channel === 0) data[k + 2] = 255 * shade;
      }
      await rest();
    }
  };
  await add(46, 0.0026, 0.0062, 0);
  await add(260, 0.0009, 0.0026, 0);
  await add(900, 0.0003, 0.0009, 1);
  const texture = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

async function createRim(): Promise<DataTexture> {
  const [width, height] = RIM, [long, across] = RIM_METRES;
  const noise = createNoise(313), random = randomFrom(4711);
  const data = new Uint8Array(width * height * 4), rest = breathe();
  // Blisters gather where the gas is: loose groups, bare stretches between them.
  const groups = Array.from({ length: 15 }, () => [random() * long, 0.3 + 0.5 * random()] as const);
  const add = async (count: number, small: number, large: number, channel: 0 | 1, charred: number): Promise<void> => {
    for (let i = 0; i < count; i++) {
      await rest();
      const [gx, gy] = groups[Math.floor(random() * groups.length)]!;
      const loose = random() < 0.14;
      const cx = loose ? random() * long : gx + (random() + random() - 1) * 0.034;
      const cy = (loose ? 0.12 + 0.76 * random() : gy + (random() + random() - 1) * 0.3) * across;
      const radius = mix(small, large, random() ** 2.4), oval = 0.84 + 0.32 * random(), tilt = random() * 3.14;
      const tall = 0.45 + 0.55 * random();
      const burnt = random() < charred ? 0.55 + 0.45 * random() : 0, spot = Math.min(0.62, 0.0022 / radius) * (0.7 + 0.5 * random());
      const ox = (random() - 0.5) * radius * 0.3, oy = (random() - 0.5) * radius * 0.3, seed = random() * 60;
      const px = (radius * 1.5 * width) / long, py = (radius * 1.5 * height) / across;
      const c = Math.cos(tilt), s = Math.sin(tilt);
      for (let y = Math.max(0, Math.floor((cy * height) / across - py)); y < Math.min(height, (cy * height) / across + py); y++) {
        for (let x = Math.floor((cx * width) / long - px); x < (cx * width) / long + px; x++) {
          const dx = ((x + 0.5) * long) / width - cx, dy = ((y + 0.5) * across) / height - cy;
          const u = (c * dx + s * dy) / (radius * oval), v = ((-s * dx + c * dy) * oval) / radius;
          const e = u * u + v * v;
          const at = (y * width + ((x % width) + width) % width) * 4;
          if (e < 1) data[at + channel] = Math.max(data[at + channel]!, 255 * tall * (1 - e) * (1 - e * 0.4));
          if (burnt) {
            // A round spot on the very top of the blister.
            const q = Math.hypot(u - ox / radius, v - oy / radius) / spot + 0.45 * noise(dx * 900 + seed, dy * 900);
            data[at + 2] = Math.max(data[at + 2]!, 255 * burnt * (1 - ramp(0.55, 1.1, q)));
          }
        }
      }
    }
  };
  await add(64, 0.0045, 0.0115, 0, 0.55);
  await add(360, 0.0014, 0.0038, 1, 0.34);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!x) await rest();
    const u = x / width, v = ((y + 0.5) / height) * across;
    const broad = noise(u * 9, v * 40, 9) * 1.0 + noise(u * 26 + 0, v * 90 + 7, 26) * 0.55 + noise(u * 63, v * 260 + 3, 63) * 0.3;
    data[(y * width + x) * 4 + 3] = 255 * clamp01(0.5 + broad);
  }
  const texture = new DataTexture(data, width, height, RGBAFormat, UnsignedByteType);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
