import { BufferAttribute, BufferGeometry, Mesh, MeshDepthMaterial, MeshStandardMaterial, Sphere, Vector3, Vector4, type DataTexture } from 'three';
import type { Quality } from '../../types';
import { patch, SOFT_LIGHT_GLSL, SPIRAL_GLSL, TILT_GLSL } from './glsl';
import { GRAIN_SLOPE, GRAIN_TILE } from './textures';

export const HEAPS = 4;
export const YEAST = 4;

export function createPowderUniforms(grain: DataTexture) {
  const four = (): Vector4[] => Array.from({ length: HEAPS }, () => new Vector4());
  return {
    uGrain: { value: grain },
    /** Radius along the arm, radius across it, height, height of the base over the floor. Metres. */
    uSize: { value: four() },
    /** Place: x and z of the loose heap, then angle and distance to the origin of the arm. */
    uPlace: { value: four() },
    /** Arm 0..1, how fast it closes on the centre, crumbling 0..1, turn of the heap itself. */
    uArm: { value: four() },
    /** Swept flour, only the two heaps: how much of a sheet it is, how much the turn has worn away, wetness, mix progress. */
    uSweep: { value: four() },
  };
}
export type PowderUniforms = ReturnType<typeof createPowderUniforms>;

// A heap is a unit disc raised into a cone. The same disc, bent along a spiral, is an arm.
const HEAP_GLSL = /* glsl */ `
uniform sampler2D uGrain;
uniform vec4 uSize[${HEAPS}], uPlace[${HEAPS}], uArm[${HEAPS}], uSweep[${HEAPS}];
${SPIRAL_GLSL}
vec4 grainAt(vec2 metres) { return textureLod(uGrain, metres / ${GRAIN_TILE.toFixed(3)}, 0.0); }
// Blurred to what the mesh can hold: finer noise turns into streaks along its long triangles.
float swell(vec2 metres) { return textureLod(uGrain, metres / ${GRAIN_TILE.toFixed(3)}, 4.5).a - 0.5; }
struct Heap { vec3 p; vec2 uv; float rim; float level; float cover; float lift; };
Heap heapPoint(vec2 q, int id) {
  vec4 size = uSize[id], place = uPlace[id], arm = uArm[id];
  float r = length(q);
  vec2 dir = r > 1e-5 ? q / r : vec2(1.0, 0.0);
  float seed = float(id) * 0.37;
  float scale = size.x / 0.0825;
  // Tongues where the slope slid further, never a clean circle.
  float reach = 1.0 + (0.16 + 0.22 * arm.x) * (grainAt(dir * 0.017 + seed).a - 0.5) + 0.13 * (grainAt(dir * 0.041 + seed + 0.05).a - 0.5);
  float near = 1.0 - r;
  // Nothing radial near the peak, or it looks like a tent.
  vec2 local = q * mix(1.0, reach, r * r);
  // The peak is off centre.
  local += vec2(0.05, -0.09) * near * near;
  vec2 m = local * size.xy;
  // Follows the bend, or the texture stretches into fibres.
  float far = spiralFar(m, place, arm);
  vec2 uv = m * mix(vec2(1.0), vec2(max(far + m.y, 0.02) / max(place.w, 0.02) * 1.15, 1.5), arm.x) + seed;
  float top = 0.30;
  float cone = 1.0 - (sqrt(r * r + top * top) - top) / (sqrt(1.0 + top * top) - top);
  float h = pow(cone, 1.06);
  // Slides: shallow channels that run downhill, deeper halfway.
  float a = grainAt(dir * 0.030 + vec2(r * 0.006) + seed).a - 0.5;
  float b = grainAt(dir * 0.062 + vec2(r * 0.012, 0.03) + seed).a - 0.5;
  h += (a * 0.42 + b * 0.10) * smoothstep(0.12, 0.6, r) * near * 1.2 * (1.0 - 0.75 * arm.x);
  // A second, lower shoulder: poured in two goes.
  vec2 hump = q - vec2(-0.30, 0.22);
  h += 0.11 * exp(-dot(hump, hump) * 9.0) - 0.05 * exp(-dot(q - vec2(0.34, 0.30), q - vec2(0.34, 0.30)) * 12.0);
  h += swell(uv * 0.62 + 0.02) * 0.13 * near * scale + swell(uv * 1.2) * 0.05 * smoothstep(0.0, 0.25, near);
  // An arm is flour pushed along, so it is lumpy, not combed.
  h += arm.x * (swell(uv * 0.6 + 0.3) * 0.36 + swell(uv * 1.1) * 0.2) * smoothstep(0.0, 0.3, near);
  h = max(h, 0.0) * size.z;
  Heap s;
  s.cover = 2.0; s.lift = size.w;
  vec4 sweep = uSweep[id];
  if (sweep.x > 0.0) {
    // Dragged flour: a low sheet whose thickness follows how much powder is left. Streaks run along the turn.
    vec2 flow = vec2(uv.x * 0.55, uv.y * 0.67) + seed;
    float streak = textureLod(uGrain, flow * 11.0, 4.0).a - 0.5, clump = textureLod(uGrain, uv * 7.5 + 0.21, 4.2).a - 0.5;
    float left = 1.45 - 0.95 * r * r - 2.5 * smoothstep(0.84, 1.0, r);
    left -= 1.0 * smoothstep(0.25, -1.0, q.x) + 0.75 * smoothstep(0.3, 1.0, q.x) * (0.4 + smoothstep(0.0, 0.5, sweep.y)) + 0.45 * smoothstep(0.0, -0.9, q.y);
    left += (1.35 * streak + 2.1 * clump) * (0.35 + 0.65 * smoothstep(0.0, 0.5, sweep.y + r * 0.4)) - sweep.y;
    s.cover = mix(2.0, left, smoothstep(0.0, 0.7, sweep.x));
    float sheet = 0.0175 * (1.0 - exp(-1.3 * max(left, 0.0))) * (1.0 + 0.75 * clump + 0.15 * streak) * smoothstep(0.0, 0.10, near);
    h = mix(h, max(sheet, 0.0), sweep.x);
    s.lift = sweepLift(q.x, sweep.w);
  }
  s.uv = uv; s.rim = near; s.level = h;
  vec2 flat2 = turned(m, arm.w) + place.xy;
  s.p = vec3(mix(flat2, spiral(m, place, far), arm.x), h + s.lift).xzy;
  return s;
}
`;
const TURNED_GLSL = 'vec2 turned(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }';
const VARYINGS = 'varying vec2 vGrain; varying float vRim; varying float vLevel; varying float vKind; varying float vCrumble; varying float vCover; varying float vLift; varying float vWet;';

const CRUMBLE_GLSL = /* glsl */ `
// The rim thins out into loose specks instead of ending in a line.
bool scattered(float rim, float level, vec2 at, float crumble) {
  float cover = level / 0.0016 + crumbleGate(rim, crumble);
  if (cover > 1.8) return false;
  float coarse = textureLod(uGrain, at / 0.037, 0.5).b, fine = textureLod(uGrain, at / 0.0113 + 0.4, 1.5).b;
  return cover < 0.25 + 0.9 * coarse + 0.7 * (fine - 0.3);
}
`;
const WORN_GLSL = /* glsl */ `
// Swept flour opens into streaks, then clumps, then single grains, with the floor between them.
bool worn(float cover, vec2 at) {
  if (cover > 1.25) return false;
  float streak = texture2D(uGrain, vec2(at.x * 0.35, at.y) * 30.0).a, clod = textureLod(uGrain, at / 0.027 + 0.7, 0.5).b, speck = textureLod(uGrain, at / 0.0170 + 0.2, 1.0).b;
  return cover < 0.35 * (streak - 0.5) + 0.45 * (clod - 0.4) + mix(1.25 * speck - 0.26, 0.18, smoothstep(0.30, 0.75, cover));
}
`;
const GATE_GLSL = 'float crumbleGate(float rim, float crumble) { return -crumble * 7.0 * (1.0 - rim * 0.5); }';

const FRAGMENT_PARS = /* glsl */ `
${VARYINGS}
uniform sampler2D uGrain;
float powderOpen, powderGlint;
${GATE_GLSL}
${CRUMBLE_GLSL}
${WORN_GLSL}
${TILT_GLSL}
${SOFT_LIGHT_GLSL}
vec3 hash32(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
`;

const FRAGMENT_COLOR = /* glsl */ `
if (vKind < 3.5 && scattered(vRim, vLevel, vGrain, vCrumble)) discard;
if (vKind < 1.5 && worn(vCover, vGrain)) discard;
vec4 near1 = texture2D(uGrain, vGrain / ${GRAIN_TILE.toFixed(3)});
vec4 near2 = texture2D(uGrain, vGrain.yx / 0.0337 + 0.31);
bool crystals = vKind > 1.5 && vKind < 3.5;
powderOpen = mix(0.84, 1.0, smoothstep(0.05, 0.42, near1.b)) * mix(0.86, 1.0, smoothstep(0.05, 0.4, near2.b));
// Two flours without a label: one a touch whiter, the other creamier.
vec3 tone = vKind < 0.5 ? vec3(0.93, 0.905, 0.85) : vKind < 1.5 ? vec3(0.92, 0.865, 0.765) : vKind < 2.5 ? vec3(0.86, 0.87, 0.88) : vKind < 3.5 ? vec3(0.90, 0.875, 0.83) : vec3(0.74, 0.63, 0.47);
tone *= 1.0 + 0.07 * (near1.a - 0.5);
diffuseColor.rgb = tone * mix(vec3(0.90, 0.86, 0.80), vec3(1.0), powderOpen);
float paste = vWet * smoothstep(0.15, 0.75, vWet + 0.7 * (near2.a - 0.5));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.90, 0.77, 0.54) * mix(0.86, 1.0, powderOpen), paste);
`;

const FRAGMENT_NORMAL = /* glsl */ `
// Clods come in drifts; between them the powder is smooth.
float drift = smoothstep(0.42, 0.68, texture2D(uGrain, vGrain / 0.23 + 0.13).a + 0.35 * (0.5 - vRim));
vec2 slope = (near1.rg - 0.5) * ${(GRAIN_SLOPE * 2).toFixed(2)} * mix(0.22, 0.6, drift);
slope += (near2.gr - 0.5) * ${(GRAIN_SLOPE * 2).toFixed(2)} * 0.2;
softWrap = 0.5; softThrough = 0.08;
if (crystals) {
  float size = vKind < 2.5 ? 0.00042 : 0.00110;
  // Nearest of four jittered points: broken crystals, not a chessboard.
  vec2 at = vGrain / size, base = floor(at - 0.5), cell = base; float nearest = 9.0;
  for (int i = 0; i < 4; i++) {
    vec2 c = base + vec2(i & 1, i >> 1), o = c + 0.2 + 0.6 * hash32(c + 3.0).xy - at;
    float d = dot(o, o);
    if (d < nearest) { nearest = d; cell = c; }
  }
  // Below two pixels a crystal cannot be drawn, only averaged.
  float seen = clamp(size / max(length(fwidth(vGrain)), 1e-7) - 0.7, 0.0, 1.0);
  vec3 h = hash32(cell + 7.0);
  slope = slope * 0.5 + (h.xy - 0.5) * (vKind < 2.5 ? 1.5 : 1.1) * seen;
  powderGlint = step(vKind < 2.5 ? 0.90 : 0.84, h.z);
  diffuseColor.rgb *= 1.0 + (h.z - 0.5) * (vKind < 2.5 ? 0.22 : 0.12) * seen;
  softWrap = 0.45; softThrough = vKind < 2.5 ? 0.22 : 0.4;
}
if (vKind > 3.5) { slope *= 0.8; softThrough = 0.16; }
normal = tilt(normal, vGrain, slope);
`;

/** `body` sets objectNormal, powderPosition and the varyings. */
function powderMaterial(uniforms: PowderUniforms, pars: string, body: string, key: string): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    let vertex = patch(shader.vertexShader, 'common', `#include <common>\n${VARYINGS}\n${pars}`);
    vertex = patch(vertex, 'beginnormal_vertex', body);
    shader.vertexShader = patch(vertex, 'begin_vertex', 'vec3 transformed = powderPosition;');
    let fragment = patch(shader.fragmentShader, 'lights_physical_pars_fragment', `#include <lights_physical_pars_fragment>\n${FRAGMENT_PARS}`);
    fragment = patch(fragment, 'color_fragment', FRAGMENT_COLOR);
    fragment = patch(fragment, 'normal_fragment_maps', FRAGMENT_NORMAL);
    fragment = patch(fragment, 'lights_physical_fragment', /* glsl */ `
      roughnessFactor = crystals ? mix(0.55, vKind < 2.5 ? 0.16 : 0.10, powderGlint) : mix(0.95, 0.34, paste);
      #include <lights_physical_fragment>
      material.specularColor = material.specularColorBlended = vec3(crystals ? (vKind < 2.5 ? 0.045 : 0.045 + 0.10 * powderGlint) : mix(0.012, 0.045, paste));`);
    shader.fragmentShader = patch(fragment, 'aomap_fragment', /* glsl */ `
      float ground = mix(0.62, 1.0, smoothstep(0.0, 0.007, vLevel));
      vec3 open = vec3(1.0) - (1.0 - powderOpen * ground) * vec3(0.85, 1.0, 1.12);
      reflectedLight.indirectDiffuse *= open;
      reflectedLight.directDiffuse *= mix(vec3(1.0), open, 0.55);
      reflectedLight.indirectSpecular *= open * (crystals ? 1.0 : mix(0.3, 1.0, paste));`);
  };
  material.customProgramCacheKey = () => key;
  return material;
}

const DISC: Record<'flour' | 'pinch', Record<Quality, readonly [sectors: number, rings: number]>> = {
  flour: { high: [68, 28], medium: [52, 20], low: [38, 14] },
  pinch: { high: [36, 11], medium: [28, 8], low: [20, 6] },
};

/** xy on the unit disc, z = index of the heap. */
function createDiscs(kind: 'flour' | 'pinch', quality: Quality): BufferGeometry {
  const [sectors, rings] = DISC[kind][quality];
  const first = kind === 'flour' ? 0 : 2;
  const position: number[] = [], index: number[] = [];
  for (let heap = 0; heap < 2; heap++) {
    const base = heap * (rings * sectors + 1);
    position.push(0, 0, first + heap);
    for (let r = 1; r <= rings; r++) for (let s = 0; s < sectors; s++) {
      const angle = ((s + (r % 2) / 2) / sectors) * Math.PI * 2;
      position.push((Math.cos(angle) * r) / rings, (Math.sin(angle) * r) / rings, first + heap);
      const next = (s + 1) % sectors, a = base + 1 + (r - 1) * sectors + s, b = base + 1 + (r - 1) * sectors + next;
      if (r === 1) index.push(base, b, a);
      if (r === rings) continue;
      const c = a + sectors, d = b + sectors;
      if (r % 2) index.push(a, b, d, a, d, c);
      else index.push(a, b, c, b, d, c);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(position.length), 3));
  geometry.setIndex(index);
  geometry.boundingSphere = new Sphere(new Vector3(0, 0.05, 0), 0.5);
  return geometry;
}

export class Heaps {
  readonly flour: Mesh<BufferGeometry, MeshStandardMaterial>;
  readonly pinches: Mesh<BufferGeometry, MeshStandardMaterial>;
  readonly #depth: MeshDepthMaterial;

  constructor(uniforms: PowderUniforms, quality: Quality) {
    const material = powderMaterial(uniforms, `${TURNED_GLSL}\n${HEAP_GLSL}`, /* glsl */ `
      int heapId = int(position.z + 0.5);
      const float E = 0.012;
      Heap here = heapPoint(position.xy, heapId);
      vec3 dx = heapPoint(position.xy + vec2(E, 0.0), heapId).p - here.p, dy = heapPoint(position.xy + vec2(0.0, E), heapId).p - here.p;
      vec3 objectNormal = cross(dy, dx);
      float area = length(objectNormal);
      objectNormal = area > 1e-14 ? objectNormal / area : vec3(0.0, 1.0, 0.0);
      vec3 powderPosition = here.p;
      vGrain = here.uv; vRim = here.rim; vLevel = here.level; vKind = position.z; vCrumble = uArm[heapId].z; vCover = here.cover; vLift = here.lift;
      vWet = uSweep[heapId].z * smoothstep(0.078, 0.040, length(here.p.xz));`, 'heap');
    const depth = this.#depth = new MeshDepthMaterial();
    depth.customProgramCacheKey = () => 'heap';
    depth.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = patch(patch(shader.vertexShader, 'common', `#include <common>\n${VARYINGS}\n${TURNED_GLSL}\n${HEAP_GLSL}`), 'begin_vertex',
        'Heap here = heapPoint(position.xy, int(position.z + 0.5)); vGrain = here.uv; vRim = here.rim; vLevel = here.level; vKind = position.z; vCrumble = uArm[int(position.z + 0.5)].z; vCover = here.cover; vLift = here.lift; vWet = 0.0; vec3 transformed = here.p;');
      shader.fragmentShader = patch(patch(shader.fragmentShader, 'common', `#include <common>\n${VARYINGS}\nuniform sampler2D uGrain;\n${GATE_GLSL}\n${CRUMBLE_GLSL}\n${WORN_GLSL}`), 'map_fragment', /* glsl */ `
        if (scattered(vRim, vLevel, vGrain, vCrumble) || (vKind < 1.5 && worn(vCover, vGrain))) discard;
        // Seen from above, the shadow of flour in the air lands far away as a stain. The blur turns this dither into a fade.
        if (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))) < smoothstep(0.002, 0.03, vLift)) discard;`);
    };
    this.flour = new Mesh(createDiscs('flour', quality), material);
    this.pinches = new Mesh(createDiscs('pinch', quality), material);
    for (const mesh of [this.flour, this.pinches]) {
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.customDepthMaterial = depth;
    }
    this.flour.name = 'ingredients-flour';
    this.pinches.name = 'ingredients-pinches';
  }

  setQuality(quality: Quality): void {
    this.flour.geometry.dispose();
    this.pinches.geometry.dispose();
    this.flour.geometry = createDiscs('flour', quality);
    this.pinches.geometry = createDiscs('pinch', quality);
  }

  dispose(): void {
    this.flour.geometry.dispose();
    this.pinches.geometry.dispose();
    this.flour.material.dispose();
    this.#depth.dispose();
  }
}

/** 0.5 g of fresh yeast, about 8 mm: a crumb broken off a block, with two flat faces left. */
function createCrumb(): BufferGeometry {
  const around = 26, tall = 14;
  const position: number[] = [], index: number[] = [];
  const cuts = [[0.1, 1, 0.12, 0.62], [-0.92, 0.2, 0.35, 0.72], [0.55, 0.25, 0.8, 0.76], [0.8, 0.35, -0.5, 0.8], [-0.3, 0.5, -0.8, 0.78], [-0.5, 0.75, 0.45, 0.82]] as const;
  for (let j = 0; j <= tall; j++) for (let i = 0; i < around; i++) {
    const a = (i / around) * Math.PI * 2, b = (j / tall) * Math.PI;
    const n = new Vector3(Math.cos(a) * Math.sin(b), Math.sin(a) * Math.sin(b), Math.cos(b));
    let r = 1.0;
    for (const [x, y, z, d] of cuts) {
      const facing = (n.x * x + n.y * y + n.z * z) / Math.hypot(x, y, z);
      if (facing > 0) r = Math.min(r, d / facing);
    }
    // Torn, granular break.
    r += 0.06 * Math.sin(n.x * 9 + n.y * 7) * Math.sin(n.z * 11 + 1) + 0.035 * Math.sin(n.x * 23 + n.z * 19) * Math.sin(n.y * 21 + 2);
    n.multiplyScalar(r);
    position.push(n.x * 0.0049, Math.max(n.y * 0.0043 + 0.0029, 0), n.z * 0.0045);
    if (j === tall) continue;
    const next = (i + 1) % around, p = j * around + i, q = j * around + next;
    index.push(p, p + around, q, q, p + around, q + around);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

export function createYeast(uniforms: PowderUniforms): Mesh<BufferGeometry, MeshStandardMaterial> {
  const material = powderMaterial(uniforms, '', /* glsl */ `
    vec3 objectNormal = normal;
    vec3 powderPosition = position;
    vGrain = position.xz * 0.9 + position.y * vec2(0.8, -0.6); vRim = 1.0; vLevel = position.y * 3.0; vKind = 4.0; vCrumble = 0.0; vCover = 2.0; vLift = 0.0; vWet = 0.0;`, 'yeast');
  const mesh = new Mesh(createCrumb(), material);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.name = 'ingredients-yeast';
  return mesh;
}
