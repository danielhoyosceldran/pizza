import { Color, Mesh, PlaneGeometry, Vector4, type ShaderMaterial } from 'three';
import type { SharedUniforms, Theme } from '../../types';
import { createDustMaterial, FINISH_GLSL, LIGHT_GLSL, OUTPUT_GLSL, type FlourUniforms } from './light';

/** What the dust looks like by the time the oven takes over: its enamel before anything glows. Shade, then light. */
const ENAMEL: Record<Theme, readonly [string, string]> = { dark: ['#070b18', '#1d2a48'], light: ['#e3dace', '#fbf6ec'] };

/** Dust right in front of the lens. One screen of pixels, however thick it looks. */
export class Veil {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  /** x: how much of the picture it covers, 0..1; y: how far the camera has gone into it, metres; z: 1 = no gaps left; w: 0..1 enamel instead of the light of the stage. */
  readonly state = { value: new Vector4() };
  readonly #shade = { value: new Color() };
  readonly #light = { value: new Color() };

  constructor(shared: SharedUniforms, flour: FlourUniforms) {
    const material = createDustMaterial('flour-veil', shared, flour, { uState: this.state, uShade: this.#shade, uLight: this.#light }, /* glsl */ `
      #include <common>
      ${LIGHT_GLSL}
      varying vec2 vAt; varying vec3 vSky, vGround, vKey, vRim, vDeep; varying vec4 vSide; varying float vSpare;
      uniform vec2 uScreen;
      void main() {
        gl_Position = vec4(position.xy, -1.0, 1.0);
        vAt = position.xy * vec2(uScreen.x, uScreen.y) / max(uScreen.x, uScreen.y);
        vSky = skyLight(1.0) * mix(1.35, 0.85, uDark); vGround = skyLight(0.0) * mix(1.35, 0.7, uDark); vKey = KEY_COLOR; vRim = RIM_COLOR;
        vDeep = deepLight(vKey, vRim); vSpare = 0.0;
        vSide = vec4(KEY_DIR.xy, RIM_DIR.xy);
      }`, /* glsl */ `
      #include <common>
      ${OUTPUT_GLSL}
      uniform sampler2D uVeil; uniform vec4 uState; uniform vec3 uShade, uLight;
      varying vec2 vAt; varying vec3 vSky, vGround, vKey, vRim, vDeep; varying vec4 vSide;
      vec4 shade(vec4 dust, float cover, float light, vec4 grit) {
        vec2 side = (dust.rg * 2.0 - 1.0) * 1.2 + (grit.rg * 2.0 - 1.0) * 0.5;
        float key = clamp(0.34 + 1.7 * dot(side, vSide.xy), 0.0, 1.3), rim = dust.b * dust.b * (0.55 + 1.2 * max(dot(side, vSide.zw), -0.3));
        vec3 color = mix(vGround, vSky, clamp(0.5 + side.y, 0.0, 1.0)) * (0.5 + 0.5 * dust.b) + vDeep * (0.6 + 0.6 * dust.a) + (vKey * key + vRim * rim * 1.2) * light;
        float body = smoothstep(0.15, 0.8, 0.6 * dust.a + 0.45 * grit.a);
        color *= mix(mix(0.74, 0.82, uDark), 1.1, body);
        // Its own light owes nothing to the stage: two acts lit differently can share the same picture.
        float tone = clamp(0.12 + 0.62 * body + 0.9 * (side.x * -0.5 + side.y * 0.6), 0.0, 1.0);
        color = mix(color, mix(uShade, uLight, tone), uState.w);
        // Gaps close from the dense parts outwards.
        return vec4(color, smoothstep(0.0, 0.6, cover) * smoothstep(1.0 - cover, 1.45 - cover * 0.95, dust.a * (0.5 + 0.85 * grit.a) + 0.12));
      }
      void main() {
        // It comes out of the cloud in the middle and reaches the corners last.
        float swell = texture2D(uVeil, vAt * 0.3 + 0.6, 4.5).a;
        float cover = clamp(uState.x * 2.7 - 1.45 * length(vAt * vec2(1.0, 1.25) - vec2(0.0, 0.05)) + 1.1 * (swell - 0.45), 0.0, 1.0);
        if (cover < 0.01 && uState.z <= 0.0) discard;
        // Two sheets at different distances: the near one passes faster.
        float go = uState.y;
        vec4 grit = texture2D(uVeil, vAt.yx * (3.3 - 0.7 * go) + 0.2);
        vec4 far = shade(texture2D(uVeil, vAt * (0.95 - 0.16 * go) + vec2(0.31, 0.12 + 0.05 * go)), cover, 0.8, grit);
        vec4 near = shade(texture2D(uVeil, vAt * vec2(-1.0, 1.0) * (0.62 - 0.20 * go) + vec2(0.7, 0.45 + 0.08 * go)), cover * 0.8, 1.0, grit);
        float a = 1.0 - (1.0 - far.a) * (1.0 - near.a);
        vec3 color = (near.rgb * near.a + far.rgb * far.a * (1.0 - near.a)) / max(a, 1e-3);
        color = mix((far.rgb + near.rgb) * 0.5, color, clamp(a * 2.0, 0.0, 1.0));
        a = mix(a, 1.0, uState.z);
        if (a < 0.003) discard;
        gl_FragColor = vec4(color, a);
        ${FINISH_GLSL}
      }`);
    material.depthTest = false;
    this.mesh = new Mesh(new PlaneGeometry(2, 2), material);
    this.mesh.name = 'flour-veil';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
    this.setTheme('light');
  }

  set(cover: number, travel: number, solid = 0, enamel = 0): void {
    this.state.value.set(cover, travel, solid, enamel);
    this.mesh.visible = cover > 0.01 || solid > 0;
  }

  setTheme(theme: Theme): void {
    this.#shade.value.set(ENAMEL[theme][0]);
    this.#light.value.set(ENAMEL[theme][1]);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
