import { BufferAttribute, BufferGeometry, Color, Mesh, MeshStandardMaterial, Sphere, Vector3, Vector4, type DataTexture } from 'three';
import type { Quality } from '../../types';
import { patch } from './glsl';

const DISC: Record<Quality, readonly [sectors: number, rings: number]> = { high: [56, 10], medium: [44, 8], low: [32, 6] };

/** Two puddles in one mesh: z = 0 oil, 1 water. Rings crowd at the rim, where the surface bends. */
function createPuddles(quality: Quality): BufferGeometry {
  const [sectors, rings] = DISC[quality];
  const position: number[] = [], index: number[] = [];
  for (let id = 0; id < 2; id++) {
    const base = position.length / 3;
    for (let r = 0; r <= rings; r++) for (let s = 0; s < sectors; s++) {
      const angle = (s / sectors) * Math.PI * 2, radius = Math.max(1 - (1 - r / rings) ** 2.6, 1e-4);
      position.push(Math.cos(angle) * radius, Math.sin(angle) * radius, id);
      if (r === rings) continue;
      const next = (s + 1) % sectors, a = base + r * sectors + s, b = base + r * sectors + next;
      index.push(a, b, a + sectors, b, b + sectors, a + sectors);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(position.length), 3));
  geometry.setIndex(index);
  geometry.boundingSphere = new Sphere(new Vector3(0, 0.05, 0), 0.5);
  return geometry;
}

export class Liquids {
  readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
  readonly uniforms = {
    /** x, z, radius, thickness. */
    uPool: { value: [new Vector4(), new Vector4()] },
    /** Turn, height over the floor, how torn the outline is. */
    uFlow: { value: [new Vector4(), new Vector4()] },
    /** Floor seen through the oil. The canvas only blends one alpha, so its tint has to be added. */
    uBack: { value: new Color() },
    /** Its own colour, as light. A dark room lends it none, and it would turn green. */
    uGold: { value: new Color() },
  };

  constructor(grain: DataTexture, quality: Quality) {
    const material = new MeshStandardMaterial({ roughness: 0.06, transparent: true, depthWrite: false, premultipliedAlpha: true });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms, { uGrain: { value: grain } });
      shader.vertexShader = patch(patch(patch(shader.vertexShader, 'common', /* glsl */ `#include <common>
        uniform sampler2D uGrain; uniform vec4 uPool[2], uFlow[2];
        varying vec2 vDisc; varying float vOil; varying float vDeep;
        vec3 poolPoint(vec2 q, int id) {
          vec4 pool = uPool[id], flow = uFlow[id];
          float r = length(q); vec2 dir = q / max(r, 1e-5);
          float c = cos(flow.x), s = sin(flow.x);
          float n = textureLod(uGrain, dir * 0.13 + float(id) * 0.4, 0.0).a - 0.5, m = textureLod(uGrain, dir * 0.37 + float(id) * 0.23, 0.0).a - 0.5;
          float reach = 1.0 + (0.30 * n + 0.10 * m) * (1.0 + flow.z);
          // Spun liquid throws two tails.
          float swirl = flow.z * 1.3 * r * r;
          float lobe = 1.0 + 0.35 * flow.z * r * cos(2.0 * atan(dir.y, dir.x) - 1.0);
          vec2 at = q * reach * lobe * pool.z;
          at = vec2(cos(swirl) * at.x + sin(swirl) * at.y, cos(swirl) * at.y - sin(swirl) * at.x);
          float r2 = min(r, 1.0);
          float h = (pow(max(1.0 - pow(r2, 6.0), 0.0), 0.5) * 0.8 + 0.2 * (1.0 - r2 * r2)) * pool.w * (1.0 - 0.12 * flow.z * (1.0 - r2 * r2));
          return vec3(pool.x + c * at.x - s * at.y, h + flow.y + 0.0004, pool.y + s * at.x + c * at.y);
        }`), 'beginnormal_vertex', /* glsl */ `
        int pid = int(position.z + 0.5);
        float rr = length(position.xy); vec2 rd = position.xy / max(rr, 1e-5);
        vec3 here = poolPoint(position.xy, pid);
        vec3 inward = poolPoint(rd * max(rr - 0.012, 0.0), pid), side = poolPoint(position.xy + vec2(-rd.y, rd.x) * 0.02, pid);
        vec3 objectNormal = cross(side - here, here - inward);
        objectNormal = rr > 0.02 && length(objectNormal) > 1e-14 ? normalize(objectNormal) : vec3(0.0, 1.0, 0.0);
        if (objectNormal.y < 0.0) objectNormal = -objectNormal;`), 'begin_vertex', 'vec3 transformed = here; vDisc = position.xy; vOil = 1.0 - position.z; vDeep = uPool[pid].w;');
      let fragment = patch(shader.fragmentShader, 'common', '#include <common>\nuniform sampler2D uGrain; uniform vec3 uBack, uGold; varying vec2 vDisc; varying float vOil; varying float vDeep;');
      fragment = patch(fragment, 'color_fragment', 'diffuseColor.rgb = vec3(0.0);');
      shader.fragmentShader = patch(fragment, 'opaque_fragment', /* glsl */ `
        float r = length(vDisc);
        float deep = pow(max(1.0 - pow(min(r, 1.0), 5.0), 0.0), 0.5) * vDeep;
        vec3 view = normalize(vViewPosition);
        float slant = 1.0 / max(dot(normal, view), 0.35);
        // Light gathers inside the rim opposite the lamp, and leaves the near rim dark.
        float lit = 0.0;
        #if NUM_DIR_LIGHTS > 0
          vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
          vec3 l = directionalLights[0].direction; l = normalize(l - up * dot(l, up));
          lit = dot(normal, -l);
        #endif
        float bend = smoothstep(0.80, 0.985, r);
        vec3 key = NUM_DIR_LIGHTS > 0 ? directionalLights[0].color * RECIPROCAL_PI : vec3(1.0);
        float amount = clamp(0.03 + 0.05 * smoothstep(0.0, 0.015, deep) + bend * 0.24, 0.0, 0.94);
        float glow = 0.9 + 1.1 * bend * max(lit, 0.0) - 0.42 * bend * max(-lit, 0.0);
        vec3 inner = vec3(0.62, 0.55, 0.53) * key * glow * amount;
        if (vOil > 0.5) {
          // Thicker towards one side, as on any real floor. Blue goes first, then green.
          float thick = deep * slant * (0.80 + 0.34 * dot(vDisc, vec2(0.6, 0.8)));
          vec3 left = exp(-thick * vec3(22.0, 58.0, 330.0));
          float least = left.b;
          float edge = smoothstep(0.62, 0.97, r);
          float gather = 0.105 + 0.05 * edge + edge * edge * (0.14 + 0.75 * max(lit, 0.0));
          inner = uBack * (left - least) + uGold * key * gather * smoothstep(0.0, 0.0008, deep);
          amount = 1.0 - least;
        }
        vec3 shine = totalSpecular;
        // The big soft box behind, mirrored on the slack surface: what tells a liquid from a sticker.
        vec3 ripple = normalize(normal + 0.03 * vec3(sin(vDisc.y * 5.0 + vDisc.x * 2.0), sin(vDisc.x * 6.0 + 1.0), 0.0));
        vec3 mirror = transformDirectionByInverseViewMatrix(reflect(-view, ripple), viewMatrix);
        // One pane for the low camera, another for the one above.
        vec2 low = mirror.xz - vec2(-0.01, -0.775), high = mirror.xz - vec2(-0.10, -0.12);
        low += vec2(low.y, -low.x) * 0.5; high += vec2(high.y, -high.x) * 0.4;
        float window = smoothstep(0.044, 0.034, abs(low.x)) * smoothstep(0.044, 0.032, abs(low.y)) + smoothstep(0.066, 0.050, abs(high.x)) * smoothstep(0.066, 0.050, abs(high.y));
        shine += key * (window * (vOil > 0.5 ? 0.46 : 0.30) * smoothstep(1.0, 0.8, r) + 0.05 * pow(1.0 - max(dot(normal, view), 0.0), 3.0));
        // Net of light on the floor under the water.
        if (vOil < 0.5) {
          vec2 w = vDisc * 0.36;
          float net = 1.0 - smoothstep(0.0, 0.085, abs(texture2D(uGrain, w).a - texture2D(uGrain, w.yx * 1.13 + 0.37).a));
          shine += key * net * 0.085 * smoothstep(1.0, 0.6, r);
        }
        float cover = clamp(max(shine.r, max(shine.g, shine.b)), 0.0, 1.0);
        float alpha = amount + cover * (1.0 - amount);
        alpha *= smoothstep(1.0, 0.99, r);
        gl_FragColor = vec4((inner + shine) / max(amount + cover * (1.0 - amount), 1e-3), alpha);`);
    };
    material.customProgramCacheKey = () => 'liquid';
    this.mesh = new Mesh(createPuddles(quality), material);
    this.mesh.renderOrder = 1;
    this.mesh.name = 'ingredients-liquids';
  }

  setQuality(quality: Quality): void {
    this.mesh.geometry.dispose();
    this.mesh.geometry = createPuddles(quality);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
