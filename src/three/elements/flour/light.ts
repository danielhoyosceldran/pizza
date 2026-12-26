import { Color, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, UniformsLib, UniformsUtils, Vector2, Vector4, type DataTexture, type IUniform } from 'three';
import type { SharedUniforms, Theme } from '../../types';

/** Shared by every flour material. */
export interface FlourUniforms {
  uShapes: { value: DataTexture | null };
  uVeil: { value: DataTexture | null };
  uAlbedo: { value: Color };
  /** Drawing buffer, pixels. */
  uScreen: { value: Vector2 };
  /** Where text is: right edge of the column and top of the band at the bottom, 0..1 of the screen. */
  uText: { value: Vector2 };
  /** 0..1 how much the flour is held back there. */
  uQuiet: { value: number };
  /** The dough as an ellipsoid: height of its centre, half width, half height, and 0..1 how much of it is there. */
  uBody: { value: Vector4 };
  /** 1 dark theme, 0 light. */
  uDark: { value: number };
}

export function createFlourUniforms(): FlourUniforms {
  return {
    uShapes: { value: null }, uVeil: { value: null },
    uAlbedo: { value: new Color('#fffcf6') },
    uScreen: { value: new Vector2(1, 1) }, uText: { value: new Vector2(0.45, 0.33) },
    uQuiet: { value: 0 }, uBody: { value: new Vector4(0, 0.09, 0.055, 0) }, uDark: { value: 0 },
  };
}

/** band: the lower third holds text too, on wide screens. */
export function setZones(uniforms: FlourUniforms, theme: Theme, portrait: boolean, band: boolean): void {
  uniforms.uDark.value = theme === 'dark' ? 1 : 0;
  // Dark scenes with a text column have their own CSS veil under it: the limit ends with the veil, or it would dull flour in plain sight.
  uniforms.uText.value.set(portrait ? 0 : theme === 'dark' && !band ? 0.33 : 0.45, portrait ? 0.5 : band ? 0.33 : -0.2);
}

/** Colours of the stage lights as a thin powder receives them. For the vertex shader. */
export const LIGHT_GLSL = /* glsl */ `
// Not lights_pars_begin: it only compiles in fragment shaders.
#if NUM_HEMI_LIGHTS > 0
  struct HemisphereLight { vec3 direction; vec3 skyColor; vec3 groundColor; };
  uniform HemisphereLight hemisphereLights[NUM_HEMI_LIGHTS];
#endif
#if NUM_DIR_LIGHTS > 0
  struct DirectionalLight { vec3 direction; vec3 color; };
  uniform DirectionalLight directionalLights[NUM_DIR_LIGHTS];
#endif
uniform vec3 uAlbedo; uniform vec4 uBody; uniform float uDark;
// Light that has bounced from grain to grain: flour is white even in its own shade.
vec3 deepLight(vec3 key, vec3 rim) { return (key * mix(0.30, 0.085, uDark) + rim * mix(0.24, 0.035, uDark)) * mix(vec3(1.0, 0.92, 0.88), vec3(1.0, 0.80, 0.72), uDark); }
// There is no text over the dough itself: flour in front of it keeps its light, or it would look like a stain.
float overDough(vec3 at) { return uBody.w * (1.0 - smoothstep(0.72, 0.97, length((at.xy - vec2(0.0, uBody.x)) / uBody.yz))); }
vec3 skyLight(float up) {
  #if NUM_HEMI_LIGHTS > 0
    return mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, up) * RECIPROCAL_PI * uAlbedo;
  #else
    return vec3(0.0);
  #endif
}
#if NUM_DIR_LIGHTS > 1
  #define KEY_COLOR (directionalLights[0].color * RECIPROCAL_PI * uAlbedo)
  #define KEY_DIR directionalLights[0].direction
  #define RIM_COLOR (directionalLights[1].color * RECIPROCAL_PI * uAlbedo)
  #define RIM_DIR directionalLights[1].direction
#else
  #define KEY_COLOR vec3(0.0)
  #define KEY_DIR vec3(0.0, 0.0, 1.0)
  #define RIM_COLOR vec3(0.0)
  #define RIM_DIR vec3(0.0, 0.0, -1.0)
#endif
`;

/**
 * Last lines of every flour fragment. Text must stay readable on top: in the dark theme the flour under it stays in the shade,
 * in the light theme its shadows stay pale (4.5:1 against the text colours of docs/historia.md).
 */
export const OUTPUT_GLSL = /* glsl */ `
uniform vec2 uScreen, uText;
uniform float uQuiet, uDark;
float textZone() {
  vec2 at = gl_FragCoord.xy / uScreen;
  float column = 1.0 - smoothstep(uText.x, uText.x + 0.16, at.x), band = 1.0 - smoothstep(uText.y, uText.y + 0.12, at.y);
  return max(column * step(0.01, uText.x), band) * uQuiet;
}
varying float vSpare;
vec3 readable(vec3 color) {
  float zone = textZone() * (1.0 - vSpare), bright = dot(color, vec3(0.2126, 0.7152, 0.0722));
  if (uDark > 0.5) {
    // A soft knee, so the shape of the cloud survives in the shade.
    float held = 0.096 * bright / (bright + 0.085);
    return color * mix(vec3(1.0), vec3(1.16, 0.96, 0.92) * held / max(bright, 1e-4), zone);
  }
  return mix(color, max(color, vec3(0.0)) + vec3(1.0, 0.86, 0.82) * max(0.35 - bright, 0.0), zone);
}
`;
export const FINISH_GLSL = /* glsl */ `
  #include <tonemapping_fragment>
  gl_FragColor.rgb = readable(gl_FragColor.rgb);
  #include <colorspace_fragment>
  gl_FragColor.rgb *= gl_FragColor.a;
`;

/** One grain in a point. vShape: random turn, and 0..1 how sharp it is. */
export const GRAIN_GLSL = /* glsl */ `
      #include <common>
      ${OUTPUT_GLSL}
      varying vec4 vColor; varying vec2 vShape;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float a = atan(p.y, p.x), r = length(p) * (1.0 + 0.17 * sin(a * 2.0 + vShape.x) + 0.08 * sin(a * 3.0 - vShape.x * 3.0) + 0.05 * sin(a * 7.0 + vShape.x * 5.0));
        float cover = 1.0 - smoothstep(0.75 * vShape.y, 1.0, r);
        if (cover * vColor.a < 0.004) discard;
        // A clod is a rough ball lit from above on the left: its far side is in its own shade.
        float bump = 0.18 * sin(p.x * 7.0 + vShape.x * 9.0) * sin(p.y * 6.0 - vShape.x * 4.0);
        float ball = dot(vec3(p.x, -p.y, sqrt(max(1.0 - r * r, 0.0))), vec3(-0.46, 0.70, 0.55)) + bump;
        gl_FragColor = vec4(vColor.rgb * mix(1.0, 0.42 + 0.72 * clamp(ball, 0.0, 1.0), vShape.y), vColor.a * cover);
        ${FINISH_GLSL}
      }`;

/** Premultiplied, lit by the stage, never writes depth. */
export function createDustMaterial(name: string, shared: SharedUniforms, flour: FlourUniforms, own: Record<string, IUniform>, vertexShader: string, fragmentShader: string): ShaderMaterial {
  return new ShaderMaterial({
    name,
    lights: true,
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    uniforms: { ...UniformsUtils.clone(UniformsLib.lights), ...shared, ...flour, ...own },
    vertexShader, fragmentShader,
  });
}
