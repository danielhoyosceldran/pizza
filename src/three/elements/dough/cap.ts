import { BufferAttribute, BufferGeometry, Mesh, MeshStandardMaterial, type Texture, type Vector4 } from 'three';

const SECTORS = 128;
const RINGS = 30;

/** Shower cap in unit size: it lies on the dough, hangs loose at the sides and is gathered by an elastic near the floor. */
function createFilm(): BufferGeometry {
  const position = new Float32Array((RINGS + 1) * SECTORS * 3);
  const index: number[] = [];
  for (let r = 0, i = 0; r <= RINGS; r++) {
    const v = r / RINGS;
    const shell = Math.min(1, v / 0.84);
    const tail = Math.max(0, (v - 0.84) / 0.16);
    const phi = shell * Math.PI * 0.54;
    for (let s = 0; s < SECTORS; s++) {
      const a = (s / SECTORS) * Math.PI * 2;
      // Uneven gathers: their width changes around the rim and they die out towards the top.
      const wander = a + 0.22 * Math.sin(a * 2 + 1) + 0.12 * Math.sin(a * 5);
      const gathers = (1 - Math.abs(Math.sin(wander * 9))) * 0.7 + (1 - Math.abs(Math.sin(wander * 14 + 2))) * 0.4 - 0.4;
      // The film slumped to one side and lies in soft dents.
      const slump = 0.05 * Math.sin(a + 0.6) * Math.sin(phi) + 0.035 * Math.sin(a * 3 + 2 * phi) * Math.sin(phi * 1.7);
      const pinch = 0.10 * Math.exp(-(((v - 0.84) / 0.06) ** 2));
      const radius = Math.sin(phi) ** 0.9 * (1 + slump - pinch) + gathers * 0.055 * shell ** 4 + tail * 0.035;
      const height = Math.max(0.05, Math.cos(phi)) ** 0.9 * (1 + slump * 0.8 - 0.05 * Math.sin(a * 2 + 1) * Math.sin(phi)) + (1 - tail) * 0.05 * shell;
      position[i++] = Math.cos(a) * radius;
      position[i++] = tail > 0 ? 0.10 - 0.07 * Math.sin(tail * Math.PI * 0.6) + 0.07 * tail * gathers : Math.max(height, 0.1);
      position[i++] = Math.sin(a) * radius;
      if (r === RINGS) continue;
      const n = (s + 1) % SECTORS;
      const p = r * SECTORS;
      index.push(p + s, p + n, p + SECTORS + s, p + n, p + SECTORS + n, p + SECTORS + s);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

export class Cap {
  readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
  readonly #fade = { value: 1 };

  constructor(noise: { value: Texture | null }) {
    const material = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.22, transparent: true, depthWrite: false, premultipliedAlpha: true });
    material.onBeforeCompile = (shader) => {
      shader.uniforms['uFade'] = this.#fade;
      shader.uniforms['uCreases'] = noise;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vFilm; varying float vHem;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFilm = position.xz * (1.0 + 0.8 * (1.0 - position.y));\nvHem = (1.0 - smoothstep(0.06, 0.42, position.y));');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uFade; uniform sampler2D uCreases; varying vec2 vFilm; varying float vHem;')
        // Crumpled film: flat facets that each catch the light at another angle, with sharp folds between them.
        .replace('#include <normal_fragment_maps>', /* glsl */ `
          vec4 c1 = texture2D(uCreases, vFilm * 0.16), c2 = texture2D(uCreases, vFilm.yx * 0.34 + 0.3);
          vec2 crinkle = (abs(c1.rb - 0.5) - 0.1) * 2.6 + (abs(c2.br - 0.5) - 0.1) * 1.5;
          float crease = (1.0 - smoothstep(0.0, 0.035, abs(c1.r - 0.5))) * 0.6 + (1.0 - smoothstep(0.0, 0.03, abs(c2.b - 0.5))) * 0.4;
          normal = normalize(normal + vec3(crinkle, 0.0));`)
        // Nearly nothing face on. What you see of thin plastic is broken glints and its creases.
        .replace('#include <opaque_fragment>', /* glsl */ `
          float rim = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0);
          float film = 0.015 + 0.16 * rim * smoothstep(0.3, 0.6, c1.b) + 0.05 * crease + vHem * (0.05 + 0.10 * rim);
          float glint = 1.0 - exp(-0.55 * dot(reflectedLight.directSpecular, vec3(0.33)) - 0.35 * dot(reflectedLight.indirectSpecular, vec3(0.33)));
          vec3 lit = min(totalDiffuse, vec3(1.0));
          gl_FragColor = vec4(mix(lit, vec3(1.0), glint), uFade * clamp(film + glint, 0.0, 0.75));`);
    };
    this.mesh = new Mesh(createFilm(), material);
    this.mesh.renderOrder = 2;
    this.mesh.name = 'dough-cap';
  }

  /** `down` 0 = out of frame, 1 = lying on the dough. */
  pose(down: number, leaving: boolean, dome: Vector4): void {
    this.mesh.visible = down > 0.001;
    const up = 1 - down;
    const loose = 1 + up * 0.08;
    this.mesh.position.set(leaving ? up * 0.03 : up * -0.02, up * 0.3, 0);
    this.mesh.rotation.z = (leaving ? -0.22 : 0.12) * up;
    this.mesh.scale.set(dome.x * 1.1 * loose, dome.z * (1.04 - 0.3 * Math.min(1, up * 3)), dome.y * 1.1 * loose);
    this.#fade.value = Math.min(1, down * 5);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
