import { BufferAttribute, BufferGeometry, Points, Vector4, type ShaderMaterial } from 'three';
import type { Quality, SharedUniforms } from '../../types';
import { clamp01, randomFrom } from './ease';
import { JETS, LANDING_RING } from './hero';
import { createDustMaterial, GRAIN_GLSL, LIGHT_GLSL, type FlourUniforms } from './light';

const COUNT: Record<Quality, readonly [blast: number, dissolve: number]> = { high: [6500, 9500], medium: [3600, 5200], low: [1700, 2500] };
/** The dough hanging in the hero: half widths, height and height of its widest ring, as in `dough`. */
const BODY = { x: 0.079, z: 0.0765, height: 0.068, ring: 0.029 } as const;

function createGrains(quality: Quality): BufferGeometry {
  const [blast, dissolve] = COUNT[quality], count = blast + dissolve;
  const random = randomFrom(8123);
  const bell = (): number => random() + random() + random() - 1.5;
  const from = new Float32Array(count * 3), go = new Float32Array(count * 4), look = new Float32Array(count * 4);
  for (let i = 0; i < blast; i++) {
    const jet = JETS[Math.floor(random() ** 1.15 * JETS.length)]!;
    const clod = random() < 0.24;
    const loose = random() < 0.25 ? 3 : 1;
    const angle = jet.angle + bell() * 0.13 * loose, up = Math.max(0.05, jet.up + bell() * 0.12 * loose);
    // Drag and the speed it ends up falling at: clods fly in parabolas, dust stops at once and hangs.
    const drag = clod ? 1.6 + 2.4 * random() : 6 + 7 * random();
    const sink = clod ? 9.8 / drag : 0.02 + 0.22 * random() ** 2;
    const speed = clod ? 0.3 + 0.85 * random() ** 1.8 + jet.reach : jet.reach * drag * (0.25 + 0.95 * random() ** 0.7);
    const vx = Math.cos(angle) * Math.cos(up) * speed, vz = Math.sin(angle) * Math.cos(up) * speed, vy = Math.sin(up) * speed * (clod ? 1.25 : 1);
    const height = (t: number): number => ((vy + sink) / drag) * (1 - Math.exp(-drag * t)) - sink * t;
    let low = 0.02, high = 4;
    if (height(high) > 0) low = high;
    else for (let k = 0; k < 22; k++) { const t = (low + high) / 2; if (height(t) > 0) low = t; else high = t; }
    const ring = LANDING_RING * (0.92 + 0.12 * random());
    from.set([Math.cos(angle) * ring, 0.002 + 0.006 * random(), Math.sin(angle) * ring], i * 3);
    go.set([vx, vy, vz, drag], i * 4);
    look.set([clod ? 0.0006 + 0.0019 * random() ** 4 : 0.0003 + 0.00035 * random() ** 2, random(), sink, low], i * 4);
  }
  for (let i = blast; i < count; i++) {
    const h = clamp01(random() * 1.02), a = random() * Math.PI * 2, y = h * BODY.height;
    const rise = y > BODY.ring ? (y - BODY.ring) / (BODY.height - BODY.ring) : (BODY.ring - y) / BODY.ring;
    const r = Math.sqrt(Math.max(0, 1 - rise ** 2.05)) * (random() < 0.8 ? 1 : Math.sqrt(random()));
    const clod = random() < 0.16;
    from.set([Math.cos(a) * r * BODY.x, y, Math.sin(a) * r * BODY.z], i * 3);
    // Born when the front of DOUGH_DISSOLVE_GLSL passes, give or take its ragged edge.
    go.set([(h + 0.15 + 0.34 * (random() - 0.5)) / 1.3, random(), random(), random()], i * 4);
    look.set([clod ? 0.0005 + 0.0013 * random() ** 3 : 0.0003 + 0.0004 * random() ** 2, random(), clod ? 1 : 0, -1], i * 4);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(from, 3));
  geometry.setAttribute('aGo', new BufferAttribute(go, 4));
  geometry.setAttribute('aLook', new BufferAttribute(look, 4));
  return geometry;
}

/** The grains one can tell apart. The clouds are what is too fine for that. */
export class Dust {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  /** x: seconds since the dough hit, y: strength of that burst, z: height it landed at. */
  readonly blast = { value: new Vector4(-1, 1, 0, 1) };
  /** x: dissolve, which goes on past 1; y: height of the base of the dough; z: 0..1 spreads to fill the frame; w: strength. */
  readonly dissolve = { value: new Vector4(0, 0, 0, 1) };
  #quality: Quality;

  constructor(shared: SharedUniforms, flour: FlourUniforms, quality: Quality) {
    this.#quality = quality;
    const material = createDustMaterial('flour-dust', shared, flour, { uBlast: this.blast, uAway: this.dissolve }, /* glsl */ `
      #include <common>
      ${LIGHT_GLSL}
      attribute vec4 aGo, aLook;
      uniform vec4 uBlast, uAway; uniform vec2 uScreen; uniform float uTime, uPixelRatio;
      varying vec4 vColor; varying vec2 vShape; varying float vSpare;
      vec3 flow(vec3 p) {
        // Divergence free, so grains gather in threads and never in heaps.
        return vec3(sin(p.y * 31.0 + 1.3) + 0.6 * cos(p.z * 53.0 + p.y * 17.0), 0.8 * sin(p.z * 27.0 + 4.1) + 0.7 * cos(p.x * 39.0 + 0.7), sin(p.x * 33.0 + 2.2) + 0.6 * cos(p.y * 47.0 + p.x * 21.0));
      }
      void main() {
        vec3 at = position; float strength = 1.0, size = aLook.x, seed = aLook.y;
        if (aLook.w >= 0.0) {
          float t = min(uBlast.x - 0.02 * seed, aLook.w);
          strength = step(0.0, t) * uBlast.y;
          float gone = 1.0 - exp(-aGo.w * max(t, 0.0));
          at.xz += aGo.xz / aGo.w * gone;
          at.y += (aGo.y + aLook.z) / aGo.w * gone - aLook.z * max(t, 0.0) + uBlast.z;
          float hang = step(aLook.z, 0.5);
          // Hanging dust curls in the air it dragged along, then drifts.
          float curl = hang * smoothstep(0.03, 0.9, t);
          at += flow(at * 0.8) * 0.011 * curl;
          at += flow(at * 0.5 + uTime * 0.012) * 0.004 * curl * uBlast.w;
          at.y = max(at.y, 0.0004);
          strength *= mix(1.0, mix(1.0, 0.16 * step(0.6, seed), hang), smoothstep(0.5, 2.0, uBlast.x));
        } else {
          float age = uAway.x - aGo.x;
          strength = step(0.0, age) * uAway.w * smoothstep(0.0, 0.03, age);
          age = max(age, 0.0);
          vec3 out3 = normalize(vec3(position.x, 0.012 + 0.03 * aGo.y, position.z) + 1e-4);
          vec3 p = position + vec3(0.0, uAway.y, 0.0);
          if (aLook.z > 0.5 && aGo.w < 0.55) {
            // Clods simply fall.
            p += out3 * vec3(0.10, 0.02, 0.10) * age; p.y = max(p.y - 0.9 * age * age, 0.0004);
          } else {
            float stepLong = min(age, 0.6) * (0.55 + 0.9 * aGo.y);
            p += out3 * 0.05 * stepLong;
            for (int i = 0; i < 3; i++) p += (flow(p * 0.62) * 0.016 + vec3(0.0, 0.028, 0.0) + out3 * 0.022) * stepLong;
            vec3 centre = vec3(0.0, uAway.y + 0.035, 0.0);
            p = centre + (p - centre) * (1.0 + uAway.z * (0.8 + 2.6 * aGo.z * aGo.z));
            strength *= 1.0 - 0.55 * smoothstep(0.35, 1.0, age);
          }
          at = p;
        }
        vSpare = overDough(at) * smoothstep(0.012, 0.03, at.y);
        vec4 view = modelViewMatrix * vec4(at, 1.0);
        gl_Position = projectionMatrix * view;
        float scale = projectionMatrix[1][1] * uScreen.y * 0.5, depth = max(-view.z, 0.02);
        float sharp = size * scale / depth;
        // Shallow focus, set on the dough: what flies at the lens melts.
        float focus = -(viewMatrix * vec4(0.0, 0.04, 0.0, 1.0)).z;
        float blur = 0.0045 * scale * abs(depth - focus) / (depth * focus);
        float wide = clamp(sqrt(sharp * sharp + blur * blur), 1.25 * uPixelRatio, 46.0 * uPixelRatio);
        gl_PointSize = strength > 0.0 ? wide + 1.0 : 0.0;
        if (strength <= 0.0 || depth < 0.05) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        float solid = min(1.0, pow(sharp / wide, 1.35) * 1.5);
        float facing = 0.6 + 0.5 * fract(seed * 7.3);
        vec3 color = skyLight(0.35 + 0.5 * seed) + KEY_COLOR * facing + RIM_COLOR * (0.35 + 0.75 * fract(seed * 13.7));
        vColor = vec4(color, solid * strength);
        vShape = vec2(seed * 6.283, clamp(sharp / wide, 0.15, 1.0));
      }`, GRAIN_GLSL);
    this.points = new Points(createGrains(quality), material);
    this.points.name = 'flour-dust';
    this.points.frustumCulled = false;
    this.points.renderOrder = 7;
  }

  /** Draws only the half that is in the air. */
  show(blast: boolean, dissolve: boolean): void {
    const [first, second] = COUNT[this.#quality];
    this.points.visible = blast || dissolve;
    this.points.geometry.setDrawRange(blast ? 0 : first, (blast ? first : 0) + (dissolve ? second : 0));
  }

  setQuality(quality: Quality): void {
    if (quality === this.#quality) return;
    this.#quality = quality;
    this.points.geometry.dispose();
    this.points.geometry = createGrains(quality);
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
