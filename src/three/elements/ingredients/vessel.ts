import { CylinderGeometry, Color, Mesh, MeshStandardMaterial, Vector2, Vector3 } from 'three';
import { patch } from './glsl';

/** Metres. The water line gives 330 ml. */
export const VESSEL = { outer: 0.0452, inner: 0.0418, base: 0.0095, height: 0.09, full: 0.0697 } as const;

/**
 * Low plain glass. The canvas is transparent, so three.js cannot refract what lies behind. Instead each pixel follows
 * its ray through the glass and the water: where it leaves towards the floor or the backdrop the page shows through,
 * and where it is bent back to the room it shows the studio. That is what draws the dark and bright rims.
 */
const TRACE = /* glsl */ `
varying vec3 vWorld;
uniform vec3 uOrigin, uBack, uShade, uRoom, uMist, uRim; uniform float uWater, uShadeAlpha; uniform vec2 uTiltWater; uniform int uBounces, uRays;
const float RO = ${VESSEL.outer}, RI = ${VESSEL.inner}, YB = ${VESSEL.base}, YH = ${VESSEL.height};
float medium(vec3 p) {
  float r = length(p.xz);
  if (r > RO || p.y < 0.0 || p.y > YH) return 1.0;
  if (r < RI && p.y > YB) return p.y < uWater ? 1.333 : 1.0;
  return 1.5;
}
void nearer(float t, inout float best, int id, inout int hit) { if (t > 1e-5 && t < best) { best = t; hit = id; } }
void tube(vec3 p, vec3 d, float radius, inout float best, int id, inout int hit) {
  float a = dot(d.xz, d.xz), b = dot(p.xz, d.xz), c = dot(p.xz, p.xz) - radius * radius, k = b * b - a * c;
  if (k <= 0.0 || a < 1e-9) return;
  k = sqrt(k);
  float t0 = (-b - k) / a, t1 = (-b + k) / a, low = id == 1 ? 0.0 : YB;
  float y0 = p.y + d.y * t0, y1 = p.y + d.y * t1;
  if (y0 > low && y0 < YH) nearer(t0, best, id, hit);
  if (y1 > low && y1 < YH) nearer(t1, best, id, hit);
}
// Only where the plane is a real surface, so no step of the walk is wasted.
void slab(vec3 p, vec3 d, float y, float from, float to, inout float best, int id, inout int hit) {
  float t = (y - p.y) / d.y;
  vec2 q = p.xz + d.xz * t;
  float r2 = dot(q, q);
  if (r2 < to * to && r2 >= from * from) nearer(t, best, id, hit);
}
vec3 studio(vec3 d, float rough) { return textureLod(envMap, envMapRotation * d, roughnessToMip(rough)).rgb * envMapIntensity; }
vec3 lamp(vec3 d) {
  #if NUM_DIR_LIGHTS > 0
    vec3 l = transformDirectionByInverseViewMatrix(directionalLights[0].direction, viewMatrix);
    return directionalLights[0].color * (pow(max(dot(d, l), 0.0), 900.0) * 9.0 + pow(max(dot(d, l), 0.0), 60.0) * 0.12);
  #else
    return vec3(0.0);
  #endif
}
vec4 look(vec3 eye, vec3 d) {
  vec3 p = eye - uOrigin;
  vec3 light = vec3(0.0), through = vec3(1.0);
  float dark = 0.0, turns = 0.0;
  for (int i = 0; i < uBounces; i++) {
    float t = 9.0; int hit = 0;
    tube(p, d, RO, t, 1, hit);
    tube(p, d, RI, t, 2, hit);
    if (abs(d.y) > 1e-5) {
      slab(p, d, 0.0, 0.0, RO, t, 3, hit);
      slab(p, d, YB, 0.0, RI, t, 4, hit);
      slab(p, d, YH, RI, RO, t, 5, hit);
      if (uWater > YB + 1e-4) slab(p, d, uWater, 0.0, RI, t, 6, hit);
    }
    if (hit == 0) break;
    float n1 = medium(p + d * (t - 2e-5)), n2 = medium(p + d * (t + 2e-5));
    vec3 q = p + d * t;
    if (n1 > 1.2 && n1 < 1.4) light += through * uMist * (1.0 - exp(-t * 22.0));
    // Water swallows red first; glass is faintly green when seen edge on.
    if (n1 > 1.4) through *= exp(-t * vec3(1.5, 0.45, 0.8)); else if (n1 > 1.2) through *= exp(-t * vec3(1.5, 0.45, 0.25));
    if (max(through.r, max(through.g, through.b)) < 0.02) break;
    p = q;
    if (n1 == n2) { p += d * 2e-5; continue; }
    float r = length(q.xz);
    vec3 radial = vec3(q.x, 0.0, q.z) / max(r, 1e-5);
    vec3 n = hit < 3 ? radial : vec3(0.0, 1.0, 0.0);
    // Fire-polished lip and rounded foot.
    float lip = smoothstep(YH - 0.0017, YH, q.y), foot = smoothstep(0.004, 0.0, q.y);
    if (hit == 1) n = normalize(n + vec3(0.0, 1.6 * lip * lip - 1.2 * foot * foot, 0.0));
    if (hit == 2) n = normalize(n + vec3(0.0, -1.6 * lip * lip + 1.1 * smoothstep(YB + 0.005, YB, q.y), 0.0));
    if (hit == 5) n = normalize(n + radial * (r - 0.5 * (RO + RI)) / (RO - RI) * 2.4);
    if (hit == 4) n = normalize(n - radial * 0.8 * smoothstep(RI - 0.006, RI, r) + vec3(sin(q.x * 160.0), 0.0, cos(q.z * 140.0)) * 0.012);
    // One clean line where the water meets the wall.
    if (hit == 2 && uWater > YB + 0.004) light += through * (uRim * 0.9 + uRoom * 0.4) * smoothstep(0.0011, 0.0003, abs(q.y - uWater));
    // The water climbs the wall.
    if (hit == 6) n = normalize(vec3(uTiltWater.x, 1.0, uTiltWater.y) - radial * 1.5 * exp((r - RI) / 0.0016) + 0.006 * vec3(sin(q.z * 190.0 + q.x * 70.0), 0.0, sin(q.x * 170.0)));
    if (dot(n, d) > 0.0) n = -n;
    float c = -dot(n, d), f0 = (n1 - n2) / (n1 + n2); f0 *= f0;
    vec3 bent = refract(d, n, n1 / n2);
    if (dot(bent, bent) < 0.5) {
      d = reflect(d, n);
      // Trapped light: after two turns it is a blur, or the band at the water line breaks into teeth and steps.
      float haze = turns < 1.5 ? 0.1 : 0.88; turns += 1.0;
      light += through * haze * max(studio(vec3(d.x, abs(d.y), abs(d.z)), 0.42), uRoom);
      through *= 1.0 - haze;
      p -= n * -2e-5;
      continue;
    }
    float f = f0 + (1.0 - f0) * pow(1.0 - abs(n1 > n2 ? dot(bent, n) : c), 5.0);
    vec3 mirror = reflect(d, n);
    // Only the first skin sends its reflection straight to the room.
    if (n1 < 1.1) { light += through * (f * (studio(mirror, 0.10) + lamp(mirror)) + uRim * pow(1.0 - c, 3.0) * 1.6); }
    else light += through * f * 0.35 * studio(vec3(mirror.x, abs(mirror.y), mirror.z), 0.25);
    through *= 1.0 - f;
    d = normalize(bent);
    p += d * 2e-5;
  }
  if (medium(p) > 1.1) through *= 0.8;
  // Rays bent up or back to the camera see the darker room, not the backdrop. Both fade into each other, or the foot shows a step.
  float room = max(smoothstep(-0.15, 0.35, d.z), smoothstep(0.35, 0.8, d.y)) * smoothstep(-0.45, 0.10, d.y);
  if (room > 0.0) {
    light += through * room * max(studio(d, 0.34), uRoom);
    through *= 1.0 - room;
  }
  if (d.y < -0.02) {
    // Floor. Its shade under the glass is squeezed and doubled by the bent rays.
    vec2 q = p.xz + d.xz * (max(p.y, 0.0) / -d.y);
    dark = 0.2 * exp(-pow(max(length(q) - RO * 0.86, 0.0) / 0.011, 2.0));
  }
  through *= 1.0 - dark * uShadeAlpha;
  light += uShade * dark * uShadeAlpha * through * 0.4;
  float least = min(through.r, min(through.g, through.b));
  // What is left of the page behind, tinted: the canvas only blends one alpha for the three channels.
  light += uBack * (through - least);
  return vec4(light, 1.0 - least);
}
`;

export class Vessel {
  readonly mesh: Mesh<CylinderGeometry, MeshStandardMaterial>;
  readonly uniforms = {
    uOrigin: { value: new Vector3() },
    uWater: { value: VESSEL.full as number },
    uTiltWater: { value: new Vector2() },
    uBack: { value: new Color() },
    uShade: { value: new Color() },
    /** Least light a wall of glass picks up from the room, and what the water itself gives back. Without them the dark theme is a hole. */
    uRoom: { value: new Color() },
    uMist: { value: new Color() },
    uRim: { value: new Color() },
    uShadeAlpha: { value: 1 },
    /** A uniform, or Direct3D unrolls the loop and compiles for a second. */
    uBounces: { value: 8 },
    uRays: { value: 3 },
  };

  constructor(shade: Color) {
    this.uniforms.uShade.value = shade;
    const material = new MeshStandardMaterial({ roughness: 0.05, transparent: true, depthWrite: false, premultipliedAlpha: true });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = patch(patch(shader.vertexShader, 'common', '#include <common>\nvarying vec3 vWorld;'), 'project_vertex', '#include <project_vertex>\nvWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      const fragment = patch(shader.fragmentShader, 'lights_physical_pars_fragment', `#include <lights_physical_pars_fragment>\n${TRACE}`);
      shader.fragmentShader = patch(fragment, 'opaque_fragment', /* glsl */ `
        vec3 way = normalize(vWorld - cameraPosition);
        // The traced edges fall inside a triangle, where the browser does not antialias: several rays per pixel.
        // One is enough where its neighbours agree.
        vec3 sx = dFdx(way), sy = dFdy(way);
        vec4 seen = look(cameraPosition, way);
        seen.rgb = min(seen.rgb, vec3(1.6));
        vec4 gap = fwidth(seen);
        if (max(max(gap.r, gap.g), max(gap.b, gap.a)) > 0.035) {
          for (int i = 1; i < uRays; i++) {
            vec2 o = i == 1 ? vec2(0.125, 0.375) : i == 2 ? vec2(0.375, -0.25) : vec2(-0.375, -0.125);
            vec4 ray = look(cameraPosition, normalize(way + sx * o.x + sy * o.y));
            seen += vec4(min(ray.rgb, vec3(1.6)), ray.a);
          }
          seen /= float(uRays);
        }
        gl_FragColor = vec4(seen.rgb / max(seen.a, 0.02), max(seen.a, 0.02));`);
    };
    material.customProgramCacheKey = () => 'vessel';
    const { outer, height } = VESSEL;
    this.mesh = new Mesh(new CylinderGeometry(outer, outer, height, 96, 1).translate(0, height / 2, 0), material);
    this.mesh.renderOrder = 3;
    this.mesh.name = 'ingredients-glass';
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

