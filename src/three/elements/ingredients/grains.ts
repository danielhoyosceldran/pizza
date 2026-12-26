import { BoxGeometry, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshStandardMaterial, Sphere, Vector2, Vector3 } from 'three';
import type { Quality } from '../../types';
import { patch } from './glsl';
import { HEAP_HEIGHT, HEAP_RADIUS, PLACE } from './layout';

const COUNT: Record<Quality, number> = { high: 700, medium: 420, low: 240 };
/** Radius and height of the salt and the sugar, metres: 8 g and 5 g. */
export const PINCH = { salt: [0.0222, 0.0128], sugar: [0.0212, 0.0122] } as const;

function createGrains(quality: Quality): InstancedBufferGeometry {
  const count = COUNT[quality];
  let state = 20260;
  const random = (): number => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const place = new Float32Array(count * 4), look = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    // A third of loose flour, the rest crystals.
    const kind = i % 6 === 0 ? 0 : i % 6 === 1 ? 1 : i % 2 ? 3 : 2;
    const spot = [PLACE.flour, PLACE.strongFlour, PLACE.salt, PLACE.sugar][kind]!;
    const [radius, height] = kind < 2 ? [HEAP_RADIUS, HEAP_HEIGHT] : kind === 2 ? PINCH.salt : PINCH.sugar;
    // Flour crumbs roll to the foot; crystals also show on the slope.
    const far = kind < 2 ? 0.94 + 0.42 * random() ** 2.2 : random() < 0.5 ? 0.25 + 0.7 * random() : 0.92 + 0.65 * random() ** 2;
    const angle = random() * Math.PI * 2;
    const size = kind < 2 ? 0.0007 + 0.0024 * random() ** 4 : kind === 2 ? 0.00055 + 0.0003 * random() : 0.0008 + 0.0005 * random();
    const slope = Math.max(0, 1 - far) * height * 0.98;
    place.set([spot.x + Math.cos(angle) * far * radius, slope + size * 0.35, spot.z + Math.sin(angle) * far * radius, size], i * 4);
    look.set([kind, random(), random(), random()], i * 4);
  }
  const box = new BoxGeometry(1, 1, 1);
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex(box.getIndex());
  geometry.setAttribute('position', box.getAttribute('position'));
  geometry.setAttribute('normal', box.getAttribute('normal'));
  geometry.setAttribute('aPlace', new InstancedBufferAttribute(place, 4));
  geometry.setAttribute('aLook', new InstancedBufferAttribute(look, 4));
  geometry.instanceCount = count;
  geometry.boundingSphere = new Sphere(new Vector3(0, 0.05, 0), 0.5);
  return geometry;
}

/** Loose crystals and crumbs of flour. All their movement is in the shader. */
export class Grains {
  readonly mesh: Mesh<InstancedBufferGeometry, MeshStandardMaterial>;
  readonly uniforms = {
    /** How far each kind has settled, 0..1. */
    uDrop: { value: new Float32Array(4) },
    /** Turn in radians, and progress of the mix act. */
    uSpin: { value: new Vector2() },
    /** Salt and sugar move into the gap between the arms: extra turn and distance. */
    uShift: { value: [new Vector2(), new Vector2()] },
  };

  constructor(quality: Quality) {
    const material = new MeshStandardMaterial({ roughness: 0.4 });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = patch(patch(patch(shader.vertexShader, 'common', /* glsl */ `#include <common>
        attribute vec4 aPlace, aLook; uniform float uDrop[4]; uniform vec2 uSpin, uShift[2]; varying float vKind; varying float vTone;
        vec3 spun(vec3 v, vec3 axis, float a) { float c = cos(a); return v * c + cross(axis, v) * sin(a) + axis * dot(axis, v) * (1.0 - c); }`), 'beginnormal_vertex', /* glsl */ `
        int kind = int(aLook.x + 0.5);
        vKind = aLook.x; vTone = aLook.w;
        float drop = clamp(uDrop[kind] * 1.7 - aLook.y * 0.7, 0.0, 1.0);
        vec3 axis = normalize(aLook.yzw - 0.5 + 1e-3);
        float whirl = aLook.z * 6.28 + (1.0 - drop) * 7.0 + uSpin.y * 40.0 * (aLook.w - 0.5);
        vec3 cube = position;
        vec3 objectNormal = normal;
        // Flour crumbs are round and lopsided, crystals are cubes.
        if (kind < 2) { objectNormal = normalize(position); cube = objectNormal * vec3(0.55, 0.42, 0.62); }
        objectNormal = spun(objectNormal, axis, whirl);`), 'begin_vertex', /* glsl */ `
        // In the mix each grain leaves at its own moment and spirals in and up.
        float leave = 0.02 + 0.17 * aLook.z, gone = clamp((uSpin.y - leave) / 0.24, 0.0, 1.0);
        gone = gone * gone * (3.0 - 2.0 * gone);
        float turn = uSpin.x + gone * 1.6 * aLook.y;
        vec2 flat2 = aPlace.xz;
        if (kind > 1) { turn += uShift[kind - 2].x; vec2 spot = (kind == 2 ? vec2(${PLACE.salt.x.toFixed(4)}, ${PLACE.salt.z.toFixed(4)}) : vec2(${PLACE.sugar.x.toFixed(4)}, ${PLACE.sugar.z.toFixed(4)})); flat2 += normalize(spot) * uShift[kind - 2].y; }
        flat2 *= 1.0 - 0.93 * gone;
        flat2 = vec2(cos(turn) * flat2.x - sin(turn) * flat2.y, sin(turn) * flat2.x + cos(turn) * flat2.y);
        float size = aPlace.w * smoothstep(0.0, 0.12, drop) * (1.0 - smoothstep(0.75, 1.0, gone));
        float height = aPlace.y + 0.15 * (1.0 - drop * drop) + gone * (0.09 + 0.05 * aLook.w);
        vec3 transformed = spun(cube, axis, whirl) * size + vec3(flat2.x, height, flat2.y);`);
      let fragment = patch(shader.fragmentShader, 'common', '#include <common>\nvarying float vKind; varying float vTone;');
      fragment = patch(fragment, 'color_fragment', /* glsl */ `
        bool crystal = vKind > 1.5;
        diffuseColor.rgb = (vKind < 0.5 ? vec3(0.93, 0.905, 0.85) : vKind < 1.5 ? vec3(0.92, 0.865, 0.765) : vKind < 2.5 ? vec3(0.88, 0.89, 0.90) : vec3(0.91, 0.885, 0.84)) * (0.86 + 0.16 * vTone);`);
      fragment = patch(fragment, 'roughnessmap_fragment', 'float roughnessFactor = crystal ? (vKind < 2.5 ? 0.22 : 0.12) : 0.95;');
      shader.fragmentShader = patch(fragment, 'aomap_fragment', /* glsl */ `
        // Crystals let light in: their dark faces are not dark.
        #if NUM_DIR_LIGHTS > 0
          reflectedLight.indirectDiffuse += directionalLights[0].color * diffuseColor.rgb * RECIPROCAL_PI * (crystal ? 0.28 : 0.12);
        #endif`);
    };
    material.customProgramCacheKey = () => 'grains';
    this.mesh = new Mesh(createGrains(quality), material);
    this.mesh.name = 'ingredients-grains';
  }

  setQuality(quality: Quality): void {
    this.mesh.geometry.dispose();
    this.mesh.geometry = createGrains(quality);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
