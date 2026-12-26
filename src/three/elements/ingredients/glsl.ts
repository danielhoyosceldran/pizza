import type { WebGLProgramParametersWithUniforms } from 'three';

/** Replaces a shader chunk, or fails loudly if a new three.js renamed it. */
export function patch(source: string, chunk: string, code: string): string {
  const include = `#include <${chunk}>`;
  if (!source.includes(include)) throw new Error(`Three.js changed: ${chunk} is missing`);
  return source.replace(include, code);
}

export type Shader = WebGLProgramParametersWithUniforms;

/** Bends the normal by a slope measured along uv. Needs no tangents. */
export const TILT_GLSL = /* glsl */ `
vec3 tilt(vec3 n, vec2 uv, vec2 slope) {
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
  vec2 s0 = dFdx(uv), s1 = dFdy(uv);
  vec3 a = cross(q1, n), b = cross(n, q0);
  vec3 t = a * s0.x + b * s1.x, u = a * s0.y + b * s1.y;
  float d = max(dot(t, t), dot(u, u));
  float k = d > 0.0 ? inversesqrt(d) : 0.0;
  return normalize(n - (t * slope.x + u * slope.y) * k);
}
`;

/** Light that enters a powder or a sheet and comes out elsewhere: softer terminator, warm on the way through. */
export const SOFT_LIGHT_GLSL = /* glsl */ `
float softWrap = 0.0, softThrough = 0.0;
void RE_Direct_Soft(const in IncidentLight light, const in vec3 position, const in vec3 normal, const in vec3 viewDir, const in vec3 coatNormal, const in PhysicalMaterial material, inout ReflectedLight reflected) {
  RE_Direct_Physical(light, position, normal, viewDir, coatNormal, material, reflected);
  float facing = dot(normal, light.direction);
  float wrap = max((facing + softWrap) / (1.0 + softWrap), 0.0);
  vec3 bleed = vec3(1.0, 0.86, 0.72) * max(wrap * wrap - max(facing, 0.0), 0.0);
  bleed += vec3(1.0, 0.72, 0.46) * max(-facing, 0.0) * softThrough;
  reflected.directDiffuse += light.color * bleed * material.diffuseColor * RECIPROCAL_PI;
}
#undef RE_Direct
#define RE_Direct RE_Direct_Soft
`;

/** Shared with the loose grains, so they run along the same curve as the flour they come from. */
export const SPIRAL_GLSL = /* glsl */ `
float spiralFar(vec2 m, vec4 place, vec4 arm) { return max(place.w - arm.y * m.x, 0.006) - m.y; }
vec2 spiral(vec2 m, vec4 place, float far) { float turn = place.z + m.x / max(place.w, 0.01); return vec2(cos(turn), sin(turn)) * far; }
// The head, near the centre, climbs first; the tail is still on the floor.
float sweepLift(float u, float p) { float lag = clamp(0.5 - 0.5 * u, 0.0, 1.0); return 0.118 * smoothstep(0.13 + 0.14 * lag, 0.36 + 0.10 * lag, p); }
`;
