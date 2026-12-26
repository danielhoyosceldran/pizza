import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Mesh, MeshDepthMaterial, MeshStandardMaterial } from 'three';
import type { Quality } from '../../types';
import { patch, SOFT_LIGHT_GLSL, TILT_GLSL } from './glsl';
import { clamp01, ramp } from './layout';
import { PAPER_SLOPE, PAPER_TILE, type Paper } from './textures';

export interface SackShape {
  width: number; depth: number; height: number;
  /** Metres of rim rolled down, 0 = plain cut edge. */
  cuff: number;
  colour: string; inside: string;
  crumple: number; seed: number;
}

export const SACKS: readonly [SackShape, SackShape] = [
  { width: 0.108, depth: 0.066, height: 0.142, cuff: 0, colour: '#f0ece4', inside: '#d6cab6', crumple: 1, seed: 0.031 },
  { width: 0.104, depth: 0.068, height: 0.158, cuff: 0.03, colour: '#a9947b', inside: '#a8937b', crumple: 1.15, seed: 0.117 },
];

const DETAIL: Record<Quality, readonly [around: number, rows: number]> = { high: [60, 26], medium: [48, 18], low: [36, 12] };

/** Rounded rectangle walked at even pace, with more points where the paper turns. */
function corner(t: number, width: number, depth: number): [x: number, z: number, nx: number, nz: number] {
  const r = 0.006, w = width / 2 - r, d = depth / 2 - r;
  const sides = [2 * w, r * 1.57, 2 * d, r * 1.57, 2 * w, r * 1.57, 2 * d, r * 1.57];
  let at = t * sides.reduce((sum, s) => sum + s, 0), side = 0;
  while (side < 7 && at > sides[side]!) at -= sides[side++]!;
  const a = at / r;
  switch (side) {
    case 0: return [-w + at, d + r, 0, 1];
    case 1: return [w + Math.sin(a) * r, d + Math.cos(a) * r, Math.sin(a), Math.cos(a)];
    case 2: return [w + r, d - at, 1, 0];
    case 3: return [w + Math.cos(a) * r, -d - Math.sin(a) * r, Math.cos(a), -Math.sin(a)];
    case 4: return [w - at, -d - r, 0, -1];
    case 5: return [-w - Math.sin(a) * r, -d - Math.cos(a) * r, -Math.sin(a), -Math.cos(a)];
    case 6: return [-w - r, -d + at, -1, 0];
    default: return [-w - Math.cos(a) * r, d + Math.sin(a) * r, -Math.cos(a), Math.sin(a)];
  }
}

function createSack(shape: SackShape, paper: Paper, quality: Quality): BufferGeometry {
  const [around, rows] = DETAIL[quality];
  const { width, depth, height, cuff, crumple, seed } = shape;
  const over = cuff ? Math.round(rows * 0.3) : 0;
  const total = rows + over, girth = 2 * (width + depth);
  const position: number[] = [], uv: number[] = [], sheet: number[] = [], index: number[] = [];
  for (let j = 0; j <= total; j++) for (let i = 0; i <= around; i++) {
    const t = (i % around) / around;
    let [x, z, nx, nz] = corner(t, width, depth);
    const u = t * girth;
    const back = clamp01((j - rows) / Math.max(over, 1));
    const rim = height * (1 + 0.035 * Math.sin(t * 12.6 + seed * 60) + 0.02 * Math.sin(t * 31 + 2));
    const run = Math.min(j / rows, 1);
    let y = rim * run;
    const v = run;
    // Fullness: soft belly below, mouth pushed open by the hand that emptied it.
    const belly = Math.sin(Math.min(v * 1.5, 1) * Math.PI) * 0.0045;
    x += nx * belly;
    z += nz * (belly + 0.012 * ramp(0.55, 1, v));
    // Side gussets fold inwards along a line that dies near the base.
    const gusset = Math.exp(-((z / (depth * 0.2)) ** 2)) * nx * nx;
    x -= nx * gusset * 0.017 * ramp(0.22, 0.9, v) * (1 + 0.4 * Math.sin(seed * 90 + nx));
    // Creases left by the folded top: the wall zigzags across them.
    const zig = (at: number, w: number): number => Math.max(0, 1 - Math.abs(v - at) / w);
    const crease = 0.0032 * zig(0.7 + 0.03 * Math.sin(t * 9), 0.09) - 0.0036 * zig(0.86 + 0.03 * Math.sin(t * 7 + 1), 0.08);
    // The empty top half sags to one side.
    const sag = ramp(0.35, 1, v);
    const wave = 0.0045 * sag * Math.sin(t * 25.1 + seed * 40 + v * 3) + 0.003 * sag * Math.sin(t * 44 + v * 9 + seed * 80);
    const dent = paper.at(u + seed, y + seed) * 1.2 * crumple * (0.25 + 0.75 * sag);
    let out = crease + wave + dent;
    if (back > 0) {
      // Rolled rim: over the top and down the outside.
      const bend = Math.min(back * 3.2, 1) * Math.PI;
      out += 0.0017 * (1 - Math.cos(bend)) + 0.004 * back * back + 0.0016 * back * Math.sin(t * 38 + 1);
      y = rim + 0.0017 * Math.sin(bend) - cuff * Math.max(0, back - 0.3) / 0.7 * (1 + 0.1 * Math.sin(t * 19));
    }
    x += nx * out + 0.008 * sag * Math.sin(seed * 50);
    z += nz * out - 0.006 * sag * Math.cos(seed * 30);
    y -= 0.006 * sag * (0.5 + 0.5 * Math.sin(t * 6.3 + seed * 70));
    position.push(x, Math.max(y, 0.0004), z);
    uv.push((i / around) * girth + seed, rim * run + back * cuff + seed);
    // Depth below the rim, distance to the cut edge.
    sheet.push(back > 0 ? 0 : rim - y, over ? (1 - back) * cuff + (1 - run) * rim : rim * (1 - run));
    if (j === total || i === around) continue;
    const a = j * (around + 1) + i, b = a + 1, c = a + around + 1, d = c + 1;
    if ((i + j) % 2) index.push(a, b, c, b, d, c);
    else index.push(a, b, d, a, d, c);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  geometry.setAttribute('sheet', new BufferAttribute(new Float32Array(sheet), 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const normal = geometry.getAttribute('normal');
  for (let j = 0; j <= total; j++) {
    const a = j * (around + 1), b = a + around;
    const n = [normal.getX(a) + normal.getX(b), normal.getY(a) + normal.getY(b), normal.getZ(a) + normal.getZ(b)] as const;
    const l = Math.hypot(...n) || 1;
    for (const at of [a, b]) normal.setXYZ(at, n[0] / l, n[1] / l, n[2] / l);
  }
  return geometry;
}

export class Sack {
  readonly group = new Group();
  readonly #mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
  readonly #depth = new MeshDepthMaterial({ side: DoubleSide, polygonOffset: true, polygonOffsetFactor: 14, polygonOffsetUnits: 160 });
  readonly #shape: SackShape;
  readonly #paper: Paper;

  constructor(shape: SackShape, paper: Paper, quality: Quality) {
    this.#shape = shape;
    this.#paper = paper;
    const material = new MeshStandardMaterial({ color: shape.colour, roughness: 0.8, side: DoubleSide });
    const inside = { value: new Color(shape.inside) };
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { uPaper: { value: paper.texture }, uInside: inside, uCrumple: { value: shape.crumple } });
      shader.vertexShader = patch(patch(shader.vertexShader, 'common', '#include <common>\nattribute vec2 sheet; varying vec2 vPaper; varying vec2 vSheet; varying float vTall;'), 'begin_vertex',
        '#include <begin_vertex>\nvPaper = uv; vSheet = sheet; vTall = position.y;');
      let fragment = patch(shader.fragmentShader, 'lights_physical_pars_fragment', /* glsl */ `#include <lights_physical_pars_fragment>
        varying vec2 vPaper; varying vec2 vSheet; varying float vTall;
        uniform sampler2D uPaper; uniform vec3 uInside; uniform float uCrumple;
        ${TILT_GLSL}
        ${SOFT_LIGHT_GLSL}`);
      fragment = patch(fragment, 'color_fragment', /* glsl */ `
        vec4 crease = texture2D(uPaper, vPaper / ${PAPER_TILE.toFixed(3)});
        vec4 small = texture2D(uPaper, vPaper.yx / 0.061 + 0.21);
        float fibre = texture2D(uPaper, vPaper * vec2(1.0, 0.35) / 0.045).a;
        // Cut edge: the paper is seen end on, paler, and not quite straight.
        if (vSheet.y < 0.0005 * smoothstep(0.35, 0.65, crease.a)) discard;
        if (!gl_FrontFacing) diffuseColor.rgb = uInside;
        diffuseColor.rgb *= 0.93 + 0.14 * fibre;
        // Folds are rubbed pale outside and hold a little shade inside.
        float worn = smoothstep(0.56, 0.95, crease.b) * 0.7 + smoothstep(0.6, 0.95, small.b) * 0.3;
        float shade = smoothstep(0.44, 0.1, crease.b);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.16 + 0.015, worn) * (1.0 - 0.16 * shade);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.15 + 0.03, 1.0 - smoothstep(0.0004, 0.0014, vSheet.y));`);
      fragment = patch(fragment, 'roughnessmap_fragment', 'float roughnessFactor = 0.66 + 0.22 * fibre - 0.10 * worn;');
      fragment = patch(fragment, 'normal_fragment_maps', /* glsl */ `
        vec2 slope = (crease.rg - 0.5) * ${(PAPER_SLOPE * 2).toFixed(2)} * uCrumple * (0.55 + 0.45 * smoothstep(0.02, 0.09, vTall)) + (small.gr - 0.5) * 0.42 * uCrumple;
        softWrap = 0.12; softThrough = 0.34;
        normal = tilt(normal, vPaper, gl_FrontFacing ? slope : -slope);`);
      shader.fragmentShader = patch(fragment, 'aomap_fragment', /* glsl */ `
        float open = gl_FrontFacing ? mix(0.55, 1.0, smoothstep(0.0, 0.018, vTall)) : mix(1.0, 0.16, smoothstep(0.0, 0.085, vSheet.x));
        reflectedLight.indirectDiffuse *= open;
        reflectedLight.indirectSpecular *= open * 0.7;
        reflectedLight.directDiffuse *= mix(1.0, open, gl_FrontFacing ? 0.3 : 0.6);`);
    };
    material.customProgramCacheKey = () => 'sack';
    this.#mesh = new Mesh(createSack(shape, paper, quality), material);
    // Without this the sheet shades itself in stripes: the shadow map is coarser than its folds.
    this.#mesh.customDepthMaterial = this.#depth;
    this.#mesh.castShadow = this.#mesh.receiveShadow = true;
    this.#mesh.name = 'ingredients-sack';
    this.group.add(this.#mesh);
  }

  setQuality(quality: Quality): void {
    this.#mesh.geometry.dispose();
    this.#mesh.geometry = createSack(this.#shape, this.#paper, quality);
  }

  dispose(): void {
    this.#mesh.geometry.dispose();
    this.#mesh.material.dispose();
    this.#depth.dispose();
  }
}
