import { ClampToEdgeWrapping, DataTexture, DataUtils, HalfFloatType, LinearFilter, RepeatWrapping, RGBAFormat } from 'three';
import { clamp01, createNoise, mix } from './ease';

/**
 * The baked rim: a fat tube of gas that leans on the sauce. One row of numbers per angle, shared by the
 * geometry, the maps and the crumb: outer radius, width, height (metres) and how late it swells (0..1).
 */
const COUNT = 512;
const TURN = Math.PI * 2;
/** Height of the middle where the tube meets it, and share of the height where the tube is widest. */
const MEET = 0.0048;
const BELLY = 0.42;
/** Outer end of the profile, radians under the horizontal. */
const FOOT = 1.25;

const noise = createNoise(2024);
// The same slow outline as the raw disc.
const wave = (a: number): number => 0.3 * Math.sin(a + 0.7) + 0.26 * Math.sin(3 * a + 2.1) + 0.2 * Math.sin(4 * a + 5.2) + 0.16 * Math.sin(7 * a + 4) + 0.1 * Math.sin(11 * a + 0.4);
const around = (a: number, cells: number, row: number): number => 2 * noise((a / TURN) * cells, row, cells);

const ring = new Float32Array(COUNT * 4);
for (let i = 0; i < COUNT; i++) {
  const a = (i / COUNT) * TURN;
  // Loaves of different lengths with a dip between them.
  const loaf = 0.62 * around(a, 7, 1.5) + 0.5 * around(a, 17, 5.5) + 0.2 * around(a, 39, 9.5);
  const wide = 0.7 * around(a, 6, 12.5) + 0.45 * around(a, 15, 17.5);
  ring[i * 4] = 0.1432 * (1 + 0.026 * wave(a)) + 0.0016 * loaf;
  ring[i * 4 + 1] = 0.0302 + 0.0030 * wide + 0.0012 * loaf;
  ring[i * 4 + 2] = 0.0300 + 0.0062 * loaf;
  ring[i * 4 + 3] = clamp01(0.5 + around(a, 9, 21.5));
}

/** Distance from the centre to where the tube touches the sauce. */
export function contactRadius(angle: number): number {
  const at = (((angle / TURN) % 1) + 1) % 1 * COUNT, i = Math.floor(at), t = at - i;
  const value = (channel: number): number => mix(ring[(i % COUNT) * 4 + channel]!, ring[((i + 1) % COUNT) * 4 + channel]!, t);
  const belly = BELLY * value(2), s = (belly - MEET) / belly;
  return value(0) - (value(1) / 2) * (1 + Math.sqrt(1 - s * s));
}

export function createRing(): DataTexture {
  // Half floats are too coarse near 0.14: store millimetres around the mean.
  const data = new Uint16Array(ring.length);
  for (let i = 0; i < ring.length; i++) data[i] = DataUtils.toHalfFloat(i % 4 === 3 ? ring[i]! : (ring[i]! - (i % 4 ? 0.03 : 0.14)) * 1000);
  const texture = new DataTexture(data, COUNT, 1, RGBAFormat, HalfFloatType);
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

/** t: 0 inner contact, 1 outer foot. */
export const RIM_GLSL = /* glsl */ `
uniform sampler2D uRing;
vec4 ringAt(float a) {
  vec4 g = textureLod(uRing, vec2(a / 6.2831853 + ${(0.5 / COUNT).toFixed(7)}, 0.5), 0.0);
  return vec4(0.14 + g.x * 0.001, 0.03 + g.y * 0.001, 0.03 + g.z * 0.001, g.w);
}
vec2 tubeAt(vec4 g, float t, out vec2 normal) {
  float belly = ${BELLY} * g.z, inner = 3.14159265 + asin((belly - ${MEET}) / belly), th = mix(inner, -${FOOT}, t);
  float c = cos(th), s = sin(th);
  normal = vec2(c, s);
  // A little square, like anything soft under its own weight.
  c = sign(c) * pow(abs(c), 0.90);
  return vec2(g.x - g.y * 0.5 + g.y * 0.5 * c, max(belly + (s > 0.0 ? g.z - belly : belly) * s, 0.0));
}
`;
