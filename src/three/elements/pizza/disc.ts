import { BufferAttribute, BufferGeometry, Mesh, MeshDepthMaterial, Sphere, Vector3, type MeshStandardMaterial } from 'three';
import { DISC, DOUGH_DISC_GLSL } from '../../shared/doughDisc';
import { createDoughMaterial, type DoughUniforms } from '../../shared/doughMaterial';
import type { Quality } from '../../types';
import { CUT } from './layout';
import { RIM_GLSL } from './rim';
import { SURFACE_FRAGMENT, SURFACE_VERTEX, type ToppingUniforms } from './surface';

/** Rows up to PHI_RIM lie on the flat middle; from there to PHI_FOOT they go around the rim. */
const PHI_RIM = Math.asin(0.7), PHI_FOOT = Math.PI * 0.75;

/** position: angle, phi, part (0 pizza, 1 slice, 2 and 3 their cut faces). normal: 0 skin .. 1 floor on a cut face, and where the face looks. */
const SHAPE = /* glsl */ `
uniform int uDents, uTaps; uniform sampler2D uRim; uniform vec2 uSquash;
varying vec2 vRim; varying vec4 vSection;
${SURFACE_VERTEX}
${DOUGH_DISC_GLSL}
${RIM_GLSL}
// 0 where the rim meets the sauce, 1 at its foot, below 0 in the middle.
float rimT(float phi) {
  return phi < 1.5707963 ? 0.77 * (phi - ${PHI_RIM.toFixed(6)}) / ${(Math.PI / 2 - PHI_RIM).toFixed(6)} : 0.77 + 0.23 * (phi - 1.5707963) / ${(PHI_FOOT - Math.PI / 2).toFixed(6)};
}
vec4 pressedRing(float a) {
  vec4 g = ringAt(a);
  vec2 off = vec2(a - ${CUT[0].toFixed(4)}, a - ${CUT[1].toFixed(4)});
  off -= 6.2831853 * floor(off / 6.2831853 + 0.5);
  g.z *= 1.0 - 0.11 * dot(uSquash, exp(-off * off / 0.022));
  return g;
}
vec3 crust(vec2 q, out float sheet, out float across, out float on) {
  vec2 dir = vec2(cos(q.x), sin(q.x));
  float t = rimT(q.y);
  across = clamp(1.0 - t, 0.0, 1.0); on = smoothstep(0.0, 0.07, t);
  vec3 raw = vec3(0.0);
  sheet = 0.0;
  if (uInflate < 1.0) {
    raw = doughDisc(dir, q.y, 6.0, 0.0, uDents, sheet);
    // The soft foot dough leaves on the floor.
    float h = raw.y, k = 0.006, rho = length(raw.xz);
    raw.y = h > k ? h : (h < -k ? 0.0 : (h + k) * (h + k) / (4.0 * k));
    raw.xz += dir * 0.0045 * exp(-raw.y * 190.0) * smoothstep(0.3, 0.8, rho / 0.075);
  }
  if (uInflate <= 0.0) return raw;
  vec4 g = pressedRing(q.x);
  vec2 n, at;
  float y;
  if (t <= 0.0) {
    at = dir * tubeAt(g, 0.0, n).x * sin(q.y) / 0.7;
    // Just under the toppings, which follow the same map with a finer grid.
    y = textureLod(uBase, mapUv(at), 0.0).g - 0.0005;
  } else {
    vec2 p = tubeAt(g, min(t, 1.0), n), uv = vec2(q.x / 6.2831853, across);
    // Blisters stand out from the skin, and nothing in between is quite even.
    float lift = 0.0040 * textureLod(uRim, uv, 2.0).r + 0.0034 * (textureLod(uRim, uv, 3.0).a - 0.5);
    p += n * lift * on * smoothstep(1.0, 0.86, t);
    at = dir * p.x; y = max(p.y, 0.0);
  }
  sheet = mix(sheet, 0.45 * (1.0 - on), uInflate);
  // Some loaves swell before others.
  return mix(raw, vec3(at.x, y, at.y), pow(uInflate, 1.0 + 0.7 * g.w));
}
/** Point of a cut face: from the skin (or the top of the cheese) at w = 0 to the floor at w = 1. */
vec3 face(vec2 q, float w, out float deep) {
  float sheet, across, on, t = rimT(q.y);
  vec3 top = crust(q, sheet, across, on), low = top;
  if (t <= 0.0) { top.y = surfaceAt(top.xz) + 0.0001; low.y = 0.0; }
  else {
    vec4 g = pressedRing(q.x); vec2 n;
    float rho = mix(tubeAt(g, 0.0, n).x, tubeAt(g, 1.0, n).x, t);
    low = vec3(cos(q.x) * rho, 0.0, sin(q.x) * rho);
  }
  deep = w * distance(top, low);
  return mix(top, low, w);
}
`;

const MAIN = /* glsl */ `
const float E = 0.004;
float sheet, across, on, side = mod(position.z, 2.0);
vec3 objectNormal, doughPosition;
vSection = vec4(0.0);
if (position.z > 1.5) {
  float deep = 0.0;
  // Until the slice leaves, its faces are inside the bread.
  doughPosition = uApart > 0.0 ? face(position.xy, normal.x, deep) : vec3(0.0);
  objectNormal = vec3(-sin(position.x), 0.0, cos(position.x)) * normal.y;
  vSection = vec4(length(doughPosition.xz), doughPosition.y, deep, 1.0);
  sheet = 0.0; across = 0.0; on = 1.0;
} else {
  vec3 near[3];
  for (int k = 0; k < uTaps; k++) {
    int i = (k + 1) % 3;
    near[i] = crust(position.xy + vec2(i == 1 ? E : 0.0, i == 2 ? E : 0.0), sheet, across, on);
  }
  objectNormal = cross(near[1] - near[0], near[2] - near[0]);
  objectNormal = length(objectNormal) > 1e-12 ? normalize(objectNormal) : vec3(0.0, position.y < 1.5 ? 1.0 : -1.0, 0.0);
  doughPosition = near[0];
}
float rho = length(doughPosition.xz);
// Around the puffed rim the skin is measured along the surface, or the texture would run down its sides.
vec2 radial = normalize(doughPosition.xz + 1e-6);
vDoughUv = mix(doughPosition.xz, radial * (0.183 - 0.068 * across), uInflate * on).xyxy * 1.1;
vDoughMix = 1.0;
vDoughAo = mix(0.5, 1.0, smoothstep(0.0, 0.022, doughPosition.y + 0.006 * max(objectNormal.y, 0.0) + 0.012));
// Under the belly of the rim, inside and outside, light hardly gets in.
float belly = on * max(smoothstep(0.80, 0.98, across), smoothstep(0.24, 0.03, across));
vDoughAo *= 1.0 - uInflate * (0.55 * belly + 0.45 * (1.0 - on) * smoothstep(0.103, 0.115, rho));
vDoughThin = clamp(0.16 + 0.12 * exp(-doughPosition.y * 160.0), 0.0, 1.0);
vDoughToast = 0.0;
vDoughExtra = vec3(max(-sheet, 0.0) * 1.8 * (1.0 - uInflate), 0.0, max(sheet, 0.0));
if (vSection.w > 0.5) { vDoughAo = 0.92; vDoughThin = 0.45; }
vDoughAt = doughPosition;
vRim = vec2(on, across);
doughPosition = moved(doughPosition, side);
if (side > 0.5) objectNormal.xz = turnSlice(objectNormal.xz);
`;

const PARS = /* glsl */ `
float doughThin, doughWater;
uniform sampler2D uRim, uCrumb; uniform float uShade; varying vec2 vRim; varying vec4 vSection;
${SURFACE_FRAGMENT}
/** Holes are large in the rim and tiny in the pressed middle; none break the crust. */
vec4 crumbAt(vec2 c, float deep) {
  float wide = smoothstep(0.108, 0.120, c.x);
  // The two cuts do not go through the same holes.
  c.x += vDoughAt.z > 1.6 * vDoughAt.x ? 0.0213 : 0.0;
  vec4 k = mix(texture2D(uCrumb, c / 0.021 + 0.3), texture2D(uCrumb, c * vec2(1.0, 1.12) / 0.05), wide);
  k.rg *= smoothstep(0.0007, 0.0024, deep) * smoothstep(0.0004, 0.0018, c.y);
  return k;
}
`;

const COLOUR = /* glsl */ `
vec4 rim = textureLod(uRim, vec2(atan(vDoughAt.z, vDoughAt.x) / 6.28319, vRim.y), 0.0);
// The grill browns what stands up; the side near the tray stays pale until its very foot.
float height = smoothstep(0.006, 0.030, vDoughAt.y);
float blister = max(rim.r, rim.g * 0.8);
float toast = uToast * vRim.x * clamp((0.14 + 0.66 * height) * (0.55 + 0.85 * (rim.a - 0.4) + 0.38 * (broad.b - 0.5) + 0.30 * (grain.b - 0.5)) + 0.24 * blister * height, 0.0, 1.0);
toast = max(toast, 0.42 * uToast * vRim.x * (1.0 - smoothstep(0.0015, 0.006, vDoughAt.y)));
float charred = smoothstep(0.30, 0.85, rim.b * (0.85 + 0.3 * grain.g)) * smoothstep(0.35, 1.0, uToast) * vRim.x * smoothstep(0.30, 0.65, height);
// Cooked skin turns matt cream before it takes any colour.
skin = mix(skin, vec3(0.83, 0.725, 0.555) * (0.92 + 0.16 * broad.r), 0.78 * uInflate);
// Dough that has drunk the sauce over it: seen through a thin place it is orange, not pink.
float soaked = uInflate * smoothstep(0.0, 0.14, 1000.0 * sauceAt(vDoughAt.xz, texture2D(uSauceMap, mapUv(vDoughAt.xz)))) * (1.0 - vRim.x) * step(vSection.w, 0.5);
skin = mix(skin, vec3(0.62, 0.17, 0.028), 0.9 * soaked);
// Without sauce the middle toasts too, in patches.
skin = mix(skin, vec3(0.74, 0.50, 0.24), (1.0 - min(uThin, 1.0)) * uToast * (1.0 - vRim.x) * step(vSection.w, 0.5) * (0.30 + 0.55 * smoothstep(0.35, 0.65, broad.b * 0.6 + grain.r * 0.4)));
// Sauce that boiled up against its foot.
skin = mix(skin, vec3(0.60, 0.22, 0.085), 0.6 * min(uThin, 1.0) * uInflate * uDry * vRim.x * smoothstep(0.84, 0.97, vRim.y + 0.10 * (grain.r - 0.5)));
skin = mix(skin, vec3(0.80, 0.595, 0.335), smoothstep(0.03, 0.34, toast));
skin = mix(skin, vec3(0.60, 0.345, 0.140), smoothstep(0.28, 0.62, toast));
skin = mix(skin, vec3(0.36, 0.165, 0.060), smoothstep(0.58, 0.95, toast));
skin = mix(skin, vec3(0.050, 0.027, 0.017), charred * 0.92);
toast = max(toast, charred);
float snip = cutLine(vDoughAt.xz);
skin *= 1.0 - 0.8 * snip;
if (vSection.w > 0.5) {
  vec2 c = vSection.xy;
  vec4 k = crumbAt(c, vSection.z);
  float wide = smoothstep(0.108, 0.120, c.x);
  // Moist, creamy walls; the holes are darker and warmer the deeper they go.
  skin = vec3(0.90, 0.80, 0.62) * (0.94 + 0.12 * broad.r);
  skin = mix(skin, vec3(0.74, 0.565, 0.355), smoothstep(0.05, 0.55, k.r));
  skin = mix(skin, vec3(0.47, 0.30, 0.150), smoothstep(0.50, 1.0, k.r) * (0.35 + 0.65 * k.b));
  skin *= 1.0 - 0.22 * k.g;
  // A thin crust, crisper on top and underneath.
  float shell = 1.0 - smoothstep(0.0003, 0.0011 + 0.0007 * grain.r, vSection.z);
  skin = mix(skin, vec3(0.60, 0.345, 0.14), 0.85 * shell * wide);
  skin = mix(skin, vec3(0.55, 0.31, 0.12), 0.8 * (1.0 - smoothstep(0.0004, 0.0012, c.y)));
  // What lies on the middle was cut too.
  vec2 uv = mapUv(vDoughAt.xz);
  float bed = baseAt(vDoughAt.xz), top = c.y - bed;
  float sauce = sauceAt(vDoughAt.xz, texture2D(uSauceMap, uv));
  float laid = (1.0 - wide) * smoothstep(-0.0001, 0.0002, top);
  skin = mix(skin, vec3(0.62, 0.30, 0.12), (1.0 - wide) * smoothstep(-0.0011, -0.0001, top + 0.0007 * (grain.r - 0.5)));
  skin = mix(skin, mix(vec3(0.27, 0.026, 0.005), vec3(0.44, 0.070, 0.010), grain.g), laid);
  skin = mix(skin, vec3(0.88, 0.76, 0.53), laid * smoothstep(-0.0001, 0.0002, top - sauce));
  doughWater = max(0.35 + 0.3 * k.r, laid);
  flour = 0.0; toast = 0.0;
}
skin *= uShade;
`;

const RINGS: Record<Quality, readonly [sectors: number, flat: number, over: number, under: number]> = {
  high: [168, 9, 20, 5], medium: [132, 6, 16, 4], low: [92, 5, 12, 3],
};

function createGrid(quality: Quality): BufferGeometry {
  const [sectors, flat, over, under] = RINGS[quality];
  const middle = (count: number): number[] => Array.from({ length: count }, (_, i) => Math.asin(Math.min(1, (0.7 * (i + 0.0005)) / count)));
  const around = [
    ...Array.from({ length: over }, (_, i) => PHI_RIM + (Math.PI / 2 - PHI_RIM) * (i / over)),
    ...Array.from({ length: under + 1 }, (_, i) => Math.PI / 2 + (PHI_FOOT - Math.PI / 2) * (i / under)),
  ];
  const position: number[] = [], normal: number[] = [], index: number[] = [];
  const phis = [...middle(flat), ...around];
  // The pizza and its slice share the vertices along the cuts, so the seam does not show.
  for (const [part, from, to] of [[0, CUT[1], CUT[0] + Math.PI * 2], [1, CUT[0], CUT[1]]] as const) {
    const count = Math.round((sectors * (to - from)) / (Math.PI * 2)), first = position.length / 3;
    phis.forEach((phi, r) => {
      for (let s = 0; s <= count; s++) {
        position.push(from + ((to - from) * s) / count, phi, part);
        normal.push(0, 0, 0);
        if (r === phis.length - 1 || s === count) continue;
        const a = first + r * (count + 1) + s, b = a + 1, c = a + count + 1, d = c + 1;
        if ((r + s) % 2) index.push(a, b, d, a, d, c); else index.push(a, b, c, b, d, c);
      }
    });
  }
  const section = [...middle(quality === 'low' ? 24 : 40), ...around];
  for (const part of [2, 3]) CUT.forEach((angle, i) => {
    const looks = (part === 2) === (i === 0) ? 1 : -1, first = position.length / 3;
    section.forEach((phi, r) => {
      position.push(angle, phi, part, angle, phi, part);
      normal.push(0, looks, 0, 1, looks, 0);
      if (!r) return;
      const c = first + r * 2, d = c + 1, a = c - 2, b = c - 1;
      if (looks < 0) index.push(a, c, b, c, d, b); else index.push(a, b, c, c, b, d);
    });
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  geometry.setIndex(index);
  geometry.boundingSphere = new Sphere(new Vector3(), 0.25);
  return geometry;
}

/** The dough under the toppings: the disc `dough` leaves behind, which can puff up and brown. */
export class Disc {
  readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;

  constructor(dough: DoughUniforms, toppings: ToppingUniforms, quality: Quality) {
    const uniforms = { ...toppings, uDents: { value: DISC.prints }, uTaps: { value: 3 } };
    const material = createDoughMaterial(dough, { pars: SHAPE, main: MAIN, uniforms, key: 'pizza' });
    const shared = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      shared.call(material, shader, renderer);
      const patch = (from: string | RegExp, to: string): void => {
        const next = shader.fragmentShader.replace(from, to);
        if (next === shader.fragmentShader) throw new Error(`The dough shader changed: ${from} is missing`);
        shader.fragmentShader = next;
      };
      patch('float doughThin, doughWater;', PARS);
      // Browning per pixel: spots are far smaller than a triangle.
      patch(/float toast = clamp\([\s\S]*?smoothstep\(0\.62, 1\.0, toast\)\);/, COLOUR);
      patch('normal = doughBump(', /* glsl */ `
        // Small blisters, and the crackle of a dry crust.
        vec2 rimUv = vec2(atan(vDoughAt.z, vDoughAt.x) / 6.28319, vRim.y);
        vec2 rx = vec2(dFdx(rimUv.x), dFdx(rimUv.y)), ry = vec2(dFdy(rimUv.x), dFdy(rimUv.y));
        rx.x -= floor(rx.x + 0.5); ry.x -= floor(ry.x + 0.5);
        vec4 r0 = textureLod(uRim, rimUv, 0.0), r1 = textureLod(uRim, rimUv + rx, 0.0), r2 = textureLod(uRim, rimUv + ry, 0.0);
        slope += vec2(r1.g - r0.g, r2.g - r0.g) * 0.0009 * uInflate * vRim.x;
        slope += vec2(r1.a - r0.a, r2.a - r0.a) * 0.0011 * uInflate * vRim.x;
        if (vSection.w > 0.5) {
          vec4 k = crumbAt(vSection.xy, vSection.z);
          vec2 cx = dFdx(vSection.xy), cy = dFdy(vSection.xy);
          slope = -vec2(crumbAt(vSection.xy + cx, vSection.z).r - k.r, crumbAt(vSection.xy + cy, vSection.z).r - k.r) * 0.0017;
        }
        normal = doughBump(`);
    };
    const depth = new MeshDepthMaterial({ polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 2 });
    depth.customProgramCacheKey = () => 'pizza-disc';
    depth.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${SHAPE}`)
        .replace('#include <begin_vertex>', `float sheet, across, on, deep;
          vec3 transformed = moved(position.z > 1.5 ? (uApart > 0.0 ? face(position.xy, normal.x, deep) : vec3(0.0)) : crust(position.xy, sheet, across, on), mod(position.z, 2.0));`);
    };
    this.mesh = new Mesh(createGrid(quality), material);
    this.mesh.customDepthMaterial = depth;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.name = 'pizza-disc';
  }

  setQuality(quality: Quality): void {
    this.mesh.geometry.dispose();
    this.mesh.geometry = createGrid(quality);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.customDepthMaterial?.dispose();
  }
}
