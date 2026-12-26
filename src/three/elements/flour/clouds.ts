import { DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, type ShaderMaterial } from 'three';
import type { SharedUniforms } from '../../types';
import { createDustMaterial, FINISH_GLSL, LIGHT_GLSL, OUTPUT_GLSL, type FlourUniforms } from './light';

const MOST = 128;

/** One burst or jet of flour, facing the camera. */
export interface Puff {
  x: number; y: number; z: number;
  width: number; height: number;
  /** Radians on screen. */
  turn: number;
  /** 0, 1 bursts; 2, 3 jets, which grow from the bottom of their tile. */
  shape: number;
  mirror: boolean;
  alpha: number;
  /** 0..1 eats the thin parts first, so a cloud breaks up instead of fading. */
  worn: number;
  /** 0..1 light that gets this deep into the cloud. */
  lit: number;
  /** 0..1 warps the outline and moves the grain, so that no two puffs are the same stamp. */
  seed: number;
  /** Curves a jet and lets its end come apart. 0 = straight. */
  bend: number;
}

/** All the clouds in one call. They are few, so TypeScript places them and sorts them from back to front. */
export class Clouds {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  readonly #puffs: Puff[] = Array.from({ length: MOST }, () => ({ x: 0, y: 0, z: 0, width: 0, height: 0, turn: 0, shape: 0, mirror: false, alpha: 0, worn: 0, lit: 1, seed: 0, bend: 0 }));
  readonly #order: number[] = Array.from({ length: MOST }, (_, i) => i);
  readonly #place = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(DynamicDrawUsage);
  readonly #size = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(DynamicDrawUsage);
  readonly #look = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(DynamicDrawUsage);
  #count = 0;

  constructor(shared: SharedUniforms, flour: FlourUniforms) {
    const geometry = new InstancedBufferGeometry();
    const quad = new PlaneGeometry(1, 1);
    geometry.index = quad.index;
    geometry.setAttribute('position', quad.getAttribute('position'));
    geometry.setAttribute('aPlace', this.#place);
    geometry.setAttribute('aSize', this.#size);
    geometry.setAttribute('aLook', this.#look);
    const material = createDustMaterial('flour-clouds', shared, flour, {}, /* glsl */ `
      #include <common>
      ${LIGHT_GLSL}
      attribute vec4 aPlace, aSize, aLook;
      varying vec2 vUv; varying vec3 vOwn; varying vec3 vWorld; varying vec4 vWear;
      varying vec3 vSky, vGround, vKey, vRim, vDeep; varying vec4 vSide;
      void main() {
        float c = cos(aPlace.w), s = sin(aPlace.w), flip = aLook.y;
        vec2 corner = position.xy * aSize.xy, turned = vec2(c * corner.x - s * corner.y, s * corner.x + c * corner.y);
        vec4 view = modelViewMatrix * vec4(aPlace.xyz, 1.0);
        view.xy += turned;
        gl_Position = projectionMatrix * view;
        vWorld = aPlace.xyz + vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * turned.x + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * turned.y;
        vUv = vec2(position.x * flip, position.y) + 0.5;
        vWear = vec4(aSize.zw, aLook.z, floor(aLook.x));
        // Grain keeps its real size: a small puff shows less of the pattern, not a smaller one.
        vOwn = vec3(fract(aLook.x), aLook.w, clamp(max(aSize.x, aSize.y) / 0.15, 0.22, 1.0));
        vSky = skyLight(1.0) * mix(1.35, 0.85, uDark); vGround = skyLight(0.0) * mix(1.35, 0.7, uDark);
        vKey = KEY_COLOR; vRim = RIM_COLOR;
        vDeep = deepLight(vKey, vRim);
        // The baked light lives in the frame of the tile: bring the lights there.
        vec2 key = KEY_DIR.xy, rim = RIM_DIR.xy;
        vSide = vec4((c * key.x + s * key.y) * flip, c * key.y - s * key.x, (c * rim.x + s * rim.y) * flip, c * rim.y - s * rim.x);
      }`, /* glsl */ `
      #include <common>
      ${OUTPUT_GLSL.replace('varying float vSpare;', 'float vSpare = 0.0;')}
      uniform sampler2D uShapes, uVeil;
      uniform vec4 uBody;
      varying vec2 vUv; varying vec3 vOwn; varying vec3 vWorld; varying vec4 vWear;
      varying vec3 vSky, vGround, vKey, vRim, vDeep; varying vec4 vSide;
      void main() {
        float jet = step(1.5, vWear.w);
        // A blurred look at the dust bends the outline.
        vec2 at = vUv + (texture2D(uVeil, vUv * 0.6 + vOwn.x * vec2(3.7, 5.1), 4.5).rg - 0.5) * mix(0.42 * vOwn.z, 0.12, jet) * step(0.001, vOwn.x);
        at.x += vOwn.y * vUv.y * vUv.y;
        vec2 rim2 = abs(at - 0.5);
        if (max(rim2.x, rim2.y) > 0.492) discard;
        vec4 cloud = texture2D(uShapes, (at + vec2(mod(vWear.w, 2.0), 1.0 - floor(vWear.w * 0.5))) * 0.5);
        // The end of a curved jet is already dust.
        float worn = min(vWear.y + min(abs(vOwn.y) * 3.0, 1.0) * 0.55 * smoothstep(0.35, 0.95, vUv.y), 0.97);
        if (cloud.a < worn * 0.9 + 0.004) discard;
        // Jets keep their detail along the throw.
        vec2 thread = vec2(1.0, mix(1.0, 0.22, jet));
        vec4 dust = texture2D(uVeil, at * thread * vec2(1.3, 1.0) * 3.1 * vOwn.z + vWear.w * 0.37 + vOwn.x * vec2(7.3, 2.9));
        vec4 grit = texture2D(uVeil, at * thread * 9.7 * mix(0.5, 1.0, vOwn.z) + vWear.w * 0.61 + vOwn.x * 4.3);
        // Dense parts hold, thin parts break into grains and gaps.
        float rough = 0.4 * dust.a + 0.75 * grit.a;
        float body = cloud.a * mix(1.0, 0.25 + 1.35 * rough, 0.45 + 0.55 * worn);
        float a = smoothstep(worn * 0.95, worn * 0.95 + mix(0.75, 0.4, worn) + 0.3 * (1.0 - vOwn.z), body) * vWear.x;
        a *= smoothstep(-0.004, 0.02, vWorld.y);
        vSpare = uBody.w * (1.0 - smoothstep(0.72, 0.97, length((vWorld.xy - vec2(0.0, uBody.x)) / uBody.yz)));
        // Thins out where it meets the dough, so no cloud is sliced by it.
        float near = length((vWorld - vec3(0.0, uBody.x, 0.0)) / uBody.yzy);
        a *= mix(1.0, smoothstep(0.98, 1.16, near), uBody.w);
        if (a < 0.003) discard;
        vec2 side = cloud.rg * 2.0 - 1.0 + (dust.rg * 2.0 - 1.0) * 0.55 + (grit.rg * 2.0 - 1.0) * 0.45;
        float key = clamp(0.42 + 1.05 * dot(side, vSide.xy), 0.0, 1.25);
        float thin = cloud.b * mix(1.0, 0.6 + 0.6 * dust.b, 0.5);
        float rim = thin * thin * (0.62 + 0.9 * max(dot(side, vSide.zw), -0.4));
        float open = 0.5 + 0.5 * thin;
        vec3 color = mix(vGround, vSky, clamp(0.5 + 0.8 * side.y, 0.0, 1.0)) * open + vDeep * (0.7 + 0.5 * rough) + (vKey * key + vRim * rim * mix(1.25, 1.7, uDark)) * vWear.z;
        gl_FragColor = vec4(color, a);
        ${FINISH_GLSL}
      }`);
    this.mesh = new Mesh(geometry, material);
    this.mesh.name = 'flour-clouds';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
  }

  clear(): void {
    this.#count = 0;
  }

  /** The next free puff, to be filled in. Always the same objects: nothing is allocated. */
  next(): Puff {
    const puff = this.#puffs[Math.min(this.#count++, MOST - 1)]!;
    puff.seed = puff.bend = 0;
    return puff;
  }

  commit(): void {
    const count = Math.min(this.#count, MOST), order = this.#order;
    for (let i = 0; i < count; i++) {
      let j = i;
      for (; j > 0 && this.#puffs[order[j - 1]!]!.z > this.#puffs[i]!.z; j--) order[j] = order[j - 1]!;
      order[j] = i;
    }
    let shown = 0;
    for (let i = 0; i < count; i++) {
      const puff = this.#puffs[order[i]!]!;
      if (puff.alpha <= 0.004 || puff.worn >= 0.98 || puff.width <= 0) continue;
      this.#place.setXYZW(shown, puff.x, puff.y, puff.z, puff.turn);
      this.#size.setXYZW(shown, puff.width, puff.height, puff.alpha, puff.worn);
      this.#look.setXYZW(shown, puff.shape + (puff.seed % 1) * 0.99, puff.mirror ? -1 : 1, puff.lit, puff.bend);
      shown++;
    }
    this.mesh.geometry.instanceCount = shown;
    this.mesh.visible = shown > 0;
    this.#place.needsUpdate = this.#size.needsUpdate = this.#look.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
