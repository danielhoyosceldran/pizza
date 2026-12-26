import { InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshStandardMaterial, OctahedronGeometry, Sphere, Vector3 } from 'three';
import type { Quality } from '../../types';
import { patch, SPIRAL_GLSL } from './glsl';
import { HEAPS, type PowderUniforms } from './powder';

const COUNT: Record<Quality, number> = { high: 1700, medium: 950, low: 450 };

function createLoose(quality: Quality): InstancedBufferGeometry {
  const count = COUNT[quality];
  let state = 7717;
  const random = (): number => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const from = new Float32Array(count * 4), look = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    // Most of it comes off the tail and the outer edge, in threads.
    const u = 0.9 - 0.95 * (random() + random());
    const thread = Math.floor(random() * 9) / 8 + (random() - 0.5) * 0.16;
    const v = 0.6 - 1.55 * thread + 0.1 * Math.sin(u * 5 + thread * 9);
    const worn = 0.55 * (0.9 - u) / 1.9 + 0.45 * Math.max(0, -v);
    from.set([u, v, 0.012 + 0.30 * (1 - worn) * random(), 0.0003 + 0.0005 * random() + 0.0016 * random() ** 8], i * 4);
    look.set([i % 2, random(), random(), random()], i * 4);
  }
  const grain = new OctahedronGeometry(1);
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', grain.getAttribute('position'));
  geometry.setAttribute('normal', grain.getAttribute('position'));
  geometry.setAttribute('aFrom', new InstancedBufferAttribute(from, 4));
  geometry.setAttribute('aLook', new InstancedBufferAttribute(look, 4));
  geometry.instanceCount = count;
  geometry.boundingSphere = new Sphere(new Vector3(0, 0.05, 0), 0.5);
  return geometry;
}

/** Flour that has come loose from the two swept sheets and follows the same spiral. */
export class Whirl {
  readonly mesh: Mesh<InstancedBufferGeometry, MeshStandardMaterial>;

  constructor(uniforms: PowderUniforms, quality: Quality) {
    const material = new MeshStandardMaterial({ roughness: 0.95 });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = patch(patch(patch(shader.vertexShader, 'common', /* glsl */ `#include <common>
        attribute vec4 aFrom, aLook; varying vec3 vTone;
        uniform vec4 uSize[${HEAPS}], uPlace[${HEAPS}], uArm[${HEAPS}], uSweep[${HEAPS}];
        ${SPIRAL_GLSL}
        vec3 spun(vec3 v, vec3 axis, float a) { float c = cos(a); return v * c + cross(axis, v) * sin(a) + axis * dot(axis, v) * (1.0 - c); }`), 'beginnormal_vertex', /* glsl */ `
        int arm = int(aLook.x + 0.5);
        float p = uSweep[arm].w, loose = max(p - aFrom.z, 0.0);
        vec3 axis = normalize(aLook.yzw - 0.5 + 1e-3), shape = vec3(1.0, 0.65 + 0.3 * aLook.z, 0.6 + 0.4 * aLook.w);
        float roll = aLook.y * 6.28 + p * 30.0 * (aLook.w - 0.3);
        vec3 objectNormal = spun(normalize(normal / shape), axis, roll);`), 'begin_vertex', /* glsl */ `
        // Once loose it lags behind the sheet and spreads outwards; at the end it is drawn into the lumps.
        vec2 q = aFrom.xy; q.x -= loose * 0.5 * (aLook.y - 0.3); q.y -= loose * 0.9 * (aLook.z - 0.5);
        vec2 at2 = q * uSize[arm].xy;
        at2 = spiral(at2, uPlace[arm], max(spiralFar(at2, uPlace[arm], uArm[arm]), 0.004)) * (1.0 - 0.5 * smoothstep(0.42, 0.58, p));
        float size = aFrom.w * smoothstep(0.0, 0.03, loose) * (1.0 - smoothstep(0.50, 0.58, p + 0.05 * aLook.w));
        float high = sweepLift(q.x, p) + aFrom.w * 0.5 + loose * 0.05 * aLook.w * aLook.w;
        float wet = uSweep[arm].z * smoothstep(0.075, 0.035, length(at2)) * step(0.35, aLook.z);
        vTone = mix(arm == 0 ? vec3(0.93, 0.905, 0.85) : vec3(0.92, 0.865, 0.765), vec3(0.90, 0.78, 0.56), wet) * (0.9 + 0.1 * aLook.w);
        vec3 transformed = spun(position * shape, axis, roll) * size + vec3(at2.x, high, at2.y);`);
      const fragment = patch(patch(shader.fragmentShader, 'common', '#include <common>\nvarying vec3 vTone;'), 'color_fragment', 'diffuseColor.rgb = vTone;');
      shader.fragmentShader = patch(fragment, 'aomap_fragment', /* glsl */ `
        #if NUM_DIR_LIGHTS > 0
          reflectedLight.indirectDiffuse += directionalLights[0].color * diffuseColor.rgb * RECIPROCAL_PI * 0.14;
        #endif`);
    };
    material.customProgramCacheKey = () => 'whirl';
    this.mesh = new Mesh(createLoose(quality), material);
    this.mesh.name = 'ingredients-whirl';
  }

  setQuality(quality: Quality): void {
    this.mesh.geometry.dispose();
    this.mesh.geometry = createLoose(quality);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
