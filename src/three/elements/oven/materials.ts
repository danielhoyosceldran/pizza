import { AddEquation, BackSide, Color, CustomBlending, NoBlending, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector2, ZeroFactor, type Texture } from 'three';
import { CAVITY, ENAMEL_GLSL } from '../../shared/enamel';
import type { SharedUniforms } from '../../types';
import type { OvenLight } from './light';
import { FLOOR } from './light';
import { GRILL_Y, TRAY } from './shape';

/** One set of values for every surface of the oven. */
export interface OvenUniforms {
  [name: string]: { value: unknown };
  uTime: { value: number };
  /** 0..1 temperature of the grill and of the lower element. */
  uHeat: { value: Vector2 };
  /** Light they give, linear RGB. */
  uGrill: { value: Color };
  uLower: { value: Color };
  /** Even light with no source: the night sky, or the pale start of the light theme. */
  uAmbient: { value: Color };
  /** Light that comes in through the mouth. */
  uRoom: { value: Color };
  /** Extra light of the specks alone, while they play the stars. */
  uStar: { value: number };
  uEnamel: { value: Color };
  uSpeck: { value: Color };
  uSpeckWarm: { value: Color };
  uTray: { value: Color };
  /** x: opacity, y: how far the disappearance has eaten in from the back, 0..1. */
  uFade: { value: Vector2 };
  uTrayFade: { value: number };
  /** Depth of the oven behind its resting place, and 0..1 share of the tray outside. */
  uShift: { value: number };
  uLift: { value: number };
  /** How far the tray has gone from its place in the world, along z. It rises with the oven. */
  uSlide: { value: number };
  uOut: { value: number };
  /** Pixels of heat haze, in clip units. */
  uHaze: { value: number };
  /** The coil as reflections show it. */
  uMirror: { value: Color };
  /** x: 1 = white enamel, y: 1 = before anything glows. */
  uPale: { value: Vector2 };
  /** Scratches and heat stains of the tray, 0..1. */
  uUsed: { value: number };
  uTrayShine: { value: number };
  uHalo: { value: number };
  /** Extra light on the enamel, which in the dark theme swallows most of it. */
  uKick: { value: number };
  /** 1 = the oven under the tray gives way to the plain page, where phones show the text. */
  uClear: { value: number };
  /** Strength of the steam. */
  uSteam: { value: number };
}

export function createUniforms(shared: SharedUniforms): OvenUniforms {
  return {
    uTime: shared.uTime,
    uHeat: { value: new Vector2() }, uGrill: { value: new Color() }, uLower: { value: new Color() },
    uAmbient: { value: new Color() }, uRoom: { value: new Color() }, uStar: { value: 0 },
    uEnamel: { value: new Color() }, uSpeck: { value: new Color() }, uSpeckWarm: { value: new Color() }, uTray: { value: new Color() },
    uFade: { value: new Vector2(1, 0) }, uTrayFade: { value: 1 }, uShift: { value: 0 }, uLift: { value: 0 }, uSlide: { value: 0 }, uOut: { value: 0 }, uHaze: { value: 0 }, uMirror: { value: new Color() }, uPale: { value: new Vector2() }, uUsed: { value: 0 }, uTrayShine: { value: 0.16 }, uHalo: { value: 0.5 }, uClear: { value: 0 }, uKick: { value: 1 }, uSteam: { value: 0 },
    uWallMap: { value: null }, uBounceMap: { value: null }, uDeckMap: { value: null }, uGlowMap: { value: null }, uWear: { value: null },
  };
}

export function setMaps(uniforms: OvenUniforms, light: OvenLight, wear: Texture): void {
  uniforms['uWallMap']!.value = light.wall;
  uniforms['uBounceMap']!.value = light.bounce;
  uniforms['uDeckMap']!.value = light.deck;
  uniforms['uGlowMap']!.value = light.glow;
  uniforms['uWear']!.value = wear;
}

const f = (x: number): string => x.toFixed(5);

/** Hot air bends what is behind it. Everything moves by the same field, so nothing comes apart. */
const HAZE = /* glsl */ `
uniform float uTime, uHaze, uShift, uLift, uSlide;
vec4 haze(vec4 clip, float z) {
  vec2 s = clip.xy / max(clip.w, 0.02);
  float t = uTime * 2.1;
  float rise = sin(s.x * 13.0 + 2.1 * sin(s.y * 5.0 - t) + 0.7) * 0.6 + sin(s.y * 21.0 - t * 2.3 + 3.0 * sin(s.x * 7.0)) * 0.4;
  float still = smoothstep(${f(CAVITY.front)}, ${f(CAVITY.front - 0.08)}, z);
  clip.xy += vec2(rise, 0.35 * rise) * uHaze * still * clip.w;
  return clip;
}
`;

const VERTEX = /* glsl */ `
${HAZE}
varying vec3 vAt; varying vec3 vN; varying vec3 vEye;
#ifdef WALL
varying vec2 vMap;
#endif
#ifdef FITTINGS
attribute vec3 aData; attribute vec2 aLight; varying vec3 vData; varying vec2 vLight;
#endif
void main() {
  // Everything is worked out in the space of the oven. Only the tray stays behind when the oven moves.
  vAt = position;
  #ifdef DECK
  vAt.z += uSlide - uShift;
  #endif
  vN = normal;
  vEye = cameraPosition - vec3(0.0, uLift, uShift);
  #ifdef WALL
  vMap = uv;
  #endif
  #ifdef FITTINGS
  vData = aData; vLight = aLight;
  #endif
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #ifndef DECK
  gl_Position = haze(gl_Position, position.z);
  #endif
}
`;

const COMMON = /* glsl */ `
uniform vec2 uHeat, uFade;
uniform vec3 uGrill, uLower, uAmbient, uRoom, uEnamel, uSpeck, uSpeckWarm, uTray;
uniform float uKick, uClear, uHalo, uTrayShine, uUsed;
uniform vec3 uMirror;
uniform vec2 uPale;
uniform float uTime, uStar, uShift, uSlide, uOut, uTrayFade;
uniform sampler2D uWallMap, uBounceMap, uDeckMap, uGlowMap, uWear;
varying vec3 vAt; varying vec3 vN; varying vec3 vEye;

vec4 glowAt(vec2 xz) { return texture2D(uGlowMap, vec2(xz.x / ${f(CAVITY.halfWidth * 2)} + 0.5, (xz.y + 0.2) / 0.4)); }

/** Steel has to stay grey in the red room of the dark theme, or it passes for wood. */
vec3 steel() { return mix(vec3(1.0), vec3(1.0, 2.4, 4.0), uUsed * (1.0 - uPale.x)); }

/** What a ray sees: the glowing grill, blurred by distance, or the walls it lights. */
vec3 reflected(vec3 p, vec3 r, float rough) {
  vec3 seen = vec3(0.0);
  float t = (${f(GRILL_Y)} - p.y) / (abs(r.y) < 1e-4 ? 1e-4 : r.y);
  bool under = p.y < -0.004 && r.y > 0.0;
  if (under) {
    vec3 q = p - r * (p.y / r.y);
    under = abs(q.x) < ${f(TRAY.halfWidth)} && abs(q.z + uShift - uSlide) < ${f(TRAY.halfDepth)};
  }
  vec3 wall = vec3(${f(CAVITY.halfWidth)}, r.y > 0.0 ? ${f(CAVITY.top)} : ${f(-CAVITY.bottom)}, 0.2);
  vec3 to = (sign(r) * wall - p) / (sign(r) * max(abs(r), vec3(1e-4)));
  float hit = min(to.x, min(to.y, to.z));
  vec3 q = p + r * hit;
  float out_ = smoothstep(0.04, 0.2, q.z);
  if (t > 0.002 && !under) {
    vec3 g = p + r * t;
    float edge = smoothstep(0.012, -0.004, max(abs(g.x) - ${f(CAVITY.halfWidth)}, abs(g.z) - 0.2));
    vec4 glow = glowAt(g.xz);
    float blur = 0.002 + t * rough;
    // Four profiles of growing width, crossfaded.
    float lod = clamp(log2(blur / 0.0032) / 1.42, 0.0, 3.0);
    vec4 w = max(vec4(0.0), 1.0 - abs(vec4(0.0, 1.0, 2.0, 3.0) - lod));
    seen += uMirror * dot(glow, w) * edge
    #ifdef WALL
      * (1.0 - 0.7 * uPale.x)
    #endif
    ;
  }
  // The far wall as the ray would find it: brighter close to the grill.
  float near = exp(-max(${f(GRILL_Y)} - q.y, 0.0) * 9.0);
  // Scratched steel blurs the walls so much that an average of the glow does.
  float spread = 0.22;
  #ifdef DECK
    if (uUsed < 0.5)
  #endif
  spread = glowAt(q.xz * 0.96).a;
  vec3 lit = uGrill * near * (0.12 + 0.5 * spread) * (under ? 0.15 : 1.0) + uLower * 0.1 * smoothstep(0.02, -0.18, q.y);
  vec3 room = uRoom;
  #ifdef DECK
    room *= steel();
  #endif
  seen += (uEnamel + 0.02) * (lit + uAmbient) * (1.0 - out_) + room * out_ * (0.45 + 1.1 * smoothstep(-0.5, 0.6, r.y - 0.7 * r.x));
  return seen;
}
float schlick(float f0, float c) { float k = 1.0 - c; return f0 + (1.0 - f0) * k * k * k * k * k; }

void finish(vec3 color, float alpha) {
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  // A grain below one step of 8 bits, against bands in the dark gradients.
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  gl_FragColor = vec4(clamp(gl_FragColor.rgb + grain / 255.0, 0.0, 1.0) * alpha, alpha);
}
float ovenAlpha(vec3 at) {
  float z = at.z;
  // The back goes first, the rim of the mouth just behind it: left alone it would be an empty rectangle.
  float rim = smoothstep(0.05, 0.2, z);
  // Only what is seen past the lower edge of the tray clears, not the wall above it.
  float along = clamp((${f(TRAY.halfDepth)} - uShift + uSlide - vEye.z) / min(at.z - vEye.z, -1e-4), 0.0, 1.0);
  return uFade.x * mix(1.0, smoothstep(-0.018, -0.006, mix(vEye.y, at.y, along)), uClear) * (1.0 - smoothstep(0.0, 0.55, uFade.y - 0.12 * rim));
}
`;

const ENAMEL = /* glsl */ `
${COMMON}
${ENAMEL_GLSL}
varying vec2 vMap;
void main() {
  vec3 n = normalize(vN), v = normalize(vEye - vAt);
  vec3 dx = dFdx(vAt), dy = dFdy(vAt);
  float px = 0.5 * (length(dx) + length(dy));
  vec3 speck = enamelSpecks(vAt, px, uPale.x > 0.5);

  // Glass runs thick and thin: slow waves that only the reflections show.
  vec3 w = vAt * 260.0;
  vec3 peel = vec3(sin(w.y + 1.7 * sin(w.z * 0.7)), sin(w.z + 1.9 * sin(w.x * 0.6)), sin(w.x + 1.6 * sin(w.y * 0.8)))
    + 0.6 * sin(vAt.yzx * 97.0 + 2.0 * sin(vAt.zxy * 61.0));
  float calm = 1.0 / (1.0 + px * px * 4.0e6);
  vec3 bent = normalize(n + peel * 0.0015 * calm);

  vec4 direct = texture2D(uWallMap, vMap), again = texture2D(uBounceMap, vMap);
  vec2 e = mix(direct.xy, direct.zw, uOut), b = mix(again.xy, again.zw, uOut);
  // Rounded corners keep less light.
  vec3 room = vec3(${f(CAVITY.halfWidth)}, 0.175, 0.0);
  vec2 wall = room.xy - abs(vec2(vAt.x, vAt.y + 0.06));
  float gapBack = vAt.z + 0.2;
  float a1 = wall.x, a2 = wall.y, a3 = gapBack;
  float smallest = min(a1, min(a2, a3)), largest = max(a1, max(a2, a3)), middle = a1 + a2 + a3 - smallest - largest;
  float outside = 1.0 - smoothstep(-0.004, -0.001, smallest);
  float corner = mix(0.58 + 0.42 * smoothstep(0.0, 0.06, middle + smallest * 0.6), 1.0, outside);
  // The tray keeps the lower half in the dark.
  float below = mix(smoothstep(-0.10, 0.012, vAt.y), 1.0, 0.25 + 0.75 * uOut);

  float baked = smoothstep(0.5, 0.95, texture2D(uWear, vAt.xy * 3.1 + vAt.z * 2.3).r + 0.35 * (1.0 - smoothstep(0.0, 0.05, middle)));
  vec3 albedo = uEnamel * mix(vec3(1.0), vec3(0.78, 0.66, 0.52), baked * 0.35);
  vec3 dot_ = mix(uSpeck, uSpeckWarm, speck.z * speck.z);
  float strength = speck.x * (0.6 + 0.4 * speck.y);
  albedo = mix(albedo, dot_, strength);

  vec3 light = (uGrill * e.x + uLower * e.y) * uKick;
  vec3 indirect = (uGrill * b.x + uLower * b.y) * uEnamel / (1.0 - 0.55 * uEnamel);
  float open = smoothstep(-0.25, 0.25, vAt.z);
  float glaze = 1.0;
  if (uPale.x > 0.5) {
    // White walls would even everything out: less bounce, and toasted where the grill hardly reaches.
    indirect *= mix(0.42, 1.0, uPale.y);
    float reach = clamp((e.x + e.y) * 2.2, 0.0, 1.0);
    albedo *= mix(vec3(0.82, 0.72, 0.64), vec3(1.0), max(uPale.y, reach));
    // Porcelain by a window: a soft pool of light, high on the left, before the oven glows.
    vec2 pool = (vAt.xy - vec2(-0.135, 0.066)) / vec2(0.075, 0.05);
    float day = exp(-dot(pool, pool) * 0.55), broad = exp(-dot(pool, pool) * 0.03);
    glaze = mix(1.0, 0.66 + 0.20 * broad + 0.30 * day, uPale.y);
    albedo *= mix(vec3(1.0), mix(vec3(0.93, 0.96, 1.0), vec3(1.0), day), uPale.y);
  }
  vec3 color = albedo * (light + indirect * mix(0.6, 1.0, corner) + uAmbient * corner * below * glaze + uRoom * open * 0.35 * corner);
  // Stars: their own faint light, stronger in the bright ones.
  if (uStar > 0.0) {
    color += dot_ * speck.x * mix(0.35, 1.0, speck.y) * uStar * below * 1.2;
    float cloud = texture2D(uWear, vAt.xy * 1.9 + 0.23).r * 0.7 + texture2D(uWear, vAt.yx * 6.1).r * 0.3;
    color += mix(vec3(0.016, 0.026, 0.066), vec3(0.034, 0.032, 0.070), smoothstep(0.4, 0.7, cloud)) * (0.7 + 0.5 * smoothstep(0.42, 0.75, cloud)) * uStar * below;
  }

  float c = clamp(dot(n, v), 0.0, 1.0);
  vec3 r = reflect(-v, bent);
  color += reflected(vAt, r, 0.15 + 0.12 * baked) * schlick(0.045, c) * mix(0.5, 1.0, corner) * mix(smoothstep(0.004, 0.04, middle), 1.0, outside);
  // On the way out the rim of the mouth holds the last of the glow.
  color += uGrill * 0.35 * smoothstep(0.17, 0.2, vAt.z) * uFade.y;
  finish(color, ovenAlpha(vAt));
}
`;

const DECK = /* glsl */ `
${COMMON}
void main() {
  vec3 n = normalize(vN), v = normalize(vEye - vAt);
  vec2 xz = vec2(vAt.x, vAt.z + uShift - uSlide);
  float c = clamp(dot(n, v), 0.02, 1.0);
  float smear = texture2D(uWear, xz * 3.7).r, fine = texture2D(uWear, xz * vec2(5.0, 19.0) + 0.31).g, wide = texture2D(uWear, xz * 1.3 + 0.17).r;
  float flatTop = smoothstep(0.9, 0.99, n.y);
  vec2 rim = vec2(${f(TRAY.halfWidth - 0.018)}, ${f(TRAY.halfDepth - 0.018)}) - abs(xz);
  float edge = 1.0 - smoothstep(0.0, 0.055, min(rim.x, rim.y) + 0.03 * (smear - 0.5));

  vec2 map = vec2(vAt.x / ${f(FLOOR.x * 2)} + 0.5, (vAt.z - ${f(FLOOR.back)}) / ${f(FLOOR.front - FLOOR.back)});
  vec2 e = texture2D(uDeckMap, map).rg * smoothstep(1.0, 0.8, map.y);
  float facing = clamp(n.y, 0.0, 1.0);
  vec3 bounce = uGrill * e.y * uEnamel / (1.0 - 0.55 * uEnamel);
  // Years of heat: browned towards the rim, scoured in the middle.
  vec3 albedo = uTray * (0.86 + 0.28 * wide) * (1.0 + 0.05 * (fine - 0.5));
  albedo *= mix(vec3(1.0), vec3(0.72, 0.58, 0.46), clamp(edge * 0.55 + 0.5 * smoothstep(0.52, 0.85, smear), 0.0, 1.0) * 0.16);
  float lip = smoothstep(-0.0005, -0.019, vAt.y);
  // Used steel: hairlines both ways from knives and cloths, and the straw and blue that heat leaves.
  vec2 turned = mat2(0.94, 0.34, -0.34, 0.94) * xz;
  float hair = abs(texture2D(uWear, turned * vec2(1.7, 6.3)).g - 0.5) + abs(texture2D(uWear, vec2(xz.y - 0.6 * xz.x, xz.x + 0.6 * xz.y) * vec2(2.1, 7.9) + 0.6).g - 0.5);
  // Only here and there, and gone where they would crowd together in perspective.
  hair = smoothstep(0.16, 0.6, hair) * smoothstep(0.38, 0.62, smear) * smoothstep(0.05, 0.35, c) * uUsed;
  float stain = smoothstep(0.42, 0.62, wide * 0.75 + smear * 0.25) * uUsed;
  albedo *= mix(vec3(1.0), mix(vec3(0.62, 0.66, 0.80), vec3(1.18, 0.88, 0.62), smoothstep(0.4, 0.6, smear)), stain * 0.65);
  albedo += uTray * hair * 0.9;
  vec3 fill = uAmbient * (0.55 + 0.45 * smoothstep(-0.25, 0.1, vAt.z)) + uRoom * steel() * smoothstep(0.0, 0.32, vAt.z + 0.1) * (0.55 + 0.45 * facing);
  vec3 color = albedo * (uGrill * e.x * facing + bounce + fill * (1.0 - 0.5 * lip));

  // Rolled steel: highlights stretch along the way you look. Several tilts of the normal make the streak.
  vec3 side = normalize(vec3(v.x, 0.0, v.z) + 1e-4);
  float rough = 0.075 + 0.05 * smear + 0.08 * edge;
  vec3 mirror = vec3(0.0);
  float total = 0.0;
  float shake = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  // The scratches hide the difference of one tap.
  float taps = min(float(TAPS), uUsed > 0.5 ? 3.0 : 8.0);
  for (int i = 0; i < TAPS; i++) {
    if (float(i) >= taps) break;
    float k = (float(i) + 0.5 + shake * 0.15) / taps * 2.0 - 1.0;
    float weight = exp(-k * k * 2.2);
    vec3 m = normalize(n + side * k * (0.13 + 0.04 * smear) + vec3((fine - 0.5) * 0.05, 0.0, 0.0));
    vec3 r = reflect(-v, m);
    r.y = mix(abs(r.y), r.y, lip);
    mirror += reflected(vAt, r, rough) * weight;
    total += weight;
  }
  mirror /= total;
  float shine = schlick(uTrayShine, c) * (0.92 + 0.16 * fine) * (1.0 - 0.45 * smoothstep(0.5, 0.8, smear) * 0.2) * (1.0 - 0.35 * edge);
  // Calmer near the camera, where the text lies over the tray.
  shine *= mix(0.42, 1.0, smoothstep(0.08, 0.30, length(vEye - vAt)));
  shine *= 1.0 + hair * 0.7 - stain * 0.28;
  color += mirror * shine;
  // On phones the dark ink of the light theme lies over the near end of the tray: let the page through there.
  float reading = mix(1.0, smoothstep(0.11, 0.24, length(vEye - vAt)), uClear * uPale.x);
  finish(color, reading * uTrayFade * mix(1.0, ovenAlpha(vec3(0.0)), 1.0 - uOut));
}
`;

const FITTINGS = /* glsl */ `
${COMMON}
varying vec3 vData; varying vec2 vLight;
void main() {
  vec3 n = normalize(vN), v = normalize(vEye - vAt);
  float below = mix(smoothstep(-0.10, 0.012, vAt.y), 1.0, 0.25 + 0.75 * uOut);
  vec3 light = uGrill * vLight.x * mix(smoothstep(-0.03, 0.01, vAt.y), 1.0, uOut) + uLower * vLight.y * (vAt.y > 0.0 ? 0.2 : 1.0);
  vec3 albedo = vData.x * mix(vec3(1.0), vec3(1.0, 0.94, 0.86), vData.y);
  vec3 color = albedo * (1.0 - 0.92 * vData.y) * (light + uAmbient * below + uRoom * 0.4 * smoothstep(-0.1, 0.2, vAt.z));
  float c = clamp(dot(n, v), 0.0, 1.0);
  vec3 r = reflect(-v, n);
  vec3 f0 = mix(vec3(0.05), albedo, vData.y);
  color += (reflected(vAt, r, 0.05 + vData.z * 0.5) + light * 0.05 * vData.y + uAmbient * 0.25 * below) * (f0 + (1.0 - f0) * pow(1.0 - c, 5.0));
  finish(color, ovenAlpha(vAt) * (1.0 - smoothstep(0.15, 0.5, uFade.y)));
}
`;

/** Colour of hot metal as the eye takes it, already for the screen: tone mapping would wash the core out. */
const HOT = /* glsl */ `
vec3 hot(float h) {
  vec3 c = mix(vec3(0.0), vec3(0.16, 0.004, 0.001), smoothstep(0.10, 0.34, h));
  c = mix(c, vec3(0.72, 0.035, 0.004), smoothstep(0.30, 0.58, h));
  c = mix(c, vec3(1.0, 0.20, 0.015), smoothstep(0.55, 0.80, h));
  return mix(c, vec3(1.0, 0.80, 0.33), smoothstep(0.76, 0.98, h));
}
`;

const COIL_VERTEX = /* glsl */ `
${HAZE}
attribute vec3 aData;
varying vec3 vAt; varying vec3 vN; varying vec3 vEye; varying vec3 vData;
uniform float uSwell;
void main() {
  vec3 at = position + normal * uSwell;
  vAt = at; vN = normal; vData = aData;
  vEye = cameraPosition - vec3(0.0, uLift, uShift);
  gl_Position = haze(projectionMatrix * modelViewMatrix * vec4(at, 1.0), at.z);
}
`;

const COIL = /* glsl */ `
${COMMON}
${HOT}
varying vec3 vData;
void main() {
  vec3 n = normalize(vN), v = normalize(vEye - vAt);
  float c = clamp(dot(n, v), 0.0, 1.0);
  float heat = vData.y < 0.5 ? uHeat.x : uHeat.y;
  // Cold ends, and a coil that never glows quite evenly.
  float ends = smoothstep(0.0, 0.045, min(vData.x, 1.0 - vData.x));
  float uneven = 0.035 * sin(vData.x * 61.0) + 0.03 * sin(vData.x * 23.0 + 1.0);
  float h = heat * (0.45 + 0.55 * ends) * (1.0 + uneven * (1.6 - heat)) - (1.0 - heat) * 0.18 * (0.5 + 0.5 * sin(vData.x * 9.0 + 0.6));
  float wear = texture2D(uWear, vec2(vData.x * 26.0, atan(n.y, n.x) * 0.16)).r;
  vec3 oxide = vec3(0.075, 0.072, 0.07) * (0.6 + 0.8 * wear);
  vec3 r = reflect(-v, n);
  vec3 cold = oxide * (uAmbient * 1.4 + uRoom * 0.4 + uGrill * 0.25 + uLower * 0.1) + uAmbient * 0.12 * schlick(0.12, c) * (0.5 + 0.5 * r.y);
  vec3 glow = hot(h * (0.70 + 0.35 * pow(c, 0.9)) - 0.30 * (wear - 0.47) * (1.12 - heat));
  if (uPale.x > 0.5) {
    // Against white walls a red rod looks flat unless its middle burns and its edges stay dull.
    float young = 1.0 - smoothstep(0.72, 0.96, h);
    glow = mix(glow, glow * (0.30 + 0.80 * c * c) + vec3(0.42, 0.17, 0.035) * pow(c, 5.0) * smoothstep(0.35, 0.62, h), young);
  }
  gl_FragColor = vec4(cold, 1.0);
  #include <tonemapping_fragment>
  gl_FragColor.rgb = max(gl_FragColor.rgb * (1.0 - smoothstep(0.3, 0.7, h)), glow);
  #include <colorspace_fragment>
  float a = ovenAlpha(vAt);
  gl_FragColor = vec4(clamp(gl_FragColor.rgb, 0.0, 1.0) * a, a);
}
`;

/** Light scattered in the eye around the coil. It adds colour and leaves the opacity of the canvas alone. */
const HALO = /* glsl */ `
${COMMON}
${HOT}
varying vec3 vData;
void main() {
  float c = abs(dot(normalize(vN), normalize(vEye - vAt)));
  float heat = vData.y < 0.5 ? uHeat.x : uHeat.y;
  float ends = smoothstep(0.0, 0.06, min(vData.x, 1.0 - vData.x));
  float a = pow(c, 3.2) * smoothstep(0.35, 1.0, heat) * ends * uHalo * ovenAlpha(vAt);
  gl_FragColor = vec4(vec3(1.0, 0.26, 0.03) * a, 0.0);
  #include <colorspace_fragment>
}
`;

const STEAM_VERTEX = /* glsl */ `
attribute vec4 aPuff;
uniform float uTime;
varying vec2 vUv; varying float vSeed; varying float vLife;
void main() {
  // Each wisp climbs, widens and thins out, then starts again.
  float life = fract(aPuff.w + uTime * (0.075 + 0.03 * aPuff.w));
  vec3 at = vec3(aPuff.x, 0.012 + 0.075 * life, aPuff.z);
  vec4 view = viewMatrix * vec4(at, 1.0);
  vec2 size = vec2(0.05, 0.06) * (0.5 + 0.8 * life) * aPuff.y;
  view.xy += position.xy * size;
  vUv = position.xy; vSeed = aPuff.w; vLife = life;
  gl_Position = projectionMatrix * view;
}
`;

const STEAM = /* glsl */ `
uniform sampler2D uWear;
uniform vec3 uGrill, uAmbient, uRoom;
uniform float uTime, uSteam;
varying vec2 vUv; varying float vSeed; varying float vLife;
void main() {
  vec2 p = vUv * vec2(0.09, 0.13) + vec2(vSeed * 3.1, vSeed - uTime * 0.035);
  float bend = texture2D(uWear, p * 0.7 + 0.4).r - 0.5;
  float n = texture2D(uWear, p + bend * 0.22).r;
  float body = smoothstep(1.0, 0.1, length(vUv + vec2(bend * 0.5, 0.0)));
  float a = body * body * smoothstep(0.42, 0.78, n) * sin(vLife * 3.14159) * uSteam * 0.7;
  gl_FragColor = vec4(uGrill * 0.08 + uAmbient * 0.95 + uRoom * 0.6 + 0.06, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}
`;

const solid = (name: string, vertexShader: string, fragmentShader: string, uniforms: OvenUniforms, defines: Record<string, number | string> = {}): ShaderMaterial =>
  // NoBlending and premultiplied colour: the oven dissolves into the page behind the canvas, pixel by pixel, with no sorting.
  new ShaderMaterial({ name, vertexShader, fragmentShader, uniforms, defines, blending: NoBlending });

export const createEnamel = (uniforms: OvenUniforms): ShaderMaterial => solid('oven-enamel', VERTEX, ENAMEL, uniforms, { WALL: 1 });
export const createDeck = (uniforms: OvenUniforms, taps: number): ShaderMaterial => solid('oven-tray', VERTEX, DECK, uniforms, { DECK: 1, TAPS: taps });
export const createMetal = (uniforms: OvenUniforms): ShaderMaterial => solid('oven-fittings', VERTEX, FITTINGS, uniforms, { FITTINGS: 1 });
export const createCoil = (uniforms: OvenUniforms): ShaderMaterial => solid('oven-coil', COIL_VERTEX, COIL, { ...uniforms, uSwell: { value: 0 } });

export function createHalo(uniforms: OvenUniforms): ShaderMaterial {
  return new ShaderMaterial({
    name: 'oven-halo', vertexShader: COIL_VERTEX, fragmentShader: HALO, uniforms: { ...uniforms, uSwell: { value: 0.0085 } },
    // Only the far side of the shell: the coil itself stays clean in front of it.
    side: BackSide, transparent: true, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation,
    blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
  });
}

export function createSteam(uniforms: OvenUniforms): ShaderMaterial {
  return new ShaderMaterial({
    name: 'oven-steam', vertexShader: STEAM_VERTEX, fragmentShader: STEAM, uniforms,
    transparent: true, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
  });
}

