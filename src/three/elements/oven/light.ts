import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RepeatWrapping, RGBAFormat, type Texture, UnsignedByteType, LinearMipmapLinearFilter } from 'three';
import { CAVITY } from '../../shared/enamel';
import { breathe } from '../../shared/breathe';
import { grillPath, lowerPath, TRAY, wallAt, type P3 } from './shape';

/** Part of the plane at tray height that has its own light map: it goes past the mouth, for when the oven moves away. */
export const FLOOR = { x: 0.24, back: -0.2, front: 0.7 } as const;
const WALL = [160, 72] as const;
const COARSE = [32, 18] as const;
const DECK = [40, 80] as const;
const GLOW = [192, 160] as const;

/** Brings the light under the grill to about 1. */
const GAIN = 0.024;

interface Line { points: P3[]; pieces: number[] }

function line(path: P3[]): Line {
  const points: P3[] = [], pieces: number[] = [];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!, b = path[i]!;
    points.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]);
    pieces.push(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
  }
  return { points, pieces };
}

/** Light from a glowing line on a small patch, with and without the tray in the way. */
function receive(from: Line, p: readonly number[], n: readonly number[], out: [number, number]): void {
  let open = 0, tray = 0;
  for (let i = 0; i < from.points.length; i++) {
    const q = from.points[i]!;
    const dx = q[0] - p[0]!, dy = q[1] - p[1]!, dz = q[2] - p[2]!;
    const facing = dx * n[0]! + dy * n[1]! + dz * n[2]!;
    if (facing <= 0) continue;
    const d2 = dx * dx + dy * dy + dz * dz + 2e-5;
    const e = (from.pieces[i]! * facing) / (d2 * Math.sqrt(d2));
    open += e;
    const cut = (-0.008 - p[1]!) / dy;
    // Softened, because a tube is not a point and the tray edge is close.
    if (cut > 0 && cut < 1) {
      const over = Math.max(Math.abs(p[0]! + dx * cut) - TRAY.halfWidth, Math.abs(p[2]! + dz * cut) - TRAY.halfDepth);
      tray += e * Math.min(1, Math.max(0, over / 0.004 + 0.5));
    } else tray += e;
  }
  out[0] = tray * GAIN; out[1] = open * GAIN;
}

function pack(values: Float32Array, width: number, height: number): DataTexture {
  const half = new Uint16Array(values.length);
  for (let i = 0; i < values.length; i++) half[i] = DataUtils.toHalfFloat(values[i]!);
  const texture = new DataTexture(half, width, height, RGBAFormat, HalfFloatType);
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export interface OvenLight {
  /** Enamel, by its uv. Direct light: r grill, g lower element, with the tray in place; b, a without it. */
  wall: Texture;
  /** One bounce, same channels. */
  bounce: Texture;
  /** Plane of the tray seen from above: r grill, g bounced. */
  deck: Texture;
  /** Shape of the grill seen from above, sharper to softer in r, g, b, a: what reflections look up. */
  glow: Texture;
  /** Light on loose vertices: grill, lower element. */
  vertices(position: readonly number[], normal: readonly number[]): number[];
  dispose(): void;
}

export async function createLight(): Promise<OvenLight> {
  const rest = breathe();
  const grill = line(grillPath(0.018)), lower = line(lowerPath(0.022));
  const p: number[] = [0, 0, 0], n: number[] = [0, 0, 0], a: [number, number] = [0, 0], b: [number, number] = [0, 0];

  const bake = async (width: number, height: number, inset: number): Promise<Float32Array> => {
    const values = new Float32Array(width * height * 4);
    for (let j = 0; j < height; j++) {
      for (let i = 0; i < width; i++) {
        wallAt((i + 0.5) / width, (j + inset) / (height - 1 + 2 * inset), p, n);
        receive(grill, p, n, a);
        receive(lower, p, n, b);
        values.set([a[0], b[0], a[1], b[1]], (j * width + i) * 4);
      }
      await rest();
    }
    return values;
  };
  const wall = await bake(WALL[0], WALL[1], 0);

  // Every coarse patch sends its light back to the others. The enamel's own colour is applied in the shader.
  const [cw, ch] = COARSE;
  const patches: { p: number[]; n: number[]; area: number; e: number[] }[] = [];
  const coarse = await bake(cw, ch, 0.5);
  const du: number[] = [0, 0, 0], dv: number[] = [0, 0, 0], skip: number[] = [0, 0, 0];
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
    const u = (i + 0.5) / cw, v = (j + 0.5) / ch, e = 0.002;
    const q = [0, 0, 0], m = [0, 0, 0];
    wallAt(u, v, q, m);
    wallAt(u + e, v, du, skip);
    wallAt(u, v + e, dv, skip);
    const area = (Math.hypot(du[0]! - q[0]!, du[1]! - q[1]!, du[2]! - q[2]!) * Math.hypot(dv[0]! - q[0]!, dv[1]! - q[1]!, dv[2]! - q[2]!)) / (e * e * cw * ch);
    if (q[2]! < CAVITY.front - 0.008) patches.push({ p: q, n: m, area, e: Array.from(coarse.subarray((j * cw + i) * 4, (j * cw + i) * 4 + 4)) });
  }
  const gather = (at: readonly number[], up: readonly number[], out: number[]): void => {
    out[0] = out[1] = out[2] = out[3] = 0;
    for (const patch of patches) {
      const dx = patch.p[0]! - at[0]!, dy = patch.p[1]! - at[1]!, dz = patch.p[2]! - at[2]!;
      const here = dx * up[0]! + dy * up[1]! + dz * up[2]!, there = -(dx * patch.n[0]! + dy * patch.n[1]! + dz * patch.n[2]!);
      if (here <= 0 || there <= 0) continue;
      const d2 = dx * dx + dy * dy + dz * dz + 4e-4;
      const w = (here * there * patch.area) / (Math.PI * d2 * d2);
      const cut = (-0.008 - at[1]!) / dy;
      const hidden = cut > 0 && cut < 1 && Math.abs(at[0]! + dx * cut) < TRAY.halfWidth && Math.abs(at[2]! + dz * cut) < TRAY.halfDepth;
      if (!hidden) { out[0]! += w * patch.e[0]!; out[1]! += w * patch.e[1]!; }
      out[2]! += w * patch.e[2]!; out[3]! += w * patch.e[3]!;
    }
  };
  const bounce = new Float32Array(cw * ch * 4);
  const sum = [0, 0, 0, 0];
  for (let j = 0; j < ch; j++) {
    for (let i = 0; i < cw; i++) {
      wallAt((i + 0.5) / cw, (j + 0.5) / ch, p, n);
      gather(p, n, sum);
      bounce.set(sum, (j * cw + i) * 4);
    }
    await rest();
  }

  const deck = new Float32Array(DECK[0] * DECK[1] * 4);
  for (let j = 0; j < DECK[1]; j++) {
    for (let i = 0; i < DECK[0]; i++) {
      p[0] = (((i + 0.5) / DECK[0]) * 2 - 1) * FLOOR.x;
      p[1] = 0;
      p[2] = FLOOR.back + ((j + 0.5) / DECK[1]) * (FLOOR.front - FLOOR.back);
      n[0] = n[2] = 0; n[1] = 1;
      receive(grill, p, n, a);
      gather(p, n, sum);
      deck.set([a[1], sum[2]!, 0, 0], (j * DECK[0] + i) * 4);
    }
    await rest();
  }

  // Distance to the tube at 2.5 mm per texel, then four profiles of growing width.
  const [gw, gh] = GLOW;
  const glow = new Float32Array(gw * gh * 4);
  const fine = grillPath(0.006);
  const widths = [0.0032, 0.009, 0.024, 0.06];
  for (const q of fine) {
    const reach = 0.15;
    const cx = (q[0] / (2 * CAVITY.halfWidth) + 0.5) * gw, cy = ((q[2] + 0.2) / 0.4) * gh;
    const texel = (2 * CAVITY.halfWidth) / gw;
    const r = Math.ceil(reach / texel);
    for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(gh, cy + r); y++) for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(gw, cx + r); x++) {
      const d2 = ((x + 0.5 - cx) * texel) ** 2 + ((y + 0.5 - cy) * texel) ** 2;
      const at = (y * gw + x) * 4;
      for (let k = 0; k < 4; k++) {
        const w = widths[k]!;
        if (d2 > w * w * 9) continue;
        // A line of width TUBE blurred by w keeps its total light.
        glow[at + k]! += (Math.exp(-d2 / (w * w)) * 0.006 * 0.0066) / (Math.PI * w * w);
      }
    }
    await rest();
  }

  const textures = { wall: pack(wall, ...WALL), bounce: pack(bounce, cw, ch), deck: pack(deck, ...DECK), glow: pack(glow, gw, gh) };
  textures.wall.wrapS = textures.bounce.wrapS = RepeatWrapping;
  return {
    ...textures,
    vertices(position, normal) {
      const out: number[] = [];
      for (let i = 0; i < position.length; i += 3) {
        const at = [position[i]!, position[i + 1]!, position[i + 2]!];
        const up = [normal[i]!, normal[i + 1]!, normal[i + 2]!];
        receive(grill, at, up, a);
        receive(lower, at, up, b);
        out.push(a[0], b[0]);
      }
      return out;
    },
    dispose() { for (const texture of Object.values(textures)) texture.dispose(); },
  };
}

/** Tileable: r cloudy smears, g fine lines along x. For the metal of the tray. */
export async function createWear(): Promise<DataTexture> {
  const size = 256, data = new Uint8Array(size * size * 4), rest = breathe();
  let state = 90210;
  const random = (): number => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const field = new Float32Array(size * size), lines = new Float32Array(size * size);
  for (const [cells, gain] of [[4, 0.42], [9, 0.28], [23, 0.18], [61, 0.12]] as const) {
    const lattice = Float32Array.from({ length: cells * cells }, random);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      if (!x) await rest();
      const fx = (x / size) * cells, fy = (y / size) * cells, x0 = Math.floor(fx), y0 = Math.floor(fy);
      const tx = (fx - x0) ** 2 * (3 - 2 * (fx - x0)), ty = (fy - y0) ** 2 * (3 - 2 * (fy - y0));
      const v = (i: number, j: number): number => lattice[((y0 + j) % cells) * cells + ((x0 + i) % cells)]!;
      field[y * size + x]! += gain * ((v(0, 0) * (1 - tx) + v(1, 0) * tx) * (1 - ty) + (v(0, 1) * (1 - tx) + v(1, 1) * tx) * ty);
    }
  }
  await rest();
  for (let i = 0; i < 900; i++) {
    const y = Math.floor(random() * size), x = Math.floor(random() * size), long = 20 + random() * 200, dark = (random() - 0.5) * 0.7;
    for (let k = 0; k < long; k++) lines[y * size + ((x + k) % size)]! += dark * Math.sin((k / long) * Math.PI);
  }
  await rest();
  for (let i = 0; i < size * size; i++) {
    data[i * 4] = Math.min(255, field[i]! * 255);
    data[i * 4 + 1] = Math.max(0, Math.min(255, (0.5 + lines[i]! * 0.5) * 255));
    data[i * 4 + 3] = 255;
  }
  const texture = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}
