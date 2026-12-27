/**
 * The specks of the oven enamel, which are also the stars at the start of `preheat`.
 * `oven` draws them in its shader; `flour` lands its motes on the same places:
 *
 *   const specks = visibleSpecks(400, theme);  // once per theme: the white enamel has its own, denser specks. Most visible first
 *   specks[i].position                      // metres, world space during `preheat` (the oven does not move there)
 *   specks[i].radius, specks[i].brightness  // metres; 0..1
 *
 * Suggested use: motes arrive between 0 and 0.12, reach `position` with this radius and fade as they land.
 * The oven already draws the speck underneath, so a mote only has to end there: it must not add its own light after landing.
 * In the light theme specks are blue grey (ENAMEL_SPECK.light): motes darken from white on their way.
 *
 * A speck is a small sphere hidden in a cell of a 3D grid. Where the wall cuts the sphere there is a dot,
 * so the pattern has no seams or stretching around the corners, and TypeScript and GLSL agree on every dot.
 */

export const ENAMEL_SPECK = { light: '#6f7f92', dark: '#dfe6f2' } as const;

/** Inside of the oven in metres. y = 0 is the top of the tray, +z the mouth. */
export const CAVITY = { halfWidth: 0.235, top: 0.115, bottom: -0.235, back: -0.2, front: 0.2, corner: 0.03 } as const;

/** Where the camera stands at the start of `preheat`, looking towards -z. */
export const PREHEAT_EYE = [-0.105, 0.045, -0.12] as const;

/** Cell size and largest radius, in metres, from coarse to fine. */
const LAYERS = {
  dark: [[0.008, 0.00092], [0.0033, 0.00048], [0.0014, 0.00018]],
  light: [[0.0115, 0.0017], [0.0044, 0.0008], [0.002, 0.00036]],
} as const;
/** Turns the grid so that no wall is parallel to it. */
const TURN = [[0.36, 0.48, -0.8], [-0.8, 0.6, 0], [0.48, 0.64, 0.6]] as const;

const f = (x: number): string => x.toFixed(6);
const calls = (layers: readonly (readonly [number, number])[]): string => layers.map(([size, largest], i) => `enamelLayer(q, px, ${f(size)}, ${f(largest)}, ${i * 7919 + 11}u, best);`).join('\n    ');
const row = (r: readonly number[]): string => `vec3(${r.map(f).join(', ')})`;

/**
 * vec3 enamelSpecks(vec3 at, float px, bool pale)
 *   at  point on the wall, metres
 *   px  size of a pixel there, metres. Dots under a pixel lose strength instead of flickering
 *   pale  specks of the light theme
 *   ->  x: how much of the pixel is speck, y: brightness 0..1 of that speck, z: random 0..1 for its hue
 */
export const ENAMEL_GLSL = /* glsl */ `
uvec3 enamelHash(ivec3 cell, uint seed) {
  uvec3 v = uvec3(cell + 4096) + seed;
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
void enamelLayer(vec3 q, float px, float size, float largest, uint seed, inout vec3 best) {
  if (px > size * 0.8) return;
  ivec3 cell = ivec3(floor(q / size));
  uvec3 h = enamelHash(cell, seed);
  vec3 high = vec3(h >> 16u) / 65535.0, low = vec3(h & 65535u) / 65535.0;
  vec3 middle = (vec3(cell) + 0.5) * size;
  float crowd = 0.78 + 0.3 * sin(middle.x * 31.0 + 1.7) * sin(middle.y * 27.0 + middle.z * 19.0);
  float r = largest * (0.3 + 0.7 * low.x * low.x * low.x) * crowd;
  vec3 centre = vec3(cell) * size + r + high * (size - 2.0 * r);
  vec3 d = q - centre;
  // Not quite round: glass frit melts into uneven drops.
  float away = length(d) * (1.0 + 0.16 * sin(d.x / r * 2.3 + low.z * 40.0) * sin(d.y / r * 2.9 + low.y * 30.0));
  float edge = max(px * 0.75, r * 0.16);
  float amount = (1.0 - smoothstep(r - edge * 0.5, r + edge * 0.5, away)) * min(1.0, r * 3.0 / px) * (1.0 - smoothstep(size * 0.35, size * 0.8, px));
  if (amount > best.x) best = vec3(amount, 0.35 + 0.65 * low.y, low.z);
}
vec3 enamelSpecks(vec3 at, float px, bool pale) {
  vec3 q = vec3(${TURN.map((r) => `dot(at, ${row(r)})`).join(', ')});
  vec3 best = vec3(0.0);
  if (pale) {
    ${calls(LAYERS.light)}
  } else {
    ${calls(LAYERS.dark)}
  }
  return best;
}
`;

export interface Speck {
  position: readonly [x: number, y: number, z: number];
  /** Of the dot on the wall, metres. */
  radius: number;
  brightness: number;
}

function hash(x: number, y: number, z: number, seed: number): [number, number, number] {
  let a = (Math.imul(x + 4096 + seed, 1664525) + 1013904223) | 0;
  let b = (Math.imul(y + 4096 + seed, 1664525) + 1013904223) | 0;
  let c = (Math.imul(z + 4096 + seed, 1664525) + 1013904223) | 0;
  a = (a + Math.imul(b, c)) | 0; b = (b + Math.imul(c, a)) | 0; c = (c + Math.imul(a, b)) | 0;
  a ^= a >>> 16; b ^= b >>> 16; c ^= c >>> 16;
  a = (a + Math.imul(b, c)) | 0; b = (b + Math.imul(c, a)) | 0; c = (c + Math.imul(a, b)) | 0;
  return [a >>> 0, b >>> 0, c >>> 0];
}

/** The `count` specks that look largest and brightest from PREHEAT_EYE, over the tray. Deterministic. */
export function visibleSpecks(count: number, theme: 'light' | 'dark' = 'dark'): Speck[] {
  const { halfWidth, top, back, corner } = CAVITY;
  const [ex, ey, ez] = PREHEAT_EYE, [a, b, d] = TURN;
  // Flat part of each visible wall: a corner, two sides and the normal's axis.
  const walls = [
    { from: [-halfWidth + corner, 0.004, back], u: [2 * (halfWidth - corner), 0, 0], v: [0, top - corner - 0.004, 0], normal: 2 },
    { from: [-halfWidth, 0.004, back + corner], u: [0, 0, 0.12], v: [0, top - corner - 0.004, 0], normal: 0 },
    { from: [halfWidth, 0.004, back + corner], u: [0, 0, 0.12], v: [0, top - corner - 0.004, 0], normal: 0 },
    { from: [-halfWidth + corner, top, back + corner], u: [2 * (halfWidth - corner), 0, 0], v: [0, 0, 0.12], normal: 1 },
  ];
  const found: { speck: Speck; score: number }[] = [];
  for (const [layer, [size, largest]] of LAYERS[theme].slice(0, count > 150 ? 3 : 2).entries()) {
    const seen = new Set<number>();
    for (const wall of walls) {
      const { from, u, v, normal } = wall;
      const lu = Math.hypot(...u), lv = Math.hypot(...v), step = size * 0.45;
      for (let i = 0; i * step <= lu; i++) for (let j = 0; j * step <= lv; j++) {
        const s = (i * step) / lu, t = (j * step) / lv;
        const x = from[0]! + u[0]! * s + v[0]! * t, y = from[1]! + u[1]! * s + v[1]! * t, z = from[2]! + u[2]! * s + v[2]! * t;
        const depth = ez - z + size;
        if (Math.abs(x - ex) > depth * 0.72 + size || Math.abs(y - ey) > depth * 0.5 + size) continue;
        // Tens of thousands of steps, and most of them end here: nothing is allocated before.
        const cx = Math.floor((x * a[0] + y * a[1] + z * a[2]) / size), cy = Math.floor((x * b[0] + y * b[1] + z * b[2]) / size), cz = Math.floor((x * d[0] + y * d[1] + z * d[2]) / size);
        const key = ((cx + 4096) * 8192 + cy + 4096) * 8192 + cz + 4096;
        if (seen.has(key)) continue;
        seen.add(key);
        const cell = [cx, cy, cz];
        const h = hash(cell[0]!, cell[1]!, cell[2]!, layer * 7919 + 11);
        const low = h.map((n) => (n & 65535) / 65535);
        const m = cell.map((n) => (n + 0.5) * size);
        const crowd = 0.78 + 0.3 * Math.sin(m[0]! * 31 + 1.7) * Math.sin(m[1]! * 27 + m[2]! * 19);
        const r = largest * (0.3 + 0.7 * low[0]! ** 3) * crowd;
        const q = cell.map((n, k) => n * size + r + ((h[k]! >>> 16) / 65535) * (size - 2 * r));
        // The grid turn is a rotation: its transpose goes back to metres.
        const c = [0, 1, 2].map((k) => q[0]! * TURN[0][k]! + q[1]! * TURN[1][k]! + q[2]! * TURN[2][k]!) as [number, number, number];
        const off = c[normal]! - from[normal]!;
        if (Math.abs(off) >= r) continue;
        c[normal] = from[normal]!;
        const ahead = ez - c[2];
        if (ahead < 0.02 || Math.abs(c[0] - ex) > ahead * 0.72 || Math.abs(c[1] - ey) > ahead * 0.5) continue;
        const radius = Math.sqrt(r * r - off * off);
        const brightness = 0.35 + 0.65 * low[1]!;
        found.push({ speck: { position: c, radius, brightness }, score: (radius / Math.hypot(c[0] - ex, c[1] - ey, ahead)) * brightness });
      }
    }
  }
  return found.sort((one, other) => other.score - one.score).slice(0, count).map(({ speck }) => speck);
}
