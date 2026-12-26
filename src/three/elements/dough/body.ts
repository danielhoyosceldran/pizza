import { BufferAttribute, BufferGeometry, Data3DTexture, Mesh, MeshDepthMaterial, type MeshStandardMaterial, NearestFilter, RepeatWrapping, RGBAFormat, Sphere, Vector2, Vector3, Vector4 } from 'three';
import { DISC, DOUGH_DISC_GLSL } from '../../shared/doughDisc';
import { createDoughMaterial, DOUGH_DISSOLVE_GLSL, type DoughUniforms } from '../../shared/doughMaterial';
import type { Quality } from '../../types';
import { STATIONS } from './poses';

export const BLISTERS = 9;
export const LUMPS = 9;

type Gas = readonly (readonly [x: number, y: number, z: number, tightness: number])[];
const gas = (list: Gas): Vector4[] => list.map(([x, y, z, w]) => new Vector4(x, y, z, 0).normalize().setW(w));
/** Direction and tightness of each bubble, never two alike at the same height. The first five sit together on one side. */
export const YOUNG_GAS = gas([[0.52, 0.62, 0.58, 26], [0.8, 0.34, 0.5, 60], [0.28, 0.45, 0.85, 130], [0.66, 0.74, 0.12, 90], [0.9, 0.42, 0.1, 110],
  [-0.38, 0.86, 0.34, 48], [-0.84, 0.44, 0.32, 70], [-0.3, 0.55, 0.78, 190], [0.1, 0.96, 0.25, 120]]);
/** Proofed dough: 6 to 22 mm across, in two loose groups: a big bubble alone looks like a blister. The first is about to burst. */
export const RIPE_GAS = gas([[0.34, 0.66, 0.67, 48], [0.55, 0.45, 0.7, 88], [0.74, 0.6, 0.3, 60], [0.12, 0.6, 0.79, 170], [-0.78, 0.36, 0.5, 80],
  [0.05, 0.9, 0.42, 75], [0.4, 0.42, 0.81, 230], [0.9, 0.24, 0.36, 130], [-0.6, 0.62, 0.5, 125]]);

export function createBodyUniforms() {
  return {
    /** Half width x, half width z, height, height of the widest ring. */
    uDome: { value: new Vector4(0.085, 0.082, 0.055, 0.02) },
    /** Shape exponents above and below the widest ring: 2 = ellipse, more = boxier. */
    uDomePower: { value: new Vector2(2, 2.4) },
    /** How far the skin creeps along the floor, metres. */
    uFoot: { value: 0 },
    /** Radians the dough has been turned so far. */
    uYaw: { value: 0 },
    /** Uneven outline, lumps and creases, metres. */
    uWobble: { value: 0 },
    uLumps: { value: 0 },
    uCrease: { value: 0 },
    /** Height of each gas bubble under the skin, metres. */
    uBlister: { value: new Float32Array(BLISTERS) },
    /** Where those bubbles are: YOUNG_GAS or RIPE_GAS. */
    uGasAt: { value: YOUNG_GAS },
    /** Shows the bubbles as pale thin skin. */
    uGasGlow: { value: 0 },
    /** Size of the solid that casts the shadow. VSM draws receivers too, so castShadow = false would not remove it. */
    uCast: { value: 1 },
    /** Sticky open crumb on the cut face. */
    uCrumb: { value: 0 },
    /** 0 = plain dome, 1 = the swept sections below. */
    uPull: { value: 0 },
    /** Centre x, centre y, tilt, half width across. */
    uSpine: { value: Array.from({ length: STATIONS }, () => new Vector4()) },
    /** Half width in z, pleats, thinness. */
    uSection: { value: Array.from({ length: STATIONS }, () => new Vector3()) },
    /** How far the front and back edges hang, metres. */
    uSag: { value: new Float32Array(STATIONS) },
    /** Presses a folded body back into the dome. */
    uSettle: { value: 0 },
    /** Turn of the folded body, before it is counted in uYaw. */
    uTurn: { value: 0 },
    /** Dent of the cutting edge: depth 0..1, half width. */
    uGroove: { value: new Vector2(0, 0.01) },
    /** Half of a cut body: side (0 = whole), where the cut plane is, how round its edge is, middle of the half. */
    uCut: { value: new Vector4() },
    /** 0..1 towards the disc of doughDisc.ts, and presses done 0..6. */
    uDisc: { value: new Vector2() },
    /** Position and size of each loose lump of flour and water. */
    uLump: { value: Array.from({ length: LUMPS }, () => new Vector4()) },
    /** 1 = on the floor, 0 = in the air. */
    uGround: { value: 1 },
    /** Translucency of the whole skin. */
    uThin: { value: 0.12 },
    /** 1 = dome only, 2 = pulled. */
    uPasses: { value: 1 },
    /** 2 = outline only, 4 = lumps too. */
    uOctaves: { value: 4 },
    /** The point and two neighbours for its normal, and three more while layers are pressed together. */
    uSamples: { value: 3 },
    uBubbles: { value: BLISTERS },
    uDents: { value: DISC.prints },
    uCells: { value: null as Data3DTexture | null },
  };
}
export type BodyUniforms = ReturnType<typeof createBodyUniforms>;

const CELLS = 32;
/** Random lattice for the vertex noise. Each texel holds the four corners of its cell in xy, so a lookup needs two reads. */
export function createCells(): Data3DTexture {
  const lattice = new Uint8Array(CELLS ** 3);
  let state = 7919;
  for (let i = 0; i < lattice.length; i++) {
    state = Math.imul(state ^ (state >>> 15), 0x2c1b3c6d) + 0x9e3779b9;
    lattice[i] = (state ^ (state >>> 13)) >>> 11;
  }
  const at = (x: number, y: number, z: number): number => lattice[(x % CELLS) + CELLS * ((y % CELLS) + CELLS * z)]!;
  const data = new Uint8Array(CELLS ** 3 * 4);
  for (let z = 0, i = 0; z < CELLS; z++) for (let y = 0; y < CELLS; y++) for (let x = 0; x < CELLS; x++) {
    data[i++] = at(x, y, z);
    data[i++] = at(x + 1, y, z);
    data[i++] = at(x, y + 1, z);
    data[i++] = at(x + 1, y + 1, z);
  }
  const texture = new Data3DTexture(data, CELLS, CELLS, CELLS);
  texture.format = RGBAFormat;
  texture.minFilter = texture.magFilter = NearestFilter;
  texture.wrapS = texture.wrapT = texture.wrapR = RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

// Loop bounds are uniforms on purpose: Direct3D unrolls constant loops and takes over a second to compile them.
// For the same reason every shape function is called from one place only: each call is a full copy.
//
// The body is one closed sheet over a unit disc: the centre is the top (the part that gets pulled),
// the rim is the middle of the underside. A fold is that sheet swept along a bent spine.
const DEFORM = /* glsl */ `
uniform vec4 uDome, uCut; uniform vec2 uDomePower, uGroove, uDisc; uniform int uSamples, uPasses, uOctaves, uBubbles, uDents;
uniform float uYaw, uWobble, uLumps, uCrease, uPull, uSettle, uTurn, uFoot, uGround, uThin, uGasGlow, uCrumb, uCast;
uniform vec4 uSpine[${STATIONS}]; uniform vec3 uSection[${STATIONS}]; uniform float uSag[${STATIONS}];
uniform float uBlister[${BLISTERS}]; uniform vec4 uGasAt[${BLISTERS}]; uniform vec4 uLump[${LUMPS}];
uniform highp sampler3D uCells;
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  ivec3 c = ivec3(i) & ${CELLS - 1};
  vec4 v = mix(texelFetch(uCells, c, 0), texelFetch(uCells, ivec3(c.xy, (c.z + 1) & ${CELLS - 1}), 0), f.z);
  vec2 e = mix(v.xz, v.yw, f.x);
  return mix(e.x, e.y, f.y);
}
vec2 turn2(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
vec2 unit2(vec2 v) { float l = length(v); return l > 1e-6 ? v / l : vec2(1.0, 0.0); }
float polar(float edge) { return PI * (1.0 - edge * 0.78 - 0.22 * smoothstep(0.0, 0.22, edge)); }
#ifdef DOUGH_RICH
${DOUGH_DISC_GLSL}
#endif
const vec2 OCTAVES[4] = vec2[4](vec2(15.0, 4.3), vec2(47.0, 9.1), vec2(31.0, 1.7), vec2(64.0, 6.2));
// Where a blister lifts the skin it is also thinner.
float blistered;
float domeRadius(vec3 d, float seed) {
  vec3 m = vec3(turn2(d.xz, uYaw), d.y).xzy;
  float up = step(0.0, m.y);
  // Relaxed dough never spreads evenly.
  float side = length(m.xz / uDome.xy) * (1.0 - uWobble * (5.0 * m.x * m.z + 3.0 * m.x * m.y - 2.5 * m.z));
  float tall = abs(m.y) / mix(uDome.w * 1.18, uDome.z - uDome.w, up);
  float power = mix(uDomePower.y, uDomePower.x, up);
  float r = pow(pow(side, power) + pow(tall, power), -1.0 / power);
  // Noise in metres, so lumps stay round on a flat body.
  vec3 at = m * r + seed;
  float top = max(m.y, 0.0);
  float bump = 0.0;
  for (int k = 0; k < uOctaves; k++) {
    float n = noise3(at * OCTAVES[k].x + OCTAVES[k].y) - 0.5;
    // The third octave has soft valleys, like lumps pressed together.
    if (k == 2) { float a = 1.0 - sqrt(4.0 * n * n + 0.035); n = 0.4 - a * a; }
    bump += n * (k == 0 ? uWobble * (1.0 - 0.5 * top) : k == 1 ? uWobble * 0.3 : k == 2 ? uLumps : uLumps * 0.45);
  }
  if (uCrease > 0.0) {
    // Soft furrows left by the folds. Off centre and never parallel.
    float c1 = at.z - 0.018 - 0.022 * sin(at.x * 24.0 + 0.8) - 0.3 * at.x, c2 = at.x + 0.034 - 0.02 * sin(at.z * 30.0 - 1.0) + 0.45 * at.z;
    float g1 = exp(-c1 * c1 * 15000.0) * smoothstep(-0.07, 0.0, at.x), g2 = exp(-c2 * c2 * 18000.0) * (1.0 - smoothstep(-0.05, 0.03, at.z));
    float s1 = exp(-c1 * c1 * 2600.0) * smoothstep(-0.08, 0.02, at.x);
    bump -= uCrease * smoothstep(0.05, 0.55, m.y) * (g1 + 0.7 * g2 - 0.35 * s1);
  }
  blistered = 0.0;
  for (int i = 0; i < uBubbles; i++) {
    vec3 o = m - uGasAt[i].xyz;
    float e = dot(o, o) * uGasAt[i].w, b = uBlister[i] * exp(-e * sqrt(e)) * inversesqrt(uGasAt[i].w * 0.02);
    bump += b; blistered += b;
  }
  return r + bump;
}
#ifdef DOUGH_RICH
vec3 swept(vec2 dir, float edge, out float thin) {
  float t = clamp(edge, 0.0, 0.99999) * ${(STATIONS - 3).toFixed(1)};
  int i = int(t); float f = fract(t), g = 1.0 - f, f2 = f * f, f3 = f2 * f;
  vec4 w = vec4(g * g * g, 3.0 * f3 - 6.0 * f2 + 4.0, -3.0 * f3 + 3.0 * f2 + 3.0 * f + 1.0, f3) / 6.0;
  vec4 c = uSpine[i] * w.x + uSpine[i + 1] * w.y + uSpine[i + 2] * w.z + uSpine[i + 3] * w.w;
  vec3 s = uSection[i] * w.x + uSection[i + 1] * w.y + uSection[i + 2] * w.z + uSection[i + 3] * w.w;
  // Pleats of different widths, bunched on one side: the hand never gathers evenly.
  vec2 gathered = turn2(dir, 0.7 * dir.x * dir.y + 0.45 * dir.x);
  float pleat = 0.0, ragged = 0.0;
  for (int k = 0; k < uSamples && k < 3; k++) {
    float n = noise3(k == 0 ? vec3(gathered * 2.1 + 8.0, edge * 2.4) : k == 1 ? vec3(gathered * (4.6 + 1.6 * dir.x) + 9.0, edge * 3.4 + 4.0) : vec3(dir.y * 1.5 + 3.0, edge * 7.0, 2.0)) - 0.5;
    if (k < 2) pleat += n * (k == 0 ? 1.1 : 0.55); else ragged = n;
  }
  float swell = 1.0 + s.y * pleat;
  float across = c.w * dir.x * swell, deep = s.x * dir.y * (1.0 + (swell - 1.0) * 0.6);
  thin = s.z;
  // Blunt end: the sheet stays thick up to a rounded lip.
  float last = clamp((t - ${(STATIONS - 3).toFixed(1)} + 0.8) / 0.8, 0.0, 1.0);
  float lip = sqrt(max(1.0 - last * last, 0.0));
  across *= lip; deep *= mix(1.0, lip, 0.8) * (1.0 + s.y * 0.5 * ragged);
  float sag = uSag[i] * w.x + uSag[i + 1] * w.y + uSag[i + 2] * w.z + uSag[i + 3] * w.w;
  float side = dir.y * lip;
  return vec3(c.x + cos(c.z) * across, c.y + sin(c.z) * across - sag * side * side * (0.8 + 0.8 * pleat), deep);
}
#endif
// Roughly the distance along the skin from the top, so the texture is not stretched down the sides.
float skinLength(vec3 p) {
  float out2 = length(p.xz);
  float under = smoothstep(uDome.w, uDome.w * 0.4, p.y) * max(0.5 * (uDome.x + uDome.y) - out2, 0.0);
  return out2 + 1.15 * max(uDome.z - p.y, 0.0) + 2.0 * under;
}
// extra: gas under the skin, cut face, stretched sheet.
struct Skin { vec3 p; vec3 rest; vec3 d; vec3 extra; float rho; float thin; };
// With a \`given\` direction it returns the plain dome there: pressed layers borrow its normal.
Skin skinAt(vec2 q, vec3 given, int passes) {
  float r = length(q), edge = 1.0 - min(r, 1.0);
  vec2 dir = unit2(q);
  float phi = polar(edge);
  int lump = int(position.z + 0.5) - 1;
  float seed = lump < 0 ? 0.0 : float(lump) * 0.37;
  vec3 centre = vec3(0.0, uDome.w, 0.0);
  Skin s;
  s.d = passes > 0 ? vec3(dir.x * sin(phi), cos(phi), dir.y * sin(phi)) : given;
  s.rho = 1.0; s.thin = 0.0; s.extra = vec3(0.0);
  float l = 0.0;
  // Pass 0: the dome. Pass 1, only while pulled: where the bent sheet stands against that dome.
  for (int pass = 0; pass < max(passes, 1); pass++) {
    float full = domeRadius(s.d, seed);
    if (pass == 0) {
      s.p = s.rest = centre + s.d * full;
      s.thin = blistered * 60.0;
      s.extra.x = blistered * 400.0 * uGasGlow;
#ifdef DOUGH_RICH
      if (passes > 1) {
        float thin;
        s.p = mix(s.p, swept(dir, edge, thin), uPull);
        s.thin = thin * uPull;
        l = max(length(s.p - centre), 1e-5);
        s.d = (s.p - centre) / l;
      }
#endif
    } else {
      s.rho = l / full;
      s.p = centre + s.d * mix(l, full, uSettle);
    }
  }
  if (passes < 1) return s;
#ifdef DOUGH_RICH
  if (uDisc.x > 0.0) {
    float sheet;
    s.p = mix(s.p, doughDisc(dir, phi, uDisc.y, 0.0, uDents, sheet), uDisc.x);
    s.extra.z = max(sheet, 0.0) * uDisc.x;
    s.extra.x += max(-sheet, 0.0) * 1.8 * uDisc.x;
  }
  // The blade squeezes the dough down and out to both sides.
  float g = (uCut.x != 0.0 ? max(s.p.x * uCut.x, 0.0) : s.p.x) / uGroove.y, dent = uGroove.x * exp(-g * g);
  s.p.y *= 1.0 - dent + 0.03 * uGroove.x * exp(-(abs(g) - 2.4) * (abs(g) - 2.4) * 0.5);
  if (uCut.x != 0.0) {
    // One half: everything past the cut plane is flattened onto it, which closes the sheet with a clean face.
    // The face bulges as soon as it is free: wet dough does not keep a flat cut.
    vec2 face = vec2(s.p.y / uDome.z - 0.35, s.p.z / uDome.y) * vec2(1.3, 1.05);
    float plane = uCut.y + uCut.z * 0.3 * max(1.0 - dot(face, face), 0.0);
    float x = s.p.x * uCut.x + plane;
    // The face is a little smaller than the body, so its edge turns over softly all around.
    s.p.yz *= 1.0 - min(uCut.z * 4.5, 0.11) * (1.0 - smoothstep(-0.035, 0.024, x));
    s.extra.y = uCrumb * (1.0 - smoothstep(-0.022, -0.004, x));
    s.p.x = (0.5 * (x + sqrt(x * x + uCut.z * uCut.z)) - plane) * uCut.x;
  }
#endif
  // Soft contact with the floor, and the wet edge that creeps along it.
  float h = s.p.y, k = 0.006;
  s.p.y = h > k ? h : (h < -k ? 0.0 : (h + k) * (h + k) / (4.0 * k));
  vec2 away = s.p.xz - vec2(uCut.x * uCut.w, 0.0);
  s.p.xz += unit2(away) * uFoot * exp(-s.p.y * 190.0) * smoothstep(0.3, 0.8, length(away) / uDome.x);
  if (lump >= 0) s.p = uLump[lump].xyz + (turn2(s.p.xz, seed * 9.0).xxy * vec3(1, 0, 1) + vec3(0.0, s.p.y - uDome.z * 0.5, 0.0)) * uLump[lump].w;
  return s;
}
`;

const MAIN = /* glsl */ `
vec2 q = position.xy;
const float E = 0.004;
Skin skin;
skin.d = vec3(0.0, 1.0, 0.0);
vec3 near[6];
vec3 t1, t2;
// 1, 2, 0: the point itself last of the first three, because the others need its direction.
for (int k = 0; k < uSamples; k++) {
  int i = k < 3 ? (k + 1) % 3 : k;
#ifdef DOUGH_RICH
  if (k == 3) {
    t1 = normalize(abs(skin.d.y) < 0.9 ? cross(skin.d, vec3(0.0, 1.0, 0.0)) : cross(skin.d, vec3(1.0, 0.0, 0.0)));
    t2 = cross(t1, skin.d);
  }
#endif
  Skin s = skinAt(q + vec2(i == 1 ? E : 0.0, i == 2 ? E : 0.0), normalize(skin.d + (i == 4 ? t1 : i == 5 ? t2 : vec3(0.0)) * 0.03), k < 3 ? uPasses : 0);
  near[i] = s.p;
  if (k < 3) skin = s;
}
vec3 objectNormal = cross(near[2] - near[0], near[1] - near[0]);
objectNormal = length(objectNormal) > 1e-12 ? normalize(objectNormal) : vec3(0.0, -1.0, 0.0);
#ifdef DOUGH_RICH
if (uSamples > 3) {
  vec3 n = normalize(cross(near[4] - near[3], near[5] - near[3]));
  n *= sign(dot(n, skin.d));
  objectNormal = normalize(mix(objectNormal, n, smoothstep(0.35, 1.0, uSettle)));
}
#endif
vec3 doughPosition = skin.p;
vDoughUv.xy = turn2(unit2(q), uYaw) * skinLength(skin.rest) + position.z * 0.31;
vDoughUv.zw = uDisc.x > 0.0 ? skin.p.xz * 1.1 : turn2(unit2(skin.d.xz), uYaw) * skinLength(skin.p);
vDoughMix = uDisc.x > 0.0 ? uDisc.x : uPull > 0.0 ? smoothstep(0.0, 0.5, uSettle) : 0.0;
float buried = smoothstep(0.02, 0.30, 1.0 - skin.rho) * (1.0 - uSettle) * uPull;
float ground = smoothstep(0.0, 0.022, skin.p.y + 0.006 * max(objectNormal.y, 0.0) + uDisc.x * 0.012);
vDoughAo = (1.0 - 0.75 * buried) * mix(1.0, mix(0.5, 1.0, ground), uGround);
vDoughThin = clamp(uThin + skin.thin + 0.12 * exp(-skin.p.y * 160.0) * uGround, 0.0, 1.0);
vDoughToast = 0.0;
vDoughExtra = skin.extra;
doughPosition.xz = turn2(doughPosition.xz, -uTurn);
objectNormal.xz = turn2(objectNormal.xz, -uTurn);
vDoughAt = doughPosition;
`;

export type Detail = 'main' | 'disc' | 'small' | 'strand' | 'lumps';
const DETAIL: Record<Detail, Record<Quality, readonly [sectors: number, rings: number]>> = {
  main: { high: [116, 96], medium: [88, 72], low: [64, 48] },
  // Same count as `main`, spent around the rim.
  disc: { high: [168, 66], medium: [128, 50], low: [92, 34] },
  small: { high: [80, 60], medium: [60, 44], low: [44, 32] },
  strand: { high: [28, 44], medium: [20, 36], low: [14, 30] },
  lumps: { high: [26, 16], medium: [20, 12], low: [16, 10] },
};

/** xy = place on the unit disc, z = number of the loose lump, or 0 for a single body. */
function createGrid(detail: Detail, quality: Quality): BufferGeometry {
  const [sectors, rings] = DETAIL[detail][quality];
  const copies = detail === 'lumps' ? LUMPS : 1;
  const position = new Float32Array((rings + 1) * sectors * 3 * copies);
  const index = new Uint16Array(rings * sectors * 6 * copies);
  for (let copy = 0, i = 0, k = 0; copy < copies; copy++) for (let r = 0; r <= rings; r++) {
    for (let s = 0; s < sectors; s++) {
      // Half a step of twist per ring turns quads into even triangles.
      const angle = ((s + (r % 2) / 2) / sectors) * Math.PI * 2;
      const radius = Math.max(r / rings, 1e-5);
      position[i++] = Math.cos(angle) * radius;
      position[i++] = Math.sin(angle) * radius;
      position[i++] = detail === 'lumps' ? copy + 1 : 0;
      if (r === rings) continue;
      const next = (s + 1) % sectors;
      const a = (copy * (rings + 1) + r) * sectors + s, b = a - s + next, c = a + sectors, d = b + sectors;
      const quad = r % 2 ? [a, b, d, a, d, c] : [a, b, c, b, d, c];
      for (const vertex of quad) index[k++] = vertex;
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(position.length), 3));
  geometry.setIndex(new BufferAttribute(index, 1));
  // The real shape only exists on the GPU.
  geometry.boundingSphere = new Sphere(new Vector3(0, 0.15, 0), 0.5);
  return geometry;
}

interface Look { skin: MeshStandardMaterial; depth: MeshDepthMaterial }

/**
 * Two versions of the same shader. The plain one only knows domes, compiles in a third of the time and is all the
 * hero needs. The rich one adds pulling, cutting and pressing. Both give the same picture for a dome.
 */
export class Body {
  readonly mesh: Mesh;
  readonly uniforms = createBodyUniforms();
  readonly #grids = new Map<Detail, BufferGeometry>();
  #detail: Detail;
  #quality: Quality;
  readonly #plain: Look;
  readonly #rich: Look;

  constructor(dough: DoughUniforms, cells: Data3DTexture, detail: Detail, quality: Quality) {
    this.#detail = detail;
    this.#quality = quality;
    const uniforms = this.uniforms;
    uniforms.uCells.value = cells;
    this.#plain = this.#look(dough, false);
    this.#rich = this.#look(dough, true);
    this.mesh = new Mesh(this.#grid(detail), this.#plain.skin);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.name = `dough-${detail}`;
    this.rich = detail === 'strand';
  }

  /** Built once per level of detail and kept: swapping must not allocate while scrolling. */
  #grid(detail: Detail): BufferGeometry {
    let grid = this.#grids.get(detail);
    if (!grid) this.#grids.set(detail, grid = createGrid(detail, this.#quality));
    return grid;
  }

  set detail(detail: Detail) {
    if (detail === this.#detail) return;
    this.#detail = detail;
    this.mesh.geometry = this.#grid(detail);
  }

  /** Builds a grid ahead of its act. */
  prepare(detail: Detail): void {
    this.#grid(detail);
  }

  set rich(rich: boolean) {
    const look = rich ? this.#rich : this.#plain;
    this.mesh.material = look.skin;
    this.mesh.customDepthMaterial = look.depth;
  }

  #look(dough: DoughUniforms, rich: boolean): Look {
    const uniforms = this.uniforms;
    const pars = rich ? `#define DOUGH_RICH\n${DEFORM}` : DEFORM;
    const key = rich ? 'body-rich' : 'body';
    const depth = new MeshDepthMaterial({ polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 2 });
    depth.customProgramCacheKey = () => key;
    depth.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms, { uDoughNoise: dough.uDoughNoise, uDissolve: dough.uDissolve });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vDoughAt;\n${pars}`)
        .replace('#include <begin_vertex>', 'vec3 transformed = skinAt(position.xy, vec3(0.0), uPasses).p; transformed.xz = turn2(transformed.xz, -uTurn); vDoughAt = transformed; transformed = mix(vec3(0.0, 0.03, 0.0), transformed, uCast);');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vDoughAt; uniform sampler2D uDoughNoise;\n${DOUGH_DISSOLVE_GLSL}`)
        .replace('#include <map_fragment>', 'if (uDissolve.x > 0.0 && doughLeft(vDoughAt, uDoughNoise) < 0.0) discard;');
    };
    return { skin: createDoughMaterial(dough, { pars, main: MAIN, uniforms: { ...uniforms }, key }), depth };
  }

  setQuality(quality: Quality): void {
    this.#quality = quality;
    const kept = [...this.#grids];
    this.#grids.clear();
    for (const [detail, grid] of kept) {
      grid.dispose();
      this.#grid(detail);
    }
    this.mesh.geometry = this.#grid(this.#detail);
  }

  dispose(): void {
    for (const grid of this.#grids.values()) grid.dispose();
    for (const look of [this.#plain, this.#rich]) {
      look.skin.dispose();
      look.depth.dispose();
    }
  }
}
