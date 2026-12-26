import { MeshDepthMaterial, MeshStandardMaterial, Vector2, Vector4, type DataTexture } from 'three';
import { HALF } from './fields';
import { CUT } from './layout';

/** What every topping needs to know: where the surface under it is and how cooked everything is. Shared by reference. */
export function createToppingUniforms() {
  const map = (): { value: DataTexture | null } => ({ value: null });
  return {
    uBase: map(), uSauceMap: map(), uCheeseMap: map(), uMarks: map(), uRim: map(), uRing: map(), uCrumb: map(), uGrain: map(),
    /** 0..1 rim puffed. */
    uInflate: { value: 0 },
    /** Height in metres of the sauce waiting in the middle, and how far the spoon has spread it, 0..1.15. */
    uMound: { value: 0 },
    uSauce: { value: 0 },
    /** 0..1 how much water the sauce has lost. */
    uDry: { value: 0 },
    /** 0..1.05 along the thread of oil, and how much of it is still on top. */
    uOil: { value: 0 },
    uOilLeft: { value: 1 },
    /** 0..1.05 along the last thread of oil, over everything. */
    uPour: { value: 0 },
    /** 0..1 cheese melted, browned and still bubbling. */
    uMelt: { value: 0 },
    uBrown: { value: 0 },
    uBoil: { value: 0 },
    /** Landing progress: pepperoni in x, basil in y. */
    uLanded: { value: new Vector2() },
    /** Under the grill the light is so strong that pale food would burn out: its colours step back. */
    uShade: { value: 1 },
    /** How far each cut has come: from beyond the rim down to 0 at the centre, metres. */
    uCutAt: { value: new Vector2(1, 1) },
    /** The slice: x, z, height and turn it has made. uApart is 0 until it leaves. */
    uSlice: { value: new Vector4(0, 0, 0, 0) },
    uApart: { value: 0 },
    /** 0..1 how much the scissors press the rim down at each cut. */
    uSquash: { value: new Vector2() },
    /** 0..1 fat the pepperoni has let go. */
    uFat: { value: 0 },
    /** Sauce, times the usual amount. */
    uThin: { value: 1 },
    /** 0..1 the oil on top is chilli oil. */
    uSpice: { value: 0 },
    /** 1 while an idea changes: toppings come down from close by, not from beyond the frame. */
    uNear: { value: 0 },
    /** Which cheese lies where: r blue, g yellow. b pesto and a cream of burrata, which go on after the oven. */
    uKinds: map(),
    /** 0..1 pesto and cream spooned over the baked pizza. */
    uFresh: { value: 0 },
  };
}
export type ToppingUniforms = ReturnType<typeof createToppingUniforms>;

/** Radians between both threads of oil. */
export const POUR_TURN = 2.3;
const f = (x: number): string => x.toFixed(6);
const MIDDLE = (CUT[0] + CUT[1]) / 2;
/** The slice and its edges. at: metres on the whole disc. */
export const CUT_GLSL = /* glsl */ `
uniform vec2 uCutAt; uniform vec4 uSlice; uniform float uApart;
const vec4 CUTS = vec4(${[Math.cos(CUT[0]), Math.sin(CUT[0]), Math.cos(CUT[1]), Math.sin(CUT[1])].map(f).join(', ')});
bool inSlice(vec2 at) { return CUTS.x * at.y - CUTS.y * at.x > 0.0 && CUTS.z * at.y - CUTS.w * at.x < 0.0; }
vec2 turnSlice(vec2 v) { float c = cos(uSlice.w), s = sin(uSlice.w); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
vec3 moved(vec3 p, float side) {
  if (side < 0.5) return p;
  const vec2 pivot = vec2(${f(Math.cos(MIDDLE) * 0.1)}, ${f(Math.sin(MIDDLE) * 0.1)});
  p.xz = turnSlice(p.xz - pivot) + pivot + uSlice.xy;
  p.y += uSlice.z;
  return p;
}
/** The dark line the scissors leave before anything moves. */
float cutLine(vec2 at) {
  vec2 along = vec2(dot(CUTS.xy, at), dot(CUTS.zw, at)), off = abs(vec2(CUTS.x * at.y - CUTS.y * at.x, CUTS.z * at.y - CUTS.w * at.x));
  vec2 line = (1.0 - smoothstep(0.0002, 0.0008, off)) * smoothstep(-0.0006, 0.0006, along - uCutAt);
  return max(line.x, line.y) * (1.0 - uApart);
}
`;

const UNIFORMS = /* glsl */ `
${CUT_GLSL}
uniform sampler2D uBase, uSauceMap, uCheeseMap, uMarks, uGrain, uKinds;
uniform float uInflate, uMound, uSauce, uDry, uOil, uOilLeft, uPour, uMelt, uBrown, uBoil, uFat, uThin, uSpice, uNear, uFresh;
uniform vec2 uLanded;
vec2 mapUv(vec2 at) { return at / ${(HALF * 2).toFixed(3)} + 0.5; }
float baseAt(vec2 at) { vec2 h = texture2D(uBase, mapUv(at)).rg; return mix(h.r, h.g, uInflate); }
/** Metres of sauce. */
float sauceAt(vec2 at, vec4 f) {
  float there = smoothstep(f.g, f.g + 0.13, uSauce), front = (uSauce - f.g - 0.05) / 0.05;
  float bank = 0.0022 * exp(-front * front) * step(0.06, f.r) * step(uSauce, 1.12);
  return (f.r * 0.001 * there * (1.0 - 0.32 * uDry) + bank) * uThin + uMound * exp(-dot(at, at) / 0.00052);
}
/** The last thread of oil, millimetres. The first one's drawing, turned. */
float pourAt(vec2 at) {
  vec4 f = texture2D(uSauceMap, mapUv(vec2(${Math.cos(POUR_TURN).toFixed(6)} * at.x - ${Math.sin(POUR_TURN).toFixed(6)} * at.y, ${Math.sin(POUR_TURN).toFixed(6)} * at.x + ${Math.cos(POUR_TURN).toFixed(6)} * at.y)));
  return f.b * smoothstep(f.a - 0.012, f.a + 0.004, uPour) * step(0.0001, uPour);
}
/** Metres of melted cheese. Its edge walks outwards while its middle sinks. */
float meltOf(vec4 c) { return clamp(uMelt * 1.45 - c.g * 0.45, 0.0, 1.0); }
float cheeseAt(vec4 c, float wander) {
  float m = meltOf(c);
  if (m <= 0.0) return 0.0;
  // Tongues and bays grow as it runs: a clear skirt first, while the middle is still a lump.
  float d = c.r + (1.2 + 5.6 * m) * wander;
  float reach = mix(-2.0, 7.2, sqrt(m)), in0 = clamp((reach - d) / mix(3.0, 7.5, m), 0.0, 1.0);
  float body = mix(1.2, 2.3, smoothstep(0.1, 0.7, m)) * smoothstep(0.0, 0.12, m);
  // Thicker where the piece was.
  body += 1.5 * smoothstep(0.0, -9.0, c.r) * m;
  float edge = in0 * (0.35 + 0.65 * in0 * (2.0 - in0));
  return 0.001 * (body * edge + c.b * in0 * 1.5 * uBoil);
}
`;

/** GLSL for vertex stages: float surfaceAt(vec2 xz) is the height in metres of whatever lies there. */
export const SURFACE_VERTEX = /* glsl */ `
${UNIFORMS}
float surfaceAt(vec2 at) {
  vec2 uv = mapUv(at);
  return baseAt(at) + sauceAt(at, texture2D(uSauceMap, uv)) + cheeseAt(texture2D(uCheeseMap, uv), texture2D(uBase, uv).a);
}
`;
export const SURFACE_FRAGMENT = UNIFORMS;

/**
 * Lit food: standard PBR plus light that wanders under the surface. `colour` runs before the lights and may set
 * diffuseColor, foodRough, foodSoft (0..1 light goes through), foodGlow (its colour), foodAo and foodShine.
 */
const FOOD_PARS = /* glsl */ `
uniform float uShade;
float foodRough = 0.5, foodSoft = 0.2, foodAo = 1.0, foodShine = 0.04;
vec3 foodGlow = vec3(1.0, 0.6, 0.4);
void RE_Direct_Food(const in IncidentLight light, const in vec3 position, const in vec3 normal, const in vec3 viewDir, const in vec3 coatNormal, const in PhysicalMaterial material, inout ReflectedLight reflected) {
  RE_Direct_Physical(light, position, normal, viewDir, coatNormal, material, reflected);
  float facing = dot(normal, light.direction), wrap = max((facing + 0.5) / 1.5, 0.0);
  reflected.directDiffuse += light.color * foodGlow * max(wrap * wrap - max(facing, 0.0), 0.0) * foodSoft * material.diffuseColor * RECIPROCAL_PI;
}
#undef RE_Direct
#define RE_Direct RE_Direct_Food
// h: relief here, one pixel to the right and one pixel up.
vec3 bumped(vec3 n, vec3 h, float side) {
  vec3 p = -vViewPosition, sx = dFdx(p), sy = dFdy(p), r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1) * side;
  return normalize(abs(det) * n - sign(det) * ((h.y - h.x) * r1 + (h.z - h.x) * r2));
}
`;

export interface Food {
  key: string;
  uniforms: Record<string, { value: unknown }>;
  /** Vertex declarations with a function `vec3 shape(vec3 q)` from the grid to metres. */
  shape: string;
  /** Extra vertex statements, after `transformed` and `objectNormal`. */
  after?: string;
  /** Declarations shared by both stages, such as varyings. */
  varyings: string;
  pars?: string;
  colour: string;
  /** Replaces the normal: statements that set `normal` in view space. */
  normal?: string;
  transparent?: boolean;
  /** Fragment test that drops what belongs to the other side of a cut. */
  drop?: string;
}

const swap = (source: string, chunk: string, code: string): string => {
  if (!source.includes(chunk)) throw new Error(`Three.js changed: ${chunk} is missing`);
  return source.replace(chunk, code);
};

export function createFood(food: Food): { skin: MeshStandardMaterial; depth: MeshDepthMaterial } {
  const skin = new MeshStandardMaterial({ transparent: food.transparent ?? false, depthWrite: !food.transparent });
  if (food.transparent) {
    skin.polygonOffset = true;
    skin.polygonOffsetFactor = -2;
    skin.polygonOffsetUnits = -4;
  }
  skin.customProgramCacheKey = () => `pizza-${food.key}`;
  skin.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, food.uniforms);
    let vertex = swap(shader.vertexShader, '#include <common>', `#include <common>\n${food.varyings}\n${food.shape}`);
    vertex = swap(vertex, '#include <beginnormal_vertex>', /* glsl */ `
      vec3 near[3];
      // Counts down so that the point itself is evaluated last and leaves its varyings.
      for (int k = 0; k < uTaps; k++) {
        int i = 2 - k;
        near[i] = shape(position + vec3(i == 1 ? 0.012 : 0.0, i == 2 ? 0.012 : 0.0, 0.0));
      }
      vec3 objectNormal = cross(near[1] - near[0], near[2] - near[0]);
      objectNormal = length(objectNormal) > 1e-14 ? normalize(objectNormal) : vec3(0.0, 1.0, 0.0);`);
    shader.vertexShader = swap(vertex, '#include <begin_vertex>', `vec3 transformed = near[0];\n${food.after ?? ''}`);
    let fragment = swap(shader.fragmentShader, '#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${food.varyings}\n${FOOD_PARS}\n${food.drop ? CUT_GLSL : ''}\n${food.pars ?? ''}`);
    fragment = swap(fragment, '#include <color_fragment>', `${food.drop ?? ''}\n${food.colour}\ndiffuseColor.rgb *= uShade;`);
    fragment = swap(fragment, '#include <roughnessmap_fragment>', 'float roughnessFactor = foodRough;');
    fragment = swap(fragment, '#include <normal_fragment_maps>', food.normal ?? '');
    fragment = swap(fragment, '#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor = material.specularColorBlended = vec3(foodShine);\n// Rough and dry things do not turn white at a low angle.\nmaterial.specularF90 = clamp(foodShine * 18.0, 0.0, 1.0);');
    shader.fragmentShader = swap(fragment, '#include <aomap_fragment>', /* glsl */ `
      reflectedLight.indirectDiffuse *= foodAo;
      reflectedLight.indirectSpecular *= foodAo;
      reflectedLight.directDiffuse *= mix(1.0, foodAo, 0.6);
      reflectedLight.directSpecular *= foodAo;
      #if NUM_DIR_LIGHTS > 0
        reflectedLight.indirectDiffuse += directionalLights[0].color * material.diffuseColor * foodGlow * RECIPROCAL_PI * 0.16 * foodSoft * foodAo;
      #endif`);
  };
  const depth = new MeshDepthMaterial({ polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 2 });
  depth.customProgramCacheKey = () => `pizza-${food.key}`;
  depth.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, food.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n#define FOOD_DEPTH\n${food.varyings}\n${food.shape}`)
      .replace('#include <begin_vertex>', 'vec3 transformed = shape(position);');
    if (food.drop) shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${food.varyings}\n${CUT_GLSL}`).replace('void main() {', `void main() {\n${food.drop}`);
  };
  return { skin, depth };
}
/** A uniform, so that Direct3D does not unroll the loop. */
export const TAPS = { uTaps: { value: 3 } };
