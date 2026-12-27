import { Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, RepeatWrapping, RGBAFormat, Vector2 } from 'three';
import { breathe } from './breathe';

/** Metres covered by one repeat of the noise texture. */
export const DOUGH_TILE = 0.12;
const SIZE = 256;

/** Uniforms every dough surface understands. Share the objects, change the values. */
export interface DoughUniforms {
  uDoughNoise: { value: DataTexture | null };
  /** 0..1 dry flour patches. */
  uFlour: { value: number };
  /** 0..1 damp sheen. */
  uWet: { value: number };
  /** Height of the skin relief: 1 = smooth proofed skin, 3 = freshly mixed. */
  uRelief: { value: number };
  /** Pores and tiny bubbles in the skin: 1 = young dough, 0 = tight proofed skin. */
  uSpeckle: { value: number };
  /** Light the board sends back up through proofed dough. */
  uGlow: { value: number };
  /** 0..1 baked colour, where vToast allows it. */
  uToast: { value: number };
  /** Dissolve progress 0..1 and height of the body in metres. See DOUGH_DISSOLVE_GLSL. */
  uDissolve: { value: Vector2 };
  uDoughColor: { value: Color };
  uFlourColor: { value: Color };
}

export function createDoughUniforms(): DoughUniforms {
  return {
    uDoughNoise: { value: null },
    uFlour: { value: 0.4 }, uWet: { value: 0 }, uRelief: { value: 1 }, uSpeckle: { value: 1 }, uGlow: { value: 0 }, uToast: { value: 0 },
    uDissolve: { value: new Vector2(0, 0.05) },
    uDoughColor: { value: new Color('#efe2cc') }, uFlourColor: { value: new Color('#f9f4ea') },
  };
}

/**
 * How the body turns to flour in the hero, from the bottom up. d = uDissolve.x, H = uDissolve.y, y = height over the base:
 *   left = y / H - (1.3 d - 0.15) + 0.3 (R - 0.5) + 0.42 (G - 0.5)
 * R, G: noise texture at (x + 0.6 z, 1.5 y + 0.6 z) / 0.055. Skin exists where left > 0 and is dry flour where left < 0.14.
 * So the mean front stands at y = H (1.3 d - 0.15): grains should be born there. Nothing is left at d = 1.
 */
export const DOUGH_DISSOLVE_GLSL = /* glsl */ `
uniform vec2 uDissolve;
float doughLeft(vec3 at, sampler2D noise) {
  vec4 n = texture2D(noise, vec2(at.x + 0.6 * at.z, 1.5 * at.y + 0.6 * at.z) / 0.055);
  return at.y / uDissolve.y - (1.3 * uDissolve.x - 0.15) + 0.3 * (n.r - 0.5) + 0.42 * (n.g - 0.5) - step(0.999, uDissolve.x);
}
`;

/** Tileable value noise, one octave, added to `out`. */
async function addOctave(out: Float32Array, cells: number, gain: number, seed: number, rest: () => Promise<void> | undefined): Promise<void> {
  const lattice = new Float32Array(cells * cells);
  let state = seed;
  for (let i = 0; i < lattice.length; i++) {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    lattice[i] = ((t ^ (t >>> 14)) >>> 0) / 4294967296 - 0.5;
  }
  const step = cells / SIZE;
  for (let y = 0; y < SIZE; y++) {
    await rest();
    const fy = y * step;
    const y0 = Math.floor(fy);
    const ty = fy - y0;
    const sy = ty * ty * (3 - 2 * ty);
    const row0 = (y0 % cells) * cells;
    const row1 = ((y0 + 1) % cells) * cells;
    for (let x = 0; x < SIZE; x++) {
      const fx = x * step;
      const x0 = Math.floor(fx);
      const tx = fx - x0;
      const sx = tx * tx * (3 - 2 * tx);
      const x1 = (x0 + 1) % cells;
      const top = lattice[row0 + x0]! + (lattice[row0 + x1]! - lattice[row0 + x0]!) * sx;
      const bottom = lattice[row1 + x0]! + (lattice[row1 + x1]! - lattice[row1 + x0]!) * sx;
      out[y * SIZE + x]! += (top + (bottom - top) * sy) * gain;
    }
  }
}

/** Round gas bubbles just under the skin: many tiny ones, few large, in loose groups. */
function addBlisters(out: Float32Array): void {
  let state = 4242;
  const random = (): number => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let i = 0; i < 150; i++) {
    const cx = random() * SIZE, cy = random() * SIZE;
    const radius = 1.6 + 6.5 * random() ** 4;
    // Leaves large bare areas, so the skin does not look evenly perforated.
    if (Math.sin(cx * 0.049 + 1) + Math.sin(cy * 0.0736 + cx * 0.0245) < -0.1) continue;
    const reach = Math.ceil(radius);
    for (let y = -reach; y <= reach; y++) for (let x = -reach; x <= reach; x++) {
      const d2 = (x * x + y * y) / (radius * radius);
      if (d2 >= 1) continue;
      const at = ((Math.floor(cy) + y + SIZE) % SIZE) * SIZE + ((Math.floor(cx) + x + SIZE) % SIZE);
      out[at] = Math.max(out[at]!, (1 - d2) * Math.min(1, radius / 6));
    }
  }
}

/** R soft undulation, G pores, B flour patches, A small bubbles. Generated in slices to keep the main thread free. */
export async function createDoughNoise(): Promise<DataTexture> {
  const recipes: readonly (readonly (readonly [number, number])[])[] = [
    [[7, 0.5], [15, 0.28], [31, 0.14], [61, 0.06]],
    [[43, 0.4], [89, 0.4], [128, 0.3]],
    [[4, 0.5], [9, 0.3], [21, 0.2], [55, 0.16], [120, 0.12]],
    [],
  ];
  const data = new Uint8Array(SIZE * SIZE * 4);
  const field = new Float32Array(SIZE * SIZE), rest = breathe();
  for (const [channel, octaves] of recipes.entries()) {
    field.fill(0);
    for (const [i, [cells, gain]] of octaves.entries()) await addOctave(field, cells, gain, 977 * channel + 131 * i + 5, rest);
    if (channel === 3) {
      addBlisters(field);
      for (let i = 0; i < field.length; i++) data[i * 4 + 3] = field[i]! * 255;
      break;
    }
    for (let i = 0; i < field.length; i++) data[i * 4 + channel] = Math.max(0, Math.min(255, (field[i]! * 1.25 + 0.5) * 255));
    await rest();
  }
  const texture = new DataTexture(data, SIZE, SIZE, RGBAFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export interface DoughSurface {
  /** GLSL declarations for the vertex stage. */
  pars: string;
  /**
   * GLSL statements that set `vec3 objectNormal` and `vec3 doughPosition` and write the varyings:
   * vDoughUv (xy current skin, zw settled skin, metres), vDoughMix (weight of zw),
   * vDoughAo (1 = open), vDoughThin (0..1 light goes through), vDoughToast (0..1), vDoughExtra (0..1 each: gas under the skin, open cut face, stretched sheet), vDoughAt (metres, base at y = 0).
   */
  main: string;
  uniforms: Record<string, { value: unknown }>;
  key: string;
}

const VARYINGS = 'varying vec4 vDoughUv; varying float vDoughMix; varying float vDoughAo; varying float vDoughThin; varying float vDoughToast; varying vec3 vDoughAt; varying vec3 vDoughExtra;';

const FRAGMENT_PARS = /* glsl */ `
${VARYINGS}
uniform sampler2D uDoughNoise;
uniform float uFlour, uWet, uRelief, uSpeckle, uToast, uGlow;
uniform vec3 uDoughColor, uFlourColor;
float doughThin, doughWater;
${DOUGH_DISSOLVE_GLSL}
vec4 doughTexel(vec2 uv) { return texture2D(uDoughNoise, uv / ${DOUGH_TILE.toFixed(3)}); }
float doughHeight(vec2 uv) {
  vec4 a = doughTexel(uv);
  // Pores only dig in: high values of G are flat skin.
  return (a.r - 0.5) * 0.0011 * uRelief + ((min(a.g, 0.52) - 0.5) * 0.0004 + a.a * 0.0004) * uSpeckle;
}
// Air cells opened by the blade: many small, a few large.
float doughCells(vec2 at) {
  // Smeared by the blade: flattened ovals with wandering edges.
  at = at * vec2(0.72, 1.3) + (vec2(texture2D(uDoughNoise, at / 0.5).r, texture2D(uDoughNoise, at.yx / 0.5 + 0.41).r) - 0.5) * 0.014;
  return max(texture2D(uDoughNoise, at / 0.12).a, 0.7 * texture2D(uDoughNoise, at.yx / 0.07 + 0.37).a);
}
vec2 doughSlope(vec2 uv) {
  float h = doughHeight(uv);
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  // Pulled skin gets smoother, and a squeezed texture must not turn into bark.
  float squeeze = (dot(dx, dx) + dot(dy, dy)) / (dot(dFdx(vViewPosition), dFdx(vViewPosition)) + dot(dFdy(vViewPosition), dFdy(vViewPosition)) + 1e-12);
  return vec2(doughHeight(uv + dx) - h, doughHeight(uv + dy) - h) / max(1.0, squeeze);
}
vec3 doughBump(vec3 p, vec3 n, vec2 slope, float side) {
  vec3 sx = dFdx(p), sy = dFdy(p);
  vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1) * side;
  return normalize(abs(det) * n - sign(det) * (slope.x * r1 + slope.y * r2));
}
// Dough is translucent: light bleeds past the terminator and glows warm through thin parts.
void RE_Direct_Dough(const in IncidentLight light, const in vec3 position, const in vec3 normal, const in vec3 viewDir, const in vec3 coatNormal, const in PhysicalMaterial material, inout ReflectedLight reflected) {
  RE_Direct_Physical(light, position, normal, viewDir, coatNormal, material, reflected);
  float facing = dot(normal, light.direction);
  float wrap = max((facing + 0.5) / 1.5, 0.0);
  vec3 bleed = vec3(1.0, 0.80, 0.62) * max(wrap * wrap - max(facing, 0.0), 0.0) * 0.8;
  float through = pow(max(dot(viewDir, -normalize(light.direction + normal * 0.35)), 0.0), 2.5) * doughThin;
  bleed += vec3(1.0, 0.56, 0.28) * (through * 0.6 + max(-facing, 0.0) * doughThin * 0.35);
  reflected.directDiffuse += light.color * bleed * material.diffuseColor * RECIPROCAL_PI;
}
#undef RE_Direct
#define RE_Direct RE_Direct_Dough
`;

const FRAGMENT_COLOR = /* glsl */ `
float left = uDissolve.x > 0.0 ? doughLeft(vDoughAt, uDoughNoise) : 1.0;
if (left < 0.0) discard;
vec4 grain = mix(doughTexel(vDoughUv.xy), doughTexel(vDoughUv.zw), vDoughMix);
grain.a *= uSpeckle;
float gas = vDoughExtra.x, face = vDoughExtra.y, sheet = vDoughExtra.z;
vec4 broad = mix(doughTexel(vDoughUv.xy * 0.37 + 0.031), doughTexel(vDoughUv.zw * 0.37 + 0.031), vDoughMix);
// Flour lies in patches: a definite edge, broken by the grain.
float patches = broad.b * 0.62 + grain.b * 0.38 + 0.16 * (grain.g - 0.5);
float line = 0.78 - 0.42 * uFlour;
float flour = smoothstep(line, line + 0.10 + 0.12 * grain.r, patches) * min(uFlour * 3.0, 1.0) * (0.62 + 0.38 * smoothstep(0.3, 0.6, grain.g));
flour = max(flour, (1.0 - smoothstep(0.03, 0.14, left)));
doughWater = uWet * (1.0 - smoothstep(0.38, 0.62, broad.g * 0.3 + grain.b * 0.4 + broad.r * 0.3)) * (1.0 - flour);
flour *= 1.0 - max(face, min(gas, 1.0));
doughWater = max(doughWater, 0.9 * face);
doughThin = clamp(vDoughThin + 0.12 * grain.a + 0.08 * gas + 0.4 * sheet, 0.0, 1.0);
// Ivory to light wheat, very slowly.
vec3 skin = uDoughColor * mix(vec3(1.05, 1.075, 1.12), vec3(0.95, 0.90, 0.82), smoothstep(0.24, 0.78, broad.r * 0.65 + broad.b * 0.35));
skin *= 1.0 + 0.10 * (grain.r - 0.5);
// Wet dough is a little darker and yellower; small bubbles are paler with a thin dark ring; pores are pinholes.
skin *= mix(vec3(1.0), vec3(0.96, 0.945, 0.90), doughWater);
skin *= 1.0 + 0.05 * smoothstep(0.25, 0.8, grain.a) - 0.05 * smoothstep(0.0, 0.08, grain.a) * (1.0 - smoothstep(0.08, 0.25, grain.a));
skin *= 1.0 - 0.13 * uSpeckle * (1.0 - smoothstep(0.20, 0.31, grain.g)) * smoothstep(0.42, 0.58, broad.g + broad.b * 0.2);
// Gas shows through as pale skin; a stretched sheet lets a little of the board through; opened cells are deep.
skin = mix(skin, vec3(0.98, 0.95, 0.85), 0.34 * smoothstep(0.1, 1.4, gas));
skin *= mix(vec3(1.0), vec3(0.96, 0.91, 0.86), sheet);
float cells = face > 0.0 ? doughCells(vDoughAt.zy) * face : 0.0;
skin *= mix(vec3(1.0), vec3(0.79, 0.69, 0.56), smoothstep(0.02, 0.8, cells));
float toast = clamp(uToast * vDoughToast * (0.7 + 0.9 * (grain.b - 0.35) + 0.5 * (broad.b - 0.4)), 0.0, 1.0);
skin = mix(skin, vec3(0.62, 0.29, 0.085), smoothstep(0.0, 0.55, toast));
skin = mix(skin, vec3(0.10, 0.035, 0.015), smoothstep(0.62, 1.0, toast));
diffuseColor.rgb = mix(skin, uFlourColor, flour * 0.7 * (1.0 - toast));
`;

/** Built-in PBR material with a dough skin and a caller-supplied vertex deformation. */
export function createDoughMaterial(dough: DoughUniforms, surface: DoughSurface): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ roughness: 1, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, dough, surface.uniforms);
    const patch = (source: string, chunk: string, code: string): string => {
      if (!source.includes(chunk)) throw new Error(`Three.js changed: ${chunk} is missing`);
      return source.replace(chunk, code);
    };
    let vertex = patch(shader.vertexShader, '#include <common>', `#include <common>\n${VARYINGS}\n${surface.pars}`);
    vertex = patch(vertex, '#include <beginnormal_vertex>', surface.main);
    shader.vertexShader = patch(vertex, '#include <begin_vertex>', 'vec3 transformed = doughPosition;');

    let fragment = patch(shader.fragmentShader, '#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${FRAGMENT_PARS}`);
    fragment = patch(fragment, '#include <color_fragment>', FRAGMENT_COLOR);
    fragment = patch(fragment, '#include <roughnessmap_fragment>', /* glsl */ `
      float roughnessFactor = mix(0.56 + 0.12 * (grain.r - 0.5), 0.33 + 0.12 * grain.r, doughWater);
      roughnessFactor = mix(roughnessFactor, 0.92, flour);`);
    // A film of water reflects more than dry skin, and flour hardly at all.
    fragment = patch(fragment, '#include <lights_physical_fragment>', /* glsl */ `#include <lights_physical_fragment>
      material.specularColor = material.specularColorBlended = vec3(mix(0.04 + 0.08 * doughWater, 0.012, flour));`);
    fragment = patch(fragment, '#include <normal_fragment_maps>', /* glsl */ `
      vec2 slope = mix(doughSlope(vDoughUv.xy), doughSlope(vDoughUv.zw), vDoughMix) * (1.0 - face);
      if (face > 0.0) {
        vec2 at = vDoughAt.zy, dx = dFdx(at), dy = dFdy(at);
        float deep = doughCells(at);
        slope -= vec2(doughCells(at + dx) - deep, doughCells(at + dy) - deep) * 0.0013 * face;
      }
      normal = doughBump(-vViewPosition, normal, slope, faceDirection);`);
    shader.fragmentShader = patch(fragment, '#include <aomap_fragment>', /* glsl */ `
      vec3 open = computeMultiBounceOcclusion(vDoughAo, material.diffuseColor);
      reflectedLight.indirectDiffuse *= open;
      reflectedLight.indirectSpecular *= vDoughAo;
      reflectedLight.directDiffuse *= mix(vec3(1.0), open, 0.45);
      reflectedLight.directSpecular *= vDoughAo;
      #if NUM_DIR_LIGHTS > 0
        // Light that entered elsewhere and wanders inside: it also reaches the shaded side, warm, and more where the dough is thin.
        float graze = 1.0 - max(dot(normal, normalize(vViewPosition)), 0.0);
        reflectedLight.indirectDiffuse += directionalLights[0].color * material.diffuseColor * vec3(1.0, 0.76, 0.55) * RECIPROCAL_PI
          * (0.10 + 0.16 * doughThin + 0.12 * graze * graze) * mix(1.0, vDoughAo, 0.5) * (1.0 - 0.6 * flour);
        float under = 0.5 - 0.5 * inverseTransformDirection(normal, viewMatrix).y;
        reflectedLight.indirectDiffuse += directionalLights[0].color * material.diffuseColor * vec3(1.0, 0.88, 0.74) * RECIPROCAL_PI * uGlow * under * under;
      #endif`);
  };
  material.customProgramCacheKey = () => `dough-${surface.key}`;
  return material;
}
