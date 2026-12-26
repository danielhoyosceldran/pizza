// Bakes the flour clouds into public/3d/flour/clouds.webp: small volumes of noise, marched once here instead of on every phone.
//   node scripts/3d/flour/bake.mjs [quality 0..1] [folder for a PNG preview]
// Grey image, 1024 x 2752. Blocks of 512 from the top: density of the shapes 0..3. Blocks of 256 from y = 1984, in rows of four:
// light from the right minus from the left, light from above minus from below, light from behind.
// Between them the tileable veil: density at (32, 1056) and its three lights at x = 640, with a margin that repeats, or WebP would leave a seam.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const quality = Number(process.argv[2] ?? 0.6);
const preview = process.argv[3];
const FINE = 512, COARSE = 256, DEEP = 72;
const WIDTH = 1024, HEIGHT = 2752, MARGIN = 32;

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// Gradient noise, optionally periodic.
const perm = new Uint8Array(512);
{
  let s = 90210;
  const random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
}
const grad = (h, x, y, z) => {
  const g = h & 15, u = g < 8 ? x : y, v = g < 4 ? y : g === 12 || g === 14 ? x : z;
  return (g & 1 ? -u : u) + (g & 2 ? -v : v);
};
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
function noise(x, y, z, wrap = 256) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const m = (n) => (((n % wrap) + wrap) % wrap) & 255;
  const X = m(xi), Y = m(yi), Z = zi & 255, X1 = m(xi + 1), Y1 = m(yi + 1);
  x -= xi; y -= yi; z -= zi;
  const u = fade(x), v = fade(y), w = fade(z);
  const at = (i, j, k) => perm[perm[perm[i] + j] + k];
  const Z1 = (Z + 1) & 255;
  const l = (a, b, t) => a + (b - a) * t;
  return l(
    l(l(grad(at(X, Y, Z), x, y, z), grad(at(X1, Y, Z), x - 1, y, z), u), l(grad(at(X, Y1, Z), x, y - 1, z), grad(at(X1, Y1, Z), x - 1, y - 1, z), u), v),
    l(l(grad(at(X, Y, Z1), x, y, z - 1), grad(at(X1, Y, Z1), x - 1, y, z - 1), u), l(grad(at(X, Y1, Z1), x, y - 1, z - 1), grad(at(X1, Y1, Z1), x - 1, y - 1, z - 1), u), v), w);
}
/** Rounded lumps with sharp creases between them, as a thrown powder folds over itself. */
const lumps = (x, y, z, octaves, wrap) => {
  let sum = 0, gain = 0.5, f = 1;
  for (let i = 0; i < octaves; i++) { sum += Math.abs(noise(x * f, y * f, z * f + i * 17, wrap && wrap * f)) * gain; f *= 2; gain *= 0.56; }
  return sum;
};

/**
 * A burst of powder: round lobes with creases, drawn outwards, and an edge that crumbles into clods. x, y, z in -1..1.
 * The noise is sheared along z, or its lattice would show as a grid when it is added up in depth.
 */
const billow = (seed, stretch, crumble) => (x, y, z) => {
  const o = seed * 13.7;
  const edge = Math.hypot(x, y);
  if (edge > 0.97) return 0;
  const wx = noise(x * 1.3 + o, y * 1.3, z * 1.3) * 0.36, wy = noise(x * 1.3, y * 1.3 + o, z * 1.3 + 9) * 0.36;
  const r = Math.hypot((x + wx) * stretch, (y + wy) / stretch, z);
  const sx = x + z * 0.73, sy = y - z * 0.41;
  const lobes = lumps(sx * 2.3 + o, sy * 2.3, z * 2.3 + o, 3);
  // Along the radius the noise is slower: the grain runs outwards.
  const far = Math.hypot(x, y, z) + 0.12, pull = 0.55 + 0.45 / far;
  const fine = lumps(sx * 6 * pull + o, sy * 6 * pull, z * 6 * pull, 5);
  const body = 0.44 - r + 1.0 * lobes - crumble * (0.40 - fine) * smooth(0.1, 0.8, r) + 0.26 * noise(x * 2.4 + o, y * 2.4, z * 2.4);
  const clods = smooth(0.34, 0.5, noise(sx * 15 + o, sy * 15, z * 15) + 0.3 * noise(sx * 37, sy * 37 + o, z * 37)) * smooth(-0.22, 0.02, body);
  return (smooth(0, 0.16, body) * (0.3 + 1.7 * fine) + 0.7 * clods) * smooth(0.97, 0.78, edge);
};
/** Fingers of flour shot upwards from the bottom of the tile. */
const jet = (seed, spread) => (x, y, z) => {
  const o = seed * 7.3;
  const h = (y + 0.98) / 1.9;
  if (h <= 0 || h >= 1) return 0;
  const bend = 0.10 * noise(h * 2 + o, 0.5, 0.5) * h;
  const wide = 0.05 + spread * h ** 0.85;
  const u = (x + bend) / wide, v = z / wide;
  const q = Math.hypot(u, v);
  if (q > 1.6 || Math.abs(x) > 0.97) return 0;
  // Threads run along the throw; clods break them up towards the tip.
  const thread = lumps(u * 2.3 + o, h * 1.5 + 0.25 * noise(u * 2, h * 5, v + o), v * 2.3, 5);
  const clod = lumps(x * 6 + o, y * 5, z * 6, 4);
  const reach = 0.62 + 0.75 * noise(u * 1.7 + o * 2, v * 1.7, 3.3);
  const body = 0.95 - q * 0.75 - 1.5 * thread - 0.8 * clod * h - 2.2 * Math.max(0, h - reach);
  return smooth(0, 0.3, body) * (1.5 - 0.9 * h) * smooth(0, 0.05, h) * smooth(1, 0.82, h) * smooth(0.97, 0.85, Math.abs(x));
};
/** Dust all over, repeating in x and y. */
const veil = (x, y, z) => {
  const u = (x + 1) * 1.5, v = (y + 1) * 1.5, w = z * 1.5;
  const wx = noise(u, v, w + 5, 3) * 0.4, wy = noise(u, v, w + 25, 3) * 0.4;
  const su = u + z * 1.13, sv = v - z * 0.71;
  const lobes = lumps(su * 2, sv * 2, w * 2, 3, 6);
  const fine = lumps(su * 8, sv * 8, w * 8, 4, 24);
  const big = noise(u + wx, v + wy, w + 40, 3) + 0.5 * noise(u * 2 + wx, v * 2 + wy, w * 2 + 60, 6);
  return smooth(-0.05, 0.4, -0.12 + 0.8 * big + 0.8 * lobes - 0.7 * (0.4 - fine)) * (0.3 + 1.8 * fine);
};

const image = new Uint8Array(WIDTH * HEIGHT);
const put = (x, y, value) => { image[y * WIDTH + x] = Math.round(clamp(value) * 255); };

function march(field, thick, x0, y0, small, tiled = false) {
  // Density alone, at full size. Row 0 is the top.
  for (let j = 0; j < FINE; j++) for (let i = 0; i < FINE; i++) {
    const x = ((i + 0.5) / FINE) * 2 - 1, y = 1 - ((j + 0.5) / FINE) * 2;
    let depth = 0;
    for (let k = 0; k < DEEP; k++) depth += field(x, y, ((k + 0.5) / DEEP) * 2 - 1);
    put(x0 + i, y0 + j, 1 - Math.exp((-depth * thick * 2) / DEEP));
  }
  const n = COARSE, cell = new Float32Array(n * n * DEEP);
  const at = (i, j, k) => (k * n + j) * n + i;
  for (let k = 0; k < DEEP; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    cell[at(i, j, k)] = field(((i + 0.5) / n) * 2 - 1, 1 - ((j + 0.5) / n) * 2, ((k + 0.5) / DEEP) * 2 - 1);
  }
  // How much light reaches each cell from each side. Powder scatters a lot, so it is less absorbing than it looks.
  const soft = thick * 0.55;
  const sides = Array.from({ length: 5 }, () => new Float32Array(cell.length));
  const sweep = (out, count, step, index, lines) => {
    for (let l = 0; l < lines; l++) {
      let sum = 0;
      // A tile has no edge the light could come in by: go round it until the sum settles, forgetting what is far away.
      if (tiled && count === n) for (let s = 0; s < n * 3; s++) sum = sum * 0.985 + cell[index(l, s % n)] * step;
      for (let s = 0; s < count; s++) if (tiled && count === n) { const c = index(l, s); sum = sum * 0.985 + cell[c] * step; out[c] = Math.exp(-sum * soft); }
      else { const c = index(l, s); sum += cell[c] * step * 0.5; out[c] = Math.exp(-sum * soft); sum += cell[c] * step * 0.5; }
    }
  };
  sweep(sides[0], n, 2 / n, (l, s) => at(n - 1 - s, l % n, Math.floor(l / n)), n * DEEP);
  sweep(sides[1], n, 2 / n, (l, s) => at(s, l % n, Math.floor(l / n)), n * DEEP);
  sweep(sides[2], n, 2 / n, (l, s) => at(l % n, s, Math.floor(l / n)), n * DEEP);
  sweep(sides[3], n, 2 / n, (l, s) => at(l % n, n - 1 - s, Math.floor(l / n)), n * DEEP);
  sweep(sides[4], DEEP, 2 / DEEP, (l, s) => at(l % n, Math.floor(l / n), s), n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const got = [0, 0, 0, 0, 0];
    let clear = 1, weight = 1e-5;
    for (let k = DEEP - 1; k >= 0; k--) {
      const c = at(i, j, k);
      const w = clear * (1 - Math.exp((-cell[c] * thick * 2) / DEEP));
      for (let s = 0; s < 5; s++) got[s] += sides[s][c] * w;
      weight += w;
      clear -= w;
    }
    // Where there is nothing, the neutral value: it avoids dark rims when the texture is filtered.
    const some = weight / (weight + 0.004);
    put(small[0][0] + i, small[0][1] + j, 0.5 + (0.5 * some * (got[0] - got[1])) / weight);
    put(small[1][0] + i, small[1][1] + j, 0.5 + (0.5 * some * (got[2] - got[3])) / weight);
    put(small[2][0] + i, small[2][1] + j, 1 + some * (got[4] / weight - 1));
  }
}

const shapes = [[billow(1, 1.0, 0.7), 7], [billow(2, 1.2, 1.5), 7], [jet(1, 0.34), 9], [jet(5, 0.62), 7]];
shapes.forEach(([field, thick], s) => march(field, thick, (s % 2) * FINE, Math.floor(s / 2) * FINE, [0, 1, 2].map((m) => [s * COARSE, 1984 + m * COARSE])));
march(veil, 2.6, 32, 1056, [[640, 1056], [640, 1376], [640, 1696]], true);
for (const [x0, y0, size] of [[32, 1056, FINE], [640, 1056, COARSE], [640, 1376, COARSE], [640, 1696, COARSE]]) {
  for (let j = -MARGIN; j < size + MARGIN; j++) for (let i = -MARGIN; i < size + MARGIN; i++) {
    image[(y0 + j) * WIDTH + x0 + i] = image[(y0 + ((j + size) % size)) * WIDTH + x0 + ((i + size) % size)];
  }
}

const browser = await chromium.launch({ channel: 'chromium' });
const page = await browser.newPage();
const encode = (type, q) => page.evaluate(async ({ data, width, height, type, q }) => {
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  const canvas = new OffscreenCanvas(width, height), g = canvas.getContext('2d'), out = g.createImageData(width, height);
  for (let i = 0; i < bytes.length; i++) { out.data[i * 4] = out.data[i * 4 + 1] = out.data[i * 4 + 2] = bytes[i]; out.data[i * 4 + 3] = 255; }
  g.putImageData(out, 0, 0);
  const blob = await canvas.convertToBlob({ type, quality: q });
  let text = '';
  for (const b of new Uint8Array(await blob.arrayBuffer())) text += String.fromCharCode(b);
  return btoa(text);
}, { data: Buffer.from(image).toString('base64'), width: WIDTH, height: HEIGHT, type, q });
const webp = Buffer.from(await encode('image/webp', quality), 'base64');
mkdirSync('public/3d/flour', { recursive: true });
writeFileSync('public/3d/flour/clouds.webp', webp);
if (preview) { mkdirSync(preview, { recursive: true }); writeFileSync(`${preview}/clouds.png`, Buffer.from(await encode('image/png'), 'base64')); }
await browser.close();
console.log(`clouds.webp ${(webp.length / 1024).toFixed(1)} KB`);
