import { BufferAttribute, BufferGeometry, Mesh, ShaderMaterial, Sphere, Vector3, Vector4, type DataTexture } from 'three';
import type { SharedUniforms } from '../../types';

export const DECALS = ['sackA', 'sackB', 'flour', 'strongFlour', 'glass', 'oil', 'salt', 'sugar', 'yeast', 'pool'] as const;
export type DecalId = (typeof DECALS)[number];
/** Soft ellipse, soft box, shadow of a glass with its caustic, dust around a heap, caustic of a puddle. */
const TYPE: Record<DecalId, number> = { sackA: 1, sackB: 1, flour: 3, strongFlour: 3, glass: 2, oil: 4, salt: 0, sugar: 0, yeast: 0, pool: 4 };

/** Everything drawn flat on the floor, in one call: contact shadows, spilt dust and light bent by liquids. */
export class Decals {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  /** x, z, half width, half depth of the thing that touches the floor. */
  readonly place = DECALS.map(() => new Vector4());
  /** Strength 0..1, extra data, turn in radians, type. */
  readonly look = DECALS.map((id) => new Vector4(0, 0, 0, TYPE[id]));
  /** Horizontal direction the light travels, and how long shadows are. */
  readonly light = new Vector3(1, 0, 1);

  constructor(uniforms: SharedUniforms, grain: DataTexture) {
    const position: number[] = [], index: number[] = [];
    DECALS.forEach((_, i) => {
      position.push(-1, -1, i, 1, -1, i, 1, 1, i, -1, 1, i);
      index.push(...[0, 2, 1, 0, 3, 2].map((v) => v + i * 4));
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
    geometry.setIndex(index);
    geometry.boundingSphere = new Sphere(new Vector3(), 0.6);
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uShadowColor: uniforms.uShadowColor, uGrain: { value: grain }, uPlace: { value: this.place }, uLook: { value: this.look }, uLight: { value: this.light } },
      vertexShader: /* glsl */ `
        uniform vec4 uPlace[${DECALS.length}], uLook[${DECALS.length}]; uniform vec3 uLight;
        varying vec2 vAt; varying vec2 vHalf; varying vec4 vLook; varying vec2 vFloor;
        void main() {
          int i = int(position.z + 0.5);
          vec4 place = uPlace[i];
          vLook = uLook[i]; vHalf = place.zw;
          float pad = vLook.w == 2.0 ? 0.0 : vLook.w == 3.0 ? 0.030 : vLook.w == 1.0 ? 0.030 : place.z * 0.9;
          vec2 along = uLight.xy, off = vec2(0.0), at;
          if (vLook.w == 2.0) {
            // Along the shadow: x forward, y sideways.
            vec2 box = vec2(position.x * 0.5 + 0.5, position.y);
            at = vec2(mix(-1.5, 1.2 + uLight.z * 2.2, box.x), box.y * 1.6) * place.z;
            off = along * at.x + vec2(-along.y, along.x) * at.y;
          } else { at = position.xy * (place.zw + pad); off = at; if (vLook.w == 1.0) { float c = cos(vLook.z), s = sin(vLook.z); off = vec2(c * at.x + s * at.y, c * at.y - s * at.x); } }
          vAt = at; vFloor = place.xy + off;
          gl_Position = projectionMatrix * viewMatrix * vec4(vFloor.x, 0.0003, vFloor.y, vLook.x > 0.001 ? 1.0 : 0.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uShadowColor, uLight; uniform sampler2D uGrain;
        varying vec2 vAt; varying vec2 vHalf; varying vec4 vLook; varying vec2 vFloor;
        void main() {
          vec3 tone = uShadowColor; float a = 0.0;
          if (vLook.w == 1.0) {
            vec2 d = max(abs(vAt) - vHalf + 0.004, 0.0);
            a = 0.62 * exp(-pow(length(d) / 0.009, 1.3)) ;
          } else if (vLook.w == 2.0) {
            vec2 q = vAt / vHalf.x;
            float reach = 0.6 + uLight.z * 1.9;
            float side = abs(q.y);
            float core = smoothstep(1.12, 0.9, side) * smoothstep(-0.95, -0.55, q.x + 0.35 * side * side) * smoothstep(reach, reach - 0.55, q.x);
            // The walls of the glass block more light than its middle.
            float wall = smoothstep(0.55, 0.96, side);
            a = core * mix(0.20, 0.46, wall) * mix(1.0, 0.55, smoothstep(0.0, reach, q.x));
            a = max(a, 0.32 * exp(-pow(max(length(q) - 0.98, 0.0) / 0.10, 2.0)) * vLook.x);
            // Water is a lens: the light it gathers narrows away from the glass.
            float w = 0.62 - 0.20 * min(q.x, 2.1) + 0.05 * q.x;
            float wedge = exp(-pow(side / w, 2.0)) * smoothstep(0.85, 1.7, q.x) * smoothstep(reach + 0.1, reach - 0.7, q.x) * vLook.y;
            float wave = 0.75 + 0.5 * texture2D(uGrain, vAt / 0.21).a - 0.25;
            wedge *= wave / (0.55 + 2.2 * w);
            float light = clamp(wedge * 0.8, 0.0, 0.85);
            tone = mix(tone, vec3(1.0, 0.93, 0.84), light / max(light + a * (1.0 - light), 1e-3));
            a = light + a * (1.0 - light);
          } else if (vLook.w == 3.0) {
            float d = length(vAt / vHalf) - 1.0, metres = d * vHalf.x;
            a = 0.30 * exp(-pow(max(metres + 0.006, 0.0) / 0.008, 2.0));
            // A breath of flour that did not make it to the heap.
            float speck = texture2D(uGrain, vFloor / 0.043).b * 0.6 + texture2D(uGrain, vFloor / 0.0127).b * 0.5;
            float drift = texture2D(uGrain, vFloor / 0.21).a;
            float dust = smoothstep(0.62, 0.86, speck + 0.42 * exp(-max(metres, 0.0) / 0.008) - 0.16 + 0.5 * (drift - 0.5)) * smoothstep(0.029, 0.004, metres);
            dust *= 0.75;
            tone = mix(tone, vec3(0.93, 0.87, 0.78), dust / max(dust + a * (1.0 - dust), 1e-3));
            a = dust + a * (1.0 - dust);
          } else if (vLook.w == 4.0) {
            vec2 q = vAt / vHalf.x;
            float r = length(q);
            a = 0.34 * exp(-pow(max(r - 0.93, 0.0) / 0.07, 2.0));
            // Light leaves the puddle on the far side, warm if it crossed oil.
            float ahead = dot(q / max(r, 1e-4), uLight.xy);
            a *= 1.0 - 0.85 * smoothstep(-0.1, 0.6, ahead) * smoothstep(0.7, 0.92, r);
            float glow = smoothstep(0.90, 1.0, r) * exp(-max(r - 1.02, 0.0) / 0.13) * smoothstep(0.1, 1.0, ahead) * mix(0.5, 0.45 + 0.6 * texture2D(uGrain, q * 0.31).a, vLook.y);
            tone = mix(tone, mix(vec3(1.0, 0.95, 0.9), vec3(1.0, 0.70, 0.24), vLook.y), glow / max(glow + a * (1.0 - glow), 1e-3));
            a = glow + a * (1.0 - glow);
          } else {
            float r = length(vAt / vHalf);
            a = 0.58 * exp(-pow(max(r - 0.78, 0.0) / 0.32, 2.0));
          }
          gl_FragColor = vec4(tone, a * min(vLook.x, 1.0));
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new Mesh(geometry, material);
    this.mesh.renderOrder = -1;
    this.mesh.name = 'ingredients-floor';
  }

  set(id: number, x: number, z: number, halfWidth: number, halfDepth: number, strength: number, extra = 0): void {
    this.place[id]!.set(x, z, halfWidth, halfDepth);
    this.look[id]!.x = strength;
    this.look[id]!.y = extra;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
