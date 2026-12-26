import { InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial, Sphere, Vector3 } from 'three';
import { randomFrom } from './ease';
import { CUT } from './layout';
import type { ToppingUniforms } from './surface';

const PUFFS = 9;

/** The air that was inside the rim since the second step. Everything depends on uSteam, 0..1. */
export class Steam {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  readonly amount = { value: 0 };
  readonly strength = { value: 0.3 };

  constructor(toppings: ToppingUniforms) {
    const plane = new PlaneGeometry(1, 1), geometry = new InstancedBufferGeometry(), random = randomFrom(99);
    geometry.setIndex(plane.index);
    geometry.setAttribute('position', plane.getAttribute('position'));
    geometry.setAttribute('uv', plane.getAttribute('uv'));
    const from = Array.from({ length: PUFFS }, (_, i) => {
      const a = CUT[i % 2]! + 0.1 * (random() - 0.5), r = i % 3 ? 0.118 + 0.018 * random() : 0.05 + 0.04 * random();
      return [Math.cos(a) * r, Math.sin(a) * r, (i / PUFFS) * 0.55, random()];
    });
    geometry.setAttribute('aFrom', new InstancedBufferAttribute(new Float32Array(from.flat()), 4));
    geometry.instanceCount = PUFFS;
    geometry.boundingSphere = new Sphere(new Vector3(0, 0.1, 0), 0.4);
    const material = new ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uGrain: toppings.uGrain, uSteam: this.amount, uStrength: this.strength },
      vertexShader: /* glsl */ `
        attribute vec4 aFrom; uniform float uSteam; varying vec2 vUv; varying vec3 vLife;
        void main() {
          float l = clamp((uSteam - aFrom.z) / 0.45, 0.0, 1.0);
          vec3 at = vec3(aFrom.x, 0.02 + 0.15 * l * (0.7 + 0.5 * aFrom.w), aFrom.y);
          at.x += 0.018 * sin(l * 4.0 + aFrom.w * 6.3) * l;
          vec4 view = modelViewMatrix * vec4(at, 1.0);
          view.xy += position.xy * vec2(0.034 + 0.05 * l, 0.06 + 0.10 * l);
          vUv = uv; vLife = vec3(l, aFrom.w, sin(3.14159 * l));
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uGrain; uniform float uStrength; varying vec2 vUv; varying vec3 vLife;
        void main() {
          vec2 c = vUv * 2.0 - 1.0;
          vec2 drift = vec2(vLife.y * 7.0, vLife.y * 3.0 - vLife.x * 0.10);
          float wisp = texture2D(uGrain, vUv * vec2(0.20, 0.10) + drift).r;
          c.x += (texture2D(uGrain, vec2(vUv.y * 0.12 + vLife.y, 0.3 - vLife.x * 0.08)).r - 0.5) * 1.3 * vUv.y;
          float a = smoothstep(1.0, 0.0, length(c)) * smoothstep(0.32, 0.72, wisp) * vLife.z * uStrength;
          gl_FragColor = vec4(vec3(1.0, 0.985, 0.97), a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new Mesh(geometry, material);
    this.mesh.renderOrder = 3;
    this.mesh.name = 'pizza-steam';
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
