import { BufferAttribute, BufferGeometry, Color, Points, Vector2, Vector4, type ShaderMaterial } from 'three';
import { ENAMEL_SPECK, visibleSpecks } from '../../shared/enamel';
import type { SharedUniforms, Theme } from '../../types';
import { mix, randomFrom } from './ease';
import { createDustMaterial, FINISH_GLSL, LIGHT_GLSL, OUTPUT_GLSL, type FlourUniforms } from './light';

/** Motes that end as a speck of the enamel, and motes that go past the lens. */
const LANDING = 420, PASSING = 560;

/**
 * Motes that come at the lens until they fill the picture, and turn out to be the specks of the oven.
 * They live on the screen, not in the scene: the lens changes completely between both acts and they must not.
 */
export class Motes {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  /** x: how far they have come, 1 = the cut; y: 0..1 landed on the enamel; z: strength; w: 0..1 light of the enamel. */
  readonly #state = { value: new Vector4() };
  readonly #heart = { value: new Vector2() };
  readonly #speck = { value: new Color(ENAMEL_SPECK.light) };
  readonly #targets: Partial<Record<Theme, Float32Array>> = {};

  constructor(shared: SharedUniforms, flour: FlourUniforms) {
    const count = LANDING + PASSING, random = randomFrom(9091);
    const place = new Float32Array(count * 3), look = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const lands = i < LANDING;
      const big = !lands && i % 5 === 0;
      const angle = random() * Math.PI * 2, far = Math.sqrt(random()) * (lands ? 1.25 : 1.5) + (lands ? 0 : 0.12);
      // z: how deep it is at the cut. Below 0 it has already gone past.
      place.set([Math.cos(angle) * far, Math.sin(angle) * far, lands ? 0.45 + 0.9 * random() : -0.75 + 1.7 * random()], i * 3);
      look.set([big ? 6 + 24 * random() ** 2.5 : 0.8 + 3.2 * random() ** 4, random(), 0.35 + 0.65 * random(), lands ? 1 : 0], i * 4);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(place, 3));
    geometry.setAttribute('aLook', new BufferAttribute(look, 4));
    geometry.setAttribute('aTarget', new BufferAttribute(new Float32Array(count * 4), 4));
    const material = createDustMaterial('flour-motes', shared, flour, { uState: this.#state, uHeart: this.#heart, uSpeck: this.#speck }, /* glsl */ `
      #include <common>
      ${LIGHT_GLSL}
      attribute vec4 aLook, aTarget;
      uniform vec4 uState; uniform vec2 uHeart, uScreen; uniform vec3 uSpeck; uniform float uPixelRatio;
      varying vec4 vColor; varying vec3 vShape; varying float vSpare;
      void main() {
        float seed = aLook.y, deep = position.z + (1.0 - uState.x) * (2.2 + 1.6 * fract(seed * 5.3));
        // They fan out from the ball as they come.
        vec2 at = uHeart * smoothstep(0.4, 1.6, deep) + position.xy * vec2(1.0, 1.0) / max(deep + 0.25, 0.05) * 0.75;
        at += 0.03 * vec2(sin(deep * 4.0 + seed * 20.0), cos(deep * 3.0 + seed * 31.0)) * (1.0 - uState.y);
        float unit = uScreen.y / 900.0, sharp = aLook.x * unit * 1.1 / max(deep + 0.25, 0.05), blur = 16.0 * unit * abs(1.0 / max(deep + 0.25, 0.05) - 0.62) * smoothstep(1.4, 0.3, deep);
        float strength = uState.z * aLook.z * smoothstep(-0.2, -0.12, deep) * smoothstep(3.4, 1.9, deep);
        float tone = 0.0;
        if (aLook.w > 0.5) {
          vec4 end = projectionMatrix * viewMatrix * vec4(aTarget.xyz, 1.0);
          float start = 0.25 * fract(seed * 3.7), land = clamp((uState.y - start) / 0.75, 0.0, 1.0);
          land = land * land * (3.0 - 2.0 * land);
          float dot_ = aTarget.w * 2.0 * projectionMatrix[1][1] * uScreen.y * 0.5 / max(end.w, 0.01);
          at = mix(at, end.xy / max(end.w, 0.01), land);
          sharp = mix(sharp, dot_, land); blur *= 1.0 - land;
          tone = land;
        } else strength *= 1.0 - uState.y;
        float wide = clamp(sqrt(sharp * sharp + blur * blur), 1.2 * uPixelRatio, 110.0 * uPixelRatio);
        gl_Position = vec4(at, 0.0, 1.0);
        gl_PointSize = wide + 1.0;
        if (strength < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        vSpare = 0.0;
        vec3 lit = skyLight(0.7) + KEY_COLOR * 0.8 + RIM_COLOR * (0.35 + 0.7 * fract(seed * 13.7));
        // On white enamel a speck is dark: they lose their light on the way.
        vec3 cold = mix(mix(vec3(0.98, 0.96, 0.92), uSpeck, smoothstep(0.35, 1.0, tone)), uSpeck, uDark * 0.7);
        vColor = vec4(mix(lit, cold, uState.w), strength * min(1.0, 0.24 + 1.1 * sharp / wide));
        vShape = vec3(seed * 6.283, clamp(sharp / wide, 0.1, 1.0), wide / uPixelRatio);
      }`, /* glsl */ `
      #include <common>
      ${OUTPUT_GLSL}
      uniform sampler2D uVeil;
      varying vec4 vColor; varying vec3 vShape;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float a = atan(p.y, p.x), r = length(p) * (1.0 + 0.10 * sin(a * 2.0 + vShape.x) + 0.05 * sin(a * 3.0 - vShape.x * 3.0));
        float cover = 1.0 - smoothstep(mix(0.45, 0.8, vShape.y), 1.0, r);
        // A grain out of focus is no clean disc: it is lit from one side and full of holes.
        float large = smoothstep(9.0, 30.0, vShape.z);
        float dust = texture2D(uVeil, p * 0.11 + vShape.x * 0.31).a;
        cover *= mix(1.0, (0.35 + 0.9 * dust) * (0.75 + 0.35 * smoothstep(0.3, 0.9, r)) * (0.8 + 0.35 * dot(p, vec2(-0.5, -0.7))), large);
        float alpha = cover * vColor.a;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(vColor.rgb, alpha);
        ${FINISH_GLSL}
      }`);
    material.depthTest = false;
    this.points = new Points(geometry, material);
    this.points.name = 'flour-motes';
    this.points.frustumCulled = this.points.visible = false;
    this.points.renderOrder = 9;
  }

  set(come: number, landed: number, strength: number, enamel: number): void {
    this.#state.value.set(come, landed, strength, enamel);
    this.points.visible = strength > 0;
  }

  setView(portrait: boolean): void {
    this.#heart.value.set(portrait ? 0 : 0.4, portrait ? 0.36 : -0.1);
  }

  /** The enamel of each theme has its own specks. They are searched once and kept. */
  setTheme(theme: Theme): void {
    this.#speck.value.set(ENAMEL_SPECK[theme]);
    let targets = this.#targets[theme];
    if (!targets) {
      targets = this.#targets[theme] = new Float32Array((LANDING + PASSING) * 4);
      const specks = visibleSpecks(LANDING, theme);
      for (let i = 0; i < specks.length; i++) {
        const { position, radius } = specks[i]!;
        targets.set([...position, mix(radius, radius * 0.9, 0.5)], i * 4);
      }
    }
    const attribute = this.points.geometry.getAttribute('aTarget') as BufferAttribute;
    attribute.array.set(targets);
    attribute.needsUpdate = true;
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
