import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from 'three';
import { breathe } from '../../shared/breathe';

const SIZE = 512;
/** Metres covered by one repeat. */
export const GRAIN_TILE = 0.1;
export const PAPER_TILE = 0.17;
/** Largest slope stored in the red and green channels. */
export const GRAIN_SLOPE = 1.2;
export const PAPER_SLOPE = 0.9;

type Rest = ReturnType<typeof breathe>;

function randomizer(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Tileable value noise, one octave, centred on 0. */
async function addOctave(out: Float32Array, cells: number, gain: number, seed: number, rest: Rest): Promise<void> {
  const random = randomizer(seed);
  const lattice = Float32Array.from({ length: cells * cells }, () => random() - 0.5);
  for (let y = 0; y < SIZE; y++) {
    await rest();
    const fy = (y * cells) / SIZE, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty);
    const row0 = (y0 % cells) * cells, row1 = ((y0 + 1) % cells) * cells;
    for (let x = 0; x < SIZE; x++) {
      const fx = (x * cells) / SIZE, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx);
      const a = x0 % cells, b = (x0 + 1) % cells;
      const top = lattice[row0 + a]! + (lattice[row0 + b]! - lattice[row0 + a]!) * sx;
      const low = lattice[row1 + a]! + (lattice[row1 + b]! - lattice[row1 + a]!) * sx;
      out[y * SIZE + x]! += (top + (low - top) * sy) * gain;
    }
  }
}

/** Soft clods of many sizes, most of them tiny, gathered in loose drifts. */
async function addClods(out: Float32Array, drift: Float32Array, count: number, metre: number, random: () => number, rest: Rest): Promise<void> {
  for (let i = 0; i < count; i++) {
    if (i % 32 === 0) await rest();
    const cx = random() * SIZE, cy = random() * SIZE;
    const radius = 1.3 + 12 * random() ** 7;
    if (drift[Math.floor(cy) * SIZE + Math.floor(cx)]! < (random() - 0.62) * 0.7) continue;
    const reach = Math.ceil(radius), stretch = 0.75 + 0.5 * random(), lean = random() * 3.14;
    const c = Math.cos(lean), s = Math.sin(lean), tall = radius * metre * (0.35 + 0.4 * random());
    for (let y = -reach; y <= reach; y++) for (let x = -reach; x <= reach; x++) {
      const u = (x * c + y * s) * stretch, v = (y * c - x * s) / stretch;
      const d2 = (u * u + v * v) / (radius * radius);
      if (d2 >= 1) continue;
      const at = ((Math.floor(cy) + y + SIZE) % SIZE) * SIZE + ((Math.floor(cx) + x + SIZE) % SIZE);
      out[at] = Math.max(out[at]!, (1 - d2) * tall);
    }
  }
}

/** Upper envelope of tilted, slightly domed plates: flat facets that meet in sharp folds, like crumpled paper. */
async function addPlates(out: Float32Array, count: number, gain: number, tilt: number, seed: number, rest: Rest): Promise<void> {
  const random = randomizer(seed);
  const cells = Math.round(Math.sqrt(count));
  const plates = Array.from({ length: cells * cells }, (_, i) => {
    const angle = random() * Math.PI * 2, slope = tilt * random();
    return [(i % cells + random()) / cells, (Math.floor(i / cells) + random()) / cells, Math.cos(angle) * slope, Math.sin(angle) * slope, (random() - 0.5) * 0.35 / cells] as const;
  });
  const bend = cells * 0.9;
  for (let y = 0; y < SIZE; y++) {
    await rest();
    for (let x = 0; x < SIZE; x++) {
      const px = x / SIZE, py = y / SIZE, gx = Math.floor(px * cells), gy = Math.floor(py * cells);
      let best = -9;
      for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
        const p = plates[((gy + j + cells) % cells) * cells + ((gx + i + cells) % cells)]!;
        let dx = px - p[0], dy = py - p[1];
        dx -= Math.round(dx);
        dy -= Math.round(dy);
        const h = dx * p[2] + dy * p[3] + p[4] - bend * (dx * dx + dy * dy);
        if (h > best) best = h;
      }
      out[y * SIZE + x]! += best * gain;
    }
  }
}

async function pack(height: Float32Array, metre: number, slope: number, blue: (i: number) => number, alpha: (i: number) => number, rest: Rest): Promise<DataTexture> {
  const data = new Uint8Array(SIZE * SIZE * 4);
  const byte = (v: number): number => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    if (!x) await rest();
    const i = y * SIZE + x;
    const dx = (height[y * SIZE + ((x + 1) % SIZE)]! - height[y * SIZE + ((x + SIZE - 1) % SIZE)]!) / (2 * metre);
    const dy = (height[((y + 1) % SIZE) * SIZE + x]! - height[((y + SIZE - 1) % SIZE) * SIZE + x]!) / (2 * metre);
    data[i * 4] = byte(0.5 + dx / slope / 2);
    data[i * 4 + 1] = byte(0.5 + dy / slope / 2);
    data[i * 4 + 2] = byte(blue(i));
    data[i * 4 + 3] = byte(alpha(i));
  }
  const texture = new DataTexture(data, SIZE, SIZE, RGBAFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 2;
  texture.needsUpdate = true;
  return texture;
}

/** RG slope of the clods, B their height (0..1 = 0..2 mm), A slow undulation. */
export async function createGrain(): Promise<DataTexture> {
  const metre = GRAIN_TILE / SIZE;
  const slow = new Float32Array(SIZE * SIZE), height = new Float32Array(SIZE * SIZE), rest = breathe();
  for (const [i, [cells, gain]] of ([[5, 0.5], [11, 0.3], [23, 0.18], [47, 0.1]] as const).entries()) {
    await addOctave(slow, cells, gain, 11 + i, rest);
  }
  await addClods(height, slow, 5200, metre, randomizer(5), rest);
  await rest();
  for (const [i, [cells, gain]] of ([[60, 0.0005], [128, 0.00028], [256, 0.00016]] as const).entries()) await addOctave(height, cells, gain, 71 + i, rest);
  await rest();
  // Hair cracks where the powder slumped: the zero line of a slow noise, only in some places.
  const crack = new Float32Array(SIZE * SIZE);
  for (const [i, [cells, gain]] of ([[7, 0.6], [17, 0.3], [41, 0.14]] as const).entries()) await addOctave(crack, cells, gain, 211 + i, rest);
  for (let i = 0; i < height.length; i++) {
    const line = Math.max(0, 1 - Math.abs(crack[i]!) / 0.011) * Math.max(0, Math.min(1, slow[i]! * 7));
    height[i]! -= line * 0.0007;
  }
  await rest();
  return pack(height, metre, GRAIN_SLOPE, (i) => 0.2 + height[i]! / 0.0025, (i) => 0.5 + slow[i]! * 1.25, rest);
}

export interface Paper { texture: DataTexture; /** Height in metres at a place of the sheet, for the mesh. */ at(u: number, v: number): number }

/** RG slope of the creases, B worn folds, A fibres. */
export async function createPaper(): Promise<Paper> {
  const metre = PAPER_TILE / SIZE;
  const height = new Float32Array(SIZE * SIZE), rest = breathe();
  for (const [count, gain, tilt, seed] of [[49, 0.013, 0.8, 3], [49, -0.013, 0.8, 4], [225, 0.0085, 0.8, 5], [225, -0.0085, 0.8, 6], [1156, 0.0035, 0.6, 7], [1156, -0.0035, 0.6, 8]] as const) {
    await addPlates(height, count, gain, tilt, seed, rest);
  }
  const fibre = new Float32Array(SIZE * SIZE);
  for (const [i, [cells, gain]] of ([[9, 0.35], [64, 0.25], [256, 0.4]] as const).entries()) await addOctave(fibre, cells, gain, 401 + i, rest);
  await rest();
  const mean = height.reduce((sum, h) => sum + h, 0) / height.length;
  // Folds are where the slope changes fast.
  const fold = (i: number): number => {
    const x = i % SIZE, y = Math.floor(i / SIZE);
    const sum = height[y * SIZE + ((x + 2) % SIZE)]! + height[y * SIZE + ((x + SIZE - 2) % SIZE)]! + height[((y + 2) % SIZE) * SIZE + x]! + height[((y + SIZE - 2) % SIZE) * SIZE + x]!;
    return 0.5 + ((height[i]! * 4 - sum) / metre) * 0.32;
  };
  return {
    texture: await pack(height, metre, PAPER_SLOPE, fold, (i) => 0.5 + fibre[i]!, rest),
    at: (u, v) => {
      const x = ((Math.floor((u / PAPER_TILE) * SIZE) % SIZE) + SIZE) % SIZE, y = ((Math.floor((v / PAPER_TILE) * SIZE) % SIZE) + SIZE) % SIZE;
      return height[y * SIZE + x]! - mean;
    },
  };
}
