import { BufferAttribute, BufferGeometry, Color, DataTexture, FloatType, Mesh, NearestFilter, PlaneGeometry, Points, RGBAFormat, Vector2, Vector4, type ShaderMaterial } from 'three';
import type { Quality, SharedUniforms, Theme } from '../../types';
import { randomFrom } from './ease';
import { createDustMaterial, GRAIN_GLSL, OUTPUT_GLSL, type FlourUniforms } from './light';

/** One star per ring around the pole, so a pixel only has to look at its own ring and the two beside it. */
const RINGS = 560;
/** Radius of the last ring, in heights of the screen. */
const REACH = 1.7;
const LOOSE: Record<Quality, number> = { high: 5200, medium: 3000, low: 1300 };
const COLOR: Record<Theme, string> = { dark: '#f6efe4', light: '#24588f' };

function createSky(quality: Quality): { rings: DataTexture; heads: BufferGeometry } {
  const random = randomFrom(1207), loose = LOOSE[quality], data = new Float32Array(RINGS * 4);
  const place = new Float32Array((RINGS + loose) * 3), look = new Float32Array((RINGS + loose) * 2);
  for (let i = 0; i < RINGS + loose; i++) {
    const ring = i < RINGS;
    const angle = random() * Math.PI * 2, off = 0.2 + 0.6 * random();
    // Very few are bright: that is what makes a sky.
    const bright = ring ? 0.12 + 0.88 * random() ** 3.4 : 0.05 + 0.5 * random() ** 4;
    const band = !ring && random() < 0.55;
    const radius = ring ? ((i + off) / RINGS) * REACH : Math.sqrt(random()) * REACH;
    // The loose ones crowd in a band, like the Milky Way.
    if (ring) data.set([angle, bright, off, 0.3 + 0.75 * bright * random()], i * 4);
    if (band) {
      // A straight strip that passes beside the pole.
      const along = (random() - 0.5) * 2 * REACH, aside = 0.17 + (random() + random() + random() - 1.5) * 0.16 + 0.05 * Math.sin(along * 7);
      place.set([Math.atan2(aside, along) + 0.9, Math.hypot(along, aside), random()], i * 3);
    } else place.set([angle, radius, random()], i * 3);
    look.set([bright, ring ? 0.9 + 4.4 * bright ** 2.6 * (0.4 + 1.1 * random()) : 0.55 + 1.7 * random() ** 5], i * 2);
  }
  const rings = new DataTexture(data, RINGS, 1, RGBAFormat, FloatType);
  rings.minFilter = rings.magFilter = NearestFilter;
  rings.needsUpdate = true;
  const heads = new BufferGeometry();
  heads.setAttribute('position', new BufferAttribute(place, 3));
  heads.setAttribute('aLook', new BufferAttribute(look, 2));
  return { rings, heads };
}

const SHARED_GLSL = /* glsl */ `
uniform vec4 uSky; uniform vec2 uPole, uFloor, uScreen; uniform vec3 uStar;
// The board has no edge: the sky sinks into it.
float above(vec2 at) { return smoothstep(uFloor.x, uFloor.y, at.y) * (1.0 - 0.45 * smoothstep(0.02, -0.18, at.x) * step(1.0, uScreen.x / uScreen.y)); }
`;

/** Flour hanging in the dark. In twelve hours it turns half way round and every grain leaves its trace. Behind everything else. */
export class Stars {
  readonly trails: Mesh<PlaneGeometry, ShaderMaterial>;
  readonly heads: Points<BufferGeometry, ShaderMaterial>;
  /** x: radians turned, y: strength, z: 0..1 of the trace that stays. */
  readonly #sky = { value: new Vector4() };
  /** Heights of the screen from its centre. */
  readonly #pole = { value: new Vector2() };
  readonly #floor = { value: new Vector2() };
  readonly #color = { value: new Color(COLOR.light) };
  readonly #rings: { value: DataTexture };
  #quality: Quality;

  constructor(shared: SharedUniforms, flour: FlourUniforms, quality: Quality) {
    this.#quality = quality;
    const sky = createSky(quality);
    this.#rings = { value: sky.rings };
    const own = { uSky: this.#sky, uPole: this.#pole, uFloor: this.#floor, uStar: this.#color, uRings: this.#rings };
    // As far as depth goes, so the dough covers them, and before the floor is drawn.
    const trails = createDustMaterial('flour-trails', shared, flour, own, 'void main() { gl_Position = vec4(position.xy * 2.0, 0.9999, 1.0); }', /* glsl */ `
      #include <common>
      ${OUTPUT_GLSL.replace('varying float vSpare;', 'const float vSpare = 0.0;').replace('uniform vec2 uScreen, uText;', 'uniform vec2 uText;').replace('uniform float uQuiet, uDark;', 'uniform float uQuiet, uDark, uPixelRatio;\n' + SHARED_GLSL)}
      uniform sampler2D uRings, uVeil;
      void main() {
        vec2 at = (gl_FragCoord.xy - 0.5 * uScreen) / uScreen.y, from = at - uPole;
        float seen = above(at) * uSky.y;
        if (seen < 0.004) discard;
        float r = length(from), angle = atan(from.y, from.x), step_ = ${(REACH / RINGS).toFixed(7)}, sum = 0.0;
        int ring = int(r / step_);
        for (int i = ring - 1; i <= ring + 1; i++) {
          if (i < 0 || i >= ${RINGS}) continue;
          vec4 star = texelFetch(uRings, ivec2(i, 0), 0);
          float away = abs(r - (float(i) + star.z) * step_) * uScreen.y, half_ = star.w * uPixelRatio;
          float line = clamp(half_ - away + 0.5, 0.0, 1.0) * min(1.0, half_ * 2.0);
          if (line <= 0.0) continue;
          float behind = mod(angle - star.x, 6.283185), t = behind / max(uSky.x, 1e-4);
          if (t > 1.0) continue;
          // Older light is fainter, and the trace is made of grains.
          float grain = texture2D(uVeil, vec2(behind * r * 5.0, float(i) * 0.137)).a;
          sum = max(sum, line * star.y * mix(0.25, 1.0, t * t) * mix(1.0, smoothstep(0.2, 0.62, grain) * 1.25, 0.65) * smoothstep(0.0, 0.06, behind * r * 6.0));
        }
        float a = min(sum * 1.35 * seen * uSky.z, 1.0);
        if (a < 0.004) discard;
        gl_FragColor = vec4(uStar, a);
        gl_FragColor.rgb = readable(gl_FragColor.rgb);
        #include <colorspace_fragment>
        gl_FragColor.rgb *= gl_FragColor.a;
      }`);
    this.trails = new Mesh(new PlaneGeometry(1, 1), trails);
    this.trails.name = 'flour-trails';
    const heads = createDustMaterial('flour-stars', shared, flour, own, /* glsl */ `
      #include <common>
      ${SHARED_GLSL}
      attribute vec2 aLook; uniform float uPixelRatio;
      varying vec4 vColor; varying vec2 vShape; varying float vSpare;
      void main() {
        float angle = position.x + uSky.x;
        vec2 at = uPole + vec2(cos(angle), sin(angle)) * position.y;
        gl_Position = vec4(at * 2.0 * vec2(uScreen.y / uScreen.x, 1.0), 0.9999, 1.0);
        float size = max(aLook.y, 1.1) * uPixelRatio;
        gl_PointSize = size + 1.0;
        float a = min(1.0, (0.4 + 1.3 * aLook.x) * min(aLook.y / 1.1, 1.0)) * above(at) * uSky.y;
        if (a < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        vSpare = 0.0;
        vColor = vec4(uStar * 1.25, a);
        vShape = vec2(position.z * 6.283, clamp(size / (3.0 * uPixelRatio), 0.2, 1.0));
      }`, GRAIN_GLSL);
    this.heads = new Points(sky.heads, heads);
    this.heads.name = 'flour-stars';
    for (const part of [this.trails, this.heads]) {
      part.frustumCulled = part.visible = false;
      part.renderOrder = -12;
    }
  }

  set(turned: number, strength: number, trace: number): void {
    this.#sky.value.set(turned, strength, trace, 0);
    this.trails.visible = strength > 0 && trace > 0;
    this.heads.visible = strength > 0;
  }

  setView(portrait: boolean): void {
    this.#pole.value.set(portrait ? 0.045 : 0.3, portrait ? 0.4 : 0.33);
    this.#floor.value.set(portrait ? 0.02 : -0.2, portrait ? 0.24 : 0.12);
  }

  setTheme(theme: Theme): void {
    this.#color.value.set(COLOR[theme]);
  }

  setQuality(quality: Quality): void {
    if (quality === this.#quality) return;
    this.#quality = quality;
    this.heads.geometry.dispose();
    this.#rings.value.dispose();
    const sky = createSky(quality);
    this.heads.geometry = sky.heads;
    this.#rings.value = sky.rings;
  }

  dispose(): void {
    this.#rings.value.dispose();
    for (const part of [this.trails, this.heads]) {
      part.geometry.dispose();
      part.material.dispose();
    }
  }
}
