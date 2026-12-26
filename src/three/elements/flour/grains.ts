import { BufferAttribute, BufferGeometry, Color, Points, Vector4, type ShaderMaterial } from 'three';
import type { Quality, SharedUniforms } from '../../types';
import { randomFrom } from './ease';
import { createDustMaterial, GRAIN_GLSL, LIGHT_GLSL, type FlourUniforms } from './light';

const COUNT: Record<Quality, number> = { high: 3000, medium: 1700, low: 800 };
/** Flour falling on the heaps, flour loose in the whirl, semolina. */
export type GrainMode = 'heaps' | 'whirl' | 'semolina';
const MODE: Record<GrainMode, number> = { heaps: 0, whirl: 1, semolina: 2 };
const TINT: Record<GrainMode, string> = { heaps: '#fffaf0', whirl: '#fffaf0', semolina: '#f8dfa6' };

function createSeeds(quality: Quality): BufferGeometry {
  const count = COUNT[quality], random = randomFrom(6067);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from({ length: count * 3 }, random), 3));
  geometry.setAttribute('aMore', new BufferAttribute(Float32Array.from({ length: count * 4 }, random), 4));
  return geometry;
}

/** Grains with weight. Where each one is depends only on the progress of the act. */
export class Grains {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  /** x: progress, y: mode, z: strength. */
  readonly #state = { value: new Vector4() };
  /** x, z, radius and height of both heaps. */
  readonly heaps = { value: [new Vector4(), new Vector4()] };
  readonly #tint = { value: new Color() };
  #quality: Quality;

  constructor(shared: SharedUniforms, flour: FlourUniforms, quality: Quality) {
    this.#quality = quality;
    const material = createDustMaterial('flour-grains', shared, flour, { uState: this.#state, uHeaps: this.heaps, uTint: this.#tint }, /* glsl */ `
      #include <common>
      ${LIGHT_GLSL}
      attribute vec4 aMore;
      uniform vec4 uState, uHeaps[2]; uniform vec3 uTint; uniform vec2 uScreen; uniform float uPixelRatio;
      varying vec4 vColor; varying vec2 vShape; varying float vSpare;
      // Height of a grain t after it is thrown: three jumps, each one lower and shorter. t = 1 ends the first.
      float hops(float t) {
        if (t < 0.0) return 0.0;
        if (t < 1.0) return 4.0 * t * (1.0 - t);
        t = (t - 1.0) / 0.55; if (t < 1.0) return 1.2 * t * (1.0 - t);
        t = (t - 1.0) / 0.55; if (t < 1.0) return 0.36 * t * (1.0 - t);
        return 0.0;
      }
      void main() {
        float p = uState.x, strength = uState.z, size = 0.0005;
        vec3 at = vec3(0.0); vec3 r = position; vec4 q = aMore;
        float a = q.x * 6.28318;
        if (uState.y < 0.5) {
          bool second = r.x > 0.5;
          vec4 heap = second ? uHeaps[1] : uHeaps[0];
          float start = second ? mix(0.085, 0.165, r.y) : mix(0.015, 0.135, r.y), t = (p - start) / 0.035;
          float far = 0.052 * sqrt(r.z) * (0.4 + 0.6 * q.y);
          at = vec3(heap.x + cos(a) * far, 0.34 * (1.0 - t * t), heap.y + sin(a) * far * 0.8);
          float top = heap.w * max(0.0, 1.0 - far / max(heap.z, 0.004));
          strength *= step(0.0, t) * step(top, at.y) * smoothstep(0.0, 0.25, t);
          size = 0.0004 + 0.0014 * q.z * q.z * q.z * q.z;
        } else if (uState.y < 1.5) {
          // The same turn as the arms of ingredients, a little late the higher it floats.
          float up = q.y * q.y, spin = 0.55 + 7.4 * p + 1.5 * p * p;
          float far = mix(0.05 + 0.17 * sqrt(r.z), 0.03 + 0.05 * r.z, smoothstep(0.18, 0.62, p));
          float arm = step(0.5, r.x) * 3.14159 + (r.y - 0.5) * 1.7 - far * 9.0;
          a = arm + spin * (1.0 - 0.16 * up);
          at = vec3(cos(a) * far, 0.018 + 0.13 * up * smoothstep(0.0, 0.35, p) + 0.01 * sin(a * 3.0 + q.z * 6.0), -sin(a) * far * -1.0);
          strength *= smoothstep(0.02 + 0.1 * q.w, 0.10 + 0.1 * q.w, p) * (1.0 - smoothstep(0.44 + 0.16 * r.z, 0.54 + 0.16 * r.z, p));
          size = 0.0003 + 0.0012 * q.z * q.z * q.z * q.z * q.z;
        } else {
          size = 0.0003 + 0.00025 * q.z;
          float far = 0.012 + 0.185 * pow(r.x, 0.72);
          float squash = 0.94 + 0.12 * sin(a * 3.0 + 1.0);
          // It rains on the board while the ball is in the air.
          float start = 0.052 * r.y, t = (p - start) / 0.018;
          float high = t < 1.0 ? 0.24 * (1.0 - t * t) : (0.004 + 0.012 * q.y) * hops((p - start - 0.018) / 0.013);
          far += 0.012 * q.w * smoothstep(0.0, 0.03, p - start - 0.018);
          strength *= step(0.0, t);
          // The ball lands: what was under it shoots out.
          float close = exp(-max(far - 0.07, 0.0) / 0.035), since = p - 0.118 - 0.006 * q.w;
          float thrown = close * (0.25 + 0.75 * r.z);
          far += (max(0.082 - far, 0.0) * step(0.3, q.y) + 0.065 * thrown) * (1.0 - exp(-max(since, 0.0) * 42.0));
          high += 0.062 * thrown * (0.35 + 0.65 * q.y) * hops(since / (0.018 + 0.02 * r.z));
          // The disc opens and sweeps it along.
          float done = clamp((p - 0.15) / 0.4, 0.0, 1.0), rim = mix(0.079, 0.143, 1.0 - (1.0 - done) * (1.0 - done)) * step(0.13, p);
          float pushed = max(rim + 0.001 + 0.016 * q.w * q.w - far, 0.0) * step(0.3, q.y);
          far += pushed;
          float beat = fract(done * 6.0);
          high += 0.006 * q.x * step(0.0001, pushed) * hops(beat * 2.4) * step(0.001, done) * step(done, 0.999);
          // What is left over jumps off the board.
          float leave = (p - 0.55 - 0.035 * r.y) / 0.06;
          if (leave > 0.0) {
            high += (0.05 + 0.11 * q.y) * 4.0 * leave * (1.0 - leave * 0.8);
            far += (0.16 + 0.32 * r.z) * leave;
            strength *= 1.0 - smoothstep(0.55, 0.98, leave);
          }
          at = vec3(cos(a) * far * squash, size + high, sin(a) * far * (2.0 - squash));
          if (p > 0.65) strength = 0.0;
        }
        vSpare = 0.0;
        vec4 view = modelViewMatrix * vec4(at, 1.0);
        gl_Position = projectionMatrix * view;
        float scale = projectionMatrix[1][1] * uScreen.y * 0.5, depth = max(-view.z, 0.02), sharp = size * 2.0 * scale / depth;
        float focus = -(viewMatrix * vec4(0.0, 0.02, 0.0, 1.0)).z, blur = 0.0035 * scale * abs(depth - focus) / (depth * focus);
        float wide = clamp(sqrt(sharp * sharp + blur * blur), 1.3 * uPixelRatio, 30.0 * uPixelRatio);
        gl_PointSize = wide + 1.0;
        if (strength <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        float seed = q.z;
        vec3 color = (skyLight(0.4 + 0.5 * seed) + KEY_COLOR * (0.55 + 0.4 * fract(seed * 7.3)) + RIM_COLOR * (0.3 + 0.5 * fract(seed * 13.7))) * uTint;
        vColor = vec4(color, min(1.0, pow(sharp / wide, 1.35) * 1.5) * strength);
        vShape = vec2(seed * 6.283, clamp(sharp / wide, 0.15, 1.0));
      }`, GRAIN_GLSL);
    this.points = new Points(createSeeds(quality), material);
    this.points.name = 'flour-grains';
    this.points.frustumCulled = false;
    this.points.renderOrder = 7;
    this.points.visible = false;
  }

  set(mode: GrainMode, progress: number, strength = 1): void {
    this.#state.value.set(progress, MODE[mode], strength, 0);
    this.#tint.value.set(TINT[mode]);
    this.points.visible = strength > 0;
  }

  setQuality(quality: Quality): void {
    if (quality === this.#quality) return;
    this.#quality = quality;
    this.points.geometry.dispose();
    this.points.geometry = createSeeds(quality);
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
