import { BufferAttribute, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Sphere, Vector3 } from 'three';
import type { Quality } from '../../types';
import { inSlice, isCut, type Piece } from './layout';
import { createFood, SURFACE_VERTEX, TAPS, type Food, type ToppingUniforms } from './surface';

/** Columns and rows of a grid whose vertices are (column, row, 0); `wrap` closes it into a ring. */
interface Grid { columns: number; from: number; to: number; rows: readonly number[] }

const PLACE = /* glsl */ `
${SURFACE_VERTEX}
attribute vec4 aAt, aSeed; attribute vec3 aCut;
uniform int uTaps; uniform float uDrop, uFall;
vec2 turn2(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
float lobes(float a) { return 1.0 + 0.17 * sin(2.0 * a + aSeed.y * 6.283) + 0.11 * sin(3.0 * a + aSeed.z * 6.283) + 0.06 * sin(5.0 * a + aSeed.w * 6.283); }
float fallen() { return clamp((uDrop - aSeed.x) / uFall, 0.0, 1.0); }
/** l: metres around the middle of the piece. follow: how much it takes the shape of what is under it. */
vec3 settle(vec3 l, float follow) {
  float t = fallen();
  vCut = vec4(aAt.xy + l.xz, aCut.xy);
  if (t <= 0.0) return vec3(aAt.x, 0.0, aAt.y);
  float air = 1.0 - t, ground = mix(surfaceAt(aAt.xy), surfaceAt(aAt.xy + l.xz), follow * smoothstep(0.75, 1.0, t));
  #ifdef FOOD_DEPTH
    // High up, its shadow would fall outside the tray, on nothing.
    l *= 1.0 - smoothstep(0.04, 0.13, air);
  #endif
  if (uNear > 0.5) return vec3(aAt.x, ground, aAt.y) + l * smoothstep(0.0, 0.5, t) + vec3(0.0, 0.030 * air * air, 0.0);
  l.yz = turn2(l.yz, air * (2.5 + 4.0 * aSeed.y)); l.xy = turn2(l.xy, air * (aSeed.z - 0.5) * 5.0);
  // Tossed from beyond the far edge of the frame.
  return moved(vec3(aAt.x + l.x + air * (aSeed.w - 0.5) * 0.12, ground + l.y + 0.42 * (1.0 - t * t), aAt.y + l.z - 0.34 * air), aCut.x);
}
`;

export interface PieceSpec {
  key: string;
  grid: Record<Quality, Grid>;
  pieces: readonly Piece[];
  /** Share of the pieces drawn at lower quality; all of them by default. */
  thin?: boolean;
  shape: string;
  varyings: string;
  pars?: string;
  colour: string;
  normal?: string;
  uniforms?: Record<string, { value: unknown }>;
  doubleSided?: boolean;
  /** Pieces in the way of the scissors are drawn once on each side, each copy without the other half. */
  cut?: boolean;
  shadow?: boolean;
  transparent?: boolean;
}

/** Many copies of one kind of topping, each with its own shape, in one draw call. */
export class Pieces {
  readonly mesh: Mesh<InstancedBufferGeometry>;
  /** 0 = nothing has fallen, 1 + fall = all have landed. */
  readonly drop = { value: 0 };
  readonly fall: { value: number };
  readonly #spec: PieceSpec;
  /** One geometry per layout: the first is the one of the story, the rest belong to the ideas that use this kind. */
  readonly #layouts: (readonly Piece[])[];
  readonly #grids: InstancedBufferGeometry[];
  #quality: Quality;
  #layout = 0;

  constructor(spec: PieceSpec, toppings: ToppingUniforms, quality: Quality, fall = 0.35) {
    this.#spec = spec;
    this.#quality = quality;
    this.#layouts = [spec.pieces];
    this.#grids = [this.#build(0)];
    this.fall = { value: fall };
    const food: Food = {
      key: spec.key, varyings: `varying vec4 vCut;\n${spec.varyings}`, shape: `${PLACE}\n${spec.shape}`, colour: spec.colour,
      uniforms: { ...toppings, ...TAPS, uDrop: this.drop, uFall: this.fall, ...spec.uniforms },
      ...(spec.pars ? { pars: spec.pars } : {}), ...(spec.normal ? { normal: spec.normal } : {}),
      ...(spec.transparent ? { transparent: true } : {}),
      ...(spec.cut ? { drop: 'if (vCut.w > 0.5 && inSlice(vCut.xy) != (vCut.z > 0.5)) discard;' } : {}),
    };
    const { skin, depth } = createFood(food);
    if (spec.doubleSided) skin.side = depth.side = DoubleSide;
    this.mesh = new Mesh(this.#grids[0]!, skin);
    this.mesh.customDepthMaterial = depth;
    this.mesh.castShadow = spec.shadow ?? true;
    this.mesh.receiveShadow = spec.shadow ?? true;
    if (spec.transparent) this.mesh.renderOrder = 2;
    this.mesh.name = `pizza-${spec.key}`;
  }

  /** Everything landed at 1. */
  set landed(t: number) {
    this.drop.value = t * (1 + this.fall.value);
    this.mesh.visible = t > 0;
  }

  /** Builds the geometry of one more layout ahead of its use. */
  add(pieces: readonly Piece[]): void {
    this.#layouts.push(pieces);
    this.#grids.push(this.#build(this.#layouts.length - 1));
  }

  /** The layout with these pieces, or the first one. */
  use(pieces?: readonly Piece[]): void {
    this.#layout = pieces ? this.#layouts.indexOf(pieces) : 0;
    this.mesh.geometry = this.#grids[this.#layout]!;
  }

  #build(layout: number): InstancedBufferGeometry {
    const { columns, from, to, rows } = this.#spec.grid[this.#quality];
    const position: number[] = [], index: number[] = [];
    rows.forEach((row, r) => {
      for (let c = 0; c <= columns; c++) {
        position.push(from + ((to - from) * c) / columns, row, 0);
        if (r === rows.length - 1 || c === columns) continue;
        const a = r * (columns + 1) + c, d = a + columns + 1;
        if ((r + c) % 2) index.push(a, a + 1, d, a + 1, d + 1, d); else index.push(a, a + 1, d + 1, a, d + 1, d);
      }
    });
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(position.length), 3));
    geometry.setIndex(index);
    const keep = this.#spec.thin ? { high: 1, medium: 0.7, low: 0.45 }[this.#quality] : 1;
    const pieces = this.#layouts[layout]!.filter((_, i) => (i * 0.618) % 1 < keep).flatMap((piece) => {
      // Nobody cuts the ideas.
      const both = !layout && !!this.#spec.cut && isCut(piece.x, piece.z, piece.size * 0.45), side = inSlice(piece.x, piece.z) ? 1 : 0;
      return (both ? [0, 1] : [side]).map((half) => ({ ...piece, cut: [half, both ? 1 : 0, piece.kind ?? 0] }));
    });
    geometry.setAttribute('aAt', new InstancedBufferAttribute(new Float32Array(pieces.flatMap((p) => [p.x, p.z, p.yaw, p.size])), 4));
    geometry.setAttribute('aSeed', new InstancedBufferAttribute(new Float32Array(pieces.flatMap((p) => [p.order, ...p.seeds])), 4));
    geometry.setAttribute('aCut', new InstancedBufferAttribute(new Float32Array(pieces.flatMap((p) => p.cut)), 3));
    geometry.instanceCount = pieces.length;
    geometry.boundingSphere = new Sphere(new Vector3(0, 0.2, -0.1), 0.6);
    return geometry;
  }

  setQuality(quality: Quality): void {
    for (const grid of this.#grids) grid.dispose();
    this.#quality = quality;
    this.#layouts.forEach((_, i) => { this.#grids[i] = this.#build(i); });
    this.mesh.geometry = this.#grids[this.#layout]!;
  }

  dispose(): void {
    for (const grid of this.#grids) grid.dispose();
    (this.mesh.material as { dispose(): void }).dispose();
    this.mesh.customDepthMaterial?.dispose();
  }
}

export const steps = (count: number, from: number, to: number): number[] => Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);
export const ring = (columns: number, rows: readonly number[]): Grid => ({ columns, from: -Math.PI, to: Math.PI, rows });
const ball = (columns: number, rows: number): Grid => ring(columns, steps(rows, 0, Math.PI));

/** Lump with a flat foot. rise and wide change with the state of each kind. */
export const lump = (state: string, height: string): string => /* glsl */ `
varying vec3 vAt3; varying float vHigh, vSoft, vEdge;
vec3 shape(vec3 q) {
  float rise = 1.0, wide = 1.0, soft = 0.0;
  ${state}
  float a = q.x, s = sin(q.y), c = cos(q.y);
  float r = aAt.w * lobes(a + aAt.z) * pow(max(s, 0.0), mix(0.62, 1.0, soft)) * wide;
  float tall = aAt.w * ${height} * (0.85 + 0.3 * aSeed.w);
  vec2 xz = vec2(cos(a), sin(a)) * r;
  // Torn, not cut: slopes to one side, with hollows.
  float torn = textureLod(uGrain, (aAt.xy + xz) / 0.05, 1.0).r - 0.5;
  // It ends as a lens lying on its own puddle.
  float y = tall * mix(c > 0.0 ? 0.35 + 0.65 * pow(c, 0.7) : 0.35 + 0.35 * c, max(c, 0.0) * max(c, 0.0) * (3.0 - 2.0 * max(c, 0.0)), soft) * (1.0 + (1.0 - 0.3 * soft) * 0.6 * torn * step(0.0, c) + dot(xz, vec2(aSeed.y - 0.5, aSeed.z - 0.5)) / aAt.w * 0.7 * (1.0 - soft));
  vHigh = mix(y / tall, 1.0, soft); vSoft = soft; vEdge = max(c, 0.0);
  vAt3 = vec3(aAt.x + xz.x, y, aAt.y + xz.y);
  float sink = 0.0006;
  #ifdef FOOD_DEPTH
    // A flat lens would draw bands of shadow on itself.
    sink += 0.0030 * soft;
  #endif
  return settle(vec3(xz.x, y * rise - sink, xz.y), 0.85);
}
`;

export const mozzarella = (pieces: readonly Piece[]): PieceSpec => ({
  key: 'mozzarella', pieces,
  grid: { high: ball(22, 10), medium: ball(18, 8), low: ball(13, 7) },
  varyings: '',
  shape: lump('float m = clamp(uMelt * 1.45 - aSeed.z * 0.45, 0.0, 1.0); soft = smoothstep(0.0, 0.30, m); rise = (1.0 - 0.35 * soft) * (1.0 - smoothstep(0.10, 0.66, m)); wide = 1.0 + 0.16 * soft;', '0.56'),
  pars: /* glsl */ `varying vec3 vAt3; varying float vHigh, vSoft, vEdge; uniform sampler2D uGrain;
    float reliefAt(vec3 p) { return texture2D(uGrain, p.xz / 0.05 + p.y * 9.0).r * 0.0013 + texture2D(uGrain, p.zx / 0.018 + p.y * 21.0).r * 0.0006; }`,
  colour: /* glsl */ `
    vec4 g1 = texture2D(uGrain, vAt3.xz / 0.05 + vAt3.y * 9.0), g2 = texture2D(uGrain, vAt3.zx / 0.018 + vAt3.y * 21.0);
    // Fresh curd: milk white, a little yellower in the folds, and wet all over.
    diffuseColor.rgb = mix(vec3(0.86, 0.82, 0.70), vec3(0.93, 0.915, 0.85), smoothstep(0.30, 0.62, g1.r)) * (0.95 + 0.08 * g2.r);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.76, 0.50, 0.27), vec3(0.88, 0.79, 0.60), smoothstep(0.0, 0.62, vEdge + 0.35 * (g1.r - 0.5))), vSoft);
    foodRough = mix(mix(0.09, 0.30, smoothstep(0.40, 0.66, g2.r * 0.5 + g1.b * 0.5)), 0.13, vSoft);
    foodSoft = mix(0.8, 0.55, vSoft); foodGlow = vec3(1.0, 0.82, 0.60);
    foodAo = mix(0.42, 1.0, smoothstep(0.0, 0.55, vHigh));
    vec3 relief = vec3(reliefAt(vAt3), reliefAt(vAt3 + dFdx(vAt3)), reliefAt(vAt3 + dFdy(vAt3))) * (0.85 - 0.1 * vSoft);`,
  normal: 'normal = bumped(normal, relief, faceDirection);',
});

export const spoonfuls = (pieces: readonly Piece[]): PieceSpec => ({
  key: 'spoonfuls', pieces,
  grid: { high: ball(24, 12), medium: ball(20, 10), low: ball(14, 8) },
  varyings: '',
  // Each one sinks into the pool as soon as it lands.
  shape: lump('float sunk = clamp((uDrop - aSeed.x - uFall) / 0.16, 0.0, 1.0); rise = 1.0 - sunk; wide = (1.0 + 0.5 * sunk) * step(sunk, 0.999);', '0.7'),
  pars: /* glsl */ `varying vec3 vAt3; varying float vHigh, vSoft, vEdge; uniform sampler2D uGrain;
    float reliefAt(vec3 p) { return texture2D(uGrain, p.xz / 0.04 + p.y * 14.0).r * 0.0013 + texture2D(uGrain, p.zx / 0.017 + p.y * 31.0).r * 0.00025; }`,
  colour: /* glsl */ `
    vec4 g1 = texture2D(uGrain, vAt3.xz / 0.03 + vAt3.y * 14.0), g2 = texture2D(uGrain, vAt3.zx / 0.012 + vAt3.y * 31.0);
    float pulp = smoothstep(0.38, 0.66, g2.r * 0.6 + g1.r * 0.4);
    diffuseColor.rgb = mix(vec3(0.30, 0.012, 0.005), vec3(0.47, 0.030, 0.009), pulp);
    foodRough = mix(0.12, 0.34, pulp); foodSoft = 0.55; foodGlow = vec3(1.0, 0.30, 0.12);
    foodAo = mix(0.5, 1.0, smoothstep(0.0, 0.5, vHigh));
    vec3 relief = vec3(reliefAt(vAt3), reliefAt(vAt3 + dFdx(vAt3)), reliefAt(vAt3 + dFdy(vAt3)));`,
  normal: 'normal = bumped(normal, relief, faceDirection);',
});

const SLICE = [0.0005, 0.34, 0.58, 0.77, 0.91, 1, 1.25];
export const pepperoni = (pieces: readonly Piece[], curl: { value: number }): PieceSpec => ({
  key: 'pepperoni', pieces, cut: true, doubleSided: true, uniforms: { uCurl: curl },
  grid: { high: ring(38, SLICE), medium: ring(28, [0.0005, 0.35, 0.65, 0.85, 0.96, 1, 1.25]), low: ring(20, [0.0005, 0.5, 0.85, 1, 1.25]) },
  varyings: 'varying vec4 vSlice; varying vec4 vWho;',
  shape: /* glsl */ `
    uniform float uCurl;
    vec3 shape(vec3 q) {
      float a = q.x, r = min(q.y, 1.0), side = clamp((q.y - 1.0) * 4.0, 0.0, 1.0);
      // They do not all cup at once, nor as much.
      float cup = clamp(uCurl * 1.5 - aSeed.y * 0.5, 0.0, 1.0) * (0.72 + 0.5 * aSeed.w);
      float outline = 1.0 + 0.022 * sin(2.0 * a + aSeed.z * 6.0) + 0.014 * sin(5.0 * a + aSeed.w * 9.0);
      float lip = 1.0 + 0.24 * sin(2.0 * a + aSeed.y * 6.283) + 0.17 * sin(3.0 * a + aSeed.z * 6.283) + 0.10 * sin(7.0 * a + aSeed.w * 6.283);
      float rad = aAt.w * outline * r * (1.0 - 0.13 * cup * r * r) * (1.0 - 0.03 * side);
      float y = 0.0016 - 0.0004 * smoothstep(0.93, 1.0, r) - 0.0013 * side + aAt.w * 0.40 * cup * lip * r * r * r - 0.0005 * cup;
      // The ideas lay it over cheese too, which is never flat.
      y += 0.0020 * uNear;
      vec2 xz = turn2(vec2(cos(a), sin(a)) * rad, aAt.z);
      vSlice = vec4(vec2(cos(a), sin(a)) * r * aAt.w, r, cup * lip); vWho = vec4(aSeed.yzw, side);
      return settle(vec3(xz.x, y, xz.y), 1.0 - 0.75 * cup);
    }`,
  pars: /* glsl */ `uniform sampler2D uGrain; uniform float uFat, uBrown, uNear; float pool;
    float reliefAt(vec2 p) { return texture2D(uGrain, p.yx / 0.0125 + vWho.z).r * 0.00034 + texture2D(uGrain, p / 0.034).r * 0.0006; }`,
  colour: /* glsl */ `
    vec2 at = vSlice.xy + vWho.xy * 0.37;
    vec4 g1 = texture2D(uGrain, at / 0.034), g2 = texture2D(uGrain, at.yx / 0.0125 + vWho.z), g3 = texture2D(uGrain, at / 0.0052);
    float r = vSlice.z;
    // Fat gathers in the bottom of the cup and drowns the grain of the meat.
    pool = uFat * (1.0 - smoothstep(0.30, 0.72, r + 0.26 * (g1.r - 0.5) + mix(0.12, 0.46, uNear) * (vWho.x - 0.5)));
    // Coarse mince: specks of fat of every size between dark lean meat.
    float marble = smoothstep(0.55, 0.66, g2.r * 0.70 + g3.r * 0.12 + g1.r * 0.18);
    vec3 lean = mix(vec3(0.27, 0.022, 0.012), vec3(0.37, 0.042, 0.018), g1.b);
    vec3 fatty = mix(vec3(0.56, 0.27, 0.17), vec3(0.62, 0.20, 0.045), uFat);
    diffuseColor.rgb = mix(lean, fatty, marble * 0.85 * (1.0 - 0.5 * uFat) * (1.0 - 0.85 * pool));
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 0.50, 0.42), uBrown);
    // The lip stands closest to the grill.
    float burn = uBrown * smoothstep(0.70, 1.0, r + 0.16 * (g1.r - 0.5) + 0.05 * vSlice.w);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.020, 0.010), burn * 0.88);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.40, 0.085, 0.012), 0.80 * pool);
    // The outside of the cup is dry meat.
    if (!gl_FrontFacing) { pool = 0.0; diffuseColor.rgb = mix(lean, vec3(0.10, 0.022, 0.011), 0.35 + 0.5 * burn); }
    foodRough = mix(mix(0.42, 0.30, marble), 0.26, uFat) + 0.2 * burn;
    foodRough = mix(foodRough, 0.045, pool);
    foodSoft = 0.3; foodGlow = vec3(1.0, 0.36, 0.16);
    foodAo = mix(1.0, 0.45, vWho.w) * mix(1.0, 0.72 + 0.28 * r * r, clamp(vSlice.w, 0.0, 1.0));
    vec3 relief = vec3(reliefAt(at), reliefAt(at + dFdx(at)), reliefAt(at + dFdy(at))); relief *= 1.0 - 0.8 * pool;`,
  // Liquid fat is level whatever the meat does.
  normal: 'normal = normalize(mix(bumped(normal, relief, faceDirection), (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, 0.8 * pool));',
});

export const leaf = (across: number, along: number): Grid => ({ columns: across, from: -1, to: 1, rows: steps(along, 0, Math.PI).map((a) => (1 - Math.cos(a)) / 2) });
export const basil = (pieces: readonly Piece[], wilt: { value: number }): PieceSpec => ({
  key: 'basil', pieces, cut: true, uniforms: { uWilt: wilt }, doubleSided: true,
  grid: { high: leaf(10, 14), medium: leaf(8, 10), low: leaf(6, 8) },
  varyings: 'varying vec3 vLeaf; varying vec3 vWho;',
  shape: /* glsl */ `
    uniform float uWilt;
    vec3 shape(vec3 q) {
      float u = q.x, v = clamp(q.y, 0.0, 1.0), size = aAt.w * (0.94 - 0.14 * uWilt);
      float wide = size * (0.62 + 0.12 * aSeed.y) * pow(max(sin(PI * pow(v, 0.82)), 0.0), mix(0.75, 1.75, v)) * (1.0 - 0.14 * uWilt);
      // Blistered between the veins, folded along the middle, tip bent down.
      float ruffle = sin(v * 9.0 + aSeed.z * 6.0 + 2.5 * u) * (0.05 + 0.08 * uWilt) * u * u * sin(PI * v);
      float quilt = 0.045 * sin(v * 15.0 - abs(u) * 5.0) * abs(u) * (1.0 - abs(u));
      float y = size * ((0.17 + 0.10 * uWilt) * u * u * (0.5 + 0.7 * aSeed.w) * sin(PI * v) + ruffle + quilt - 0.22 * (v - 0.45) * (v - 0.45) + 0.04) + 0.0014;
      vec2 xz = turn2(vec2((v - 0.5) * 2.0 * size + 0.12 * size * u * u * sin(PI * v), u * wide), aAt.z);
      vLeaf = vec3(u, v, size); vWho = aSeed.yzw;
      // Under the mozzarella: melted cheese runs over parts of the leaf.
      vec3 p = settle(vec3(xz.x, y, xz.y), 1.0);
      p.y -= 0.6 * uWilt * cheeseAt(texture2D(uCheeseMap, mapUv(aAt.xy + xz)), texture2D(uBase, mapUv(aAt.xy + xz)).a);
      return p;
    }`,
  pars: 'uniform sampler2D uGrain; uniform float uWilt;',
  colour: /* glsl */ `
    float u = vLeaf.x, v = vLeaf.y;
    vec4 g1 = texture2D(uGrain, vec2(u * 0.4 + vWho.x, v + vWho.y));
    float stem = exp(-u * u * 900.0 * (0.3 + v));
    float veins = pow(0.5 + 0.5 * sin((v * 1.0 - abs(u) * 0.24) * 50.0), 14.0) * smoothstep(1.0, 0.3, abs(u));
    diffuseColor.rgb = mix(vec3(0.035, 0.125, 0.012), vec3(0.085, 0.215, 0.022), g1.r * 0.7 + 0.3 * vWho.z);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.32, 0.07), 0.45 * max(stem, 0.55 * veins));
    if (!gl_FrontFacing) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.22, 0.07), 0.6);
    float singed = uWilt * smoothstep(0.42, 0.95, 0.62 * abs(u) + 0.35 * v + 0.6 * (g1.b - 0.4));
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.50, 0.42), uWilt);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.035, 0.022, 0.008), 0.85 * singed);
    foodRough = mix(0.42, 0.56, g1.r); foodSoft = 0.8; foodGlow = vec3(0.75, 1.0, 0.25);
    float relief0 = -(stem * 0.0003 + veins * 0.00010) + g1.r * 0.0004;
    vec3 relief = vec3(relief0, relief0 + dFdx(relief0), relief0 + dFdy(relief0));`,
  normal: 'normal = bumped(normal, relief, faceDirection);',
});

/** Grated in fine shreds. */
export const parmesan = (pieces: readonly Piece[]): PieceSpec => ({
  key: 'parmesan', pieces, thin: true, shadow: false,
  grid: { high: ball(4, 3), medium: ball(4, 3), low: ball(4, 3) },
  varyings: 'varying vec3 vCrumb;',
  shape: /* glsl */ `
    vec3 shape(vec3 q) {
      // The last to go on in the ideas, so it keeps some body.
      float s = sin(q.y), melted = uMelt * (1.0 - 0.4 * uNear);
      vec3 l = vec3(cos(q.y), sin(q.x) * s, cos(q.x) * s) * vec3(1.0, 0.13, 0.20 + 0.16 * aSeed.y) * aAt.w;
      float bent = l.x / aAt.w;
      l.y += aAt.w * 0.26 * (aSeed.z - 0.3) * bent * bent * (1.0 - melted);
      l.y = l.y * mix(1.0, 0.25, melted) + mix(0.0007, -0.0002, melted);
      l.xz = turn2(l.xz * (1.0 + 0.15 * melted), aAt.z);
      vCrumb = aSeed.yzw;
      return settle(l, 0.9);
    }`,
  pars: 'uniform float uMelt, uBrown;',
  colour: /* glsl */ `
    diffuseColor.rgb = mix(vec3(0.86, 0.72, 0.42), vec3(0.88, 0.79, 0.55), vCrumb.x);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.55, 0.24), 0.7 * uMelt);
    float gilt = uBrown * smoothstep(0.1, 0.8, vCrumb.y);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.74, 0.42, 0.12), vec3(0.36, 0.13, 0.03), smoothstep(0.7, 1.0, vCrumb.y)), gilt);
    foodRough = mix(0.62, 0.32, uMelt); foodSoft = 0.6; foodGlow = vec3(1.0, 0.75, 0.4);`,
});

/** A clove cut along: a thin tear, clear and soft, golden where the oven caught its edge. */
export const garlic = (): PieceSpec => ({
  key: 'garlic', pieces: [],
  grid: { high: ring(22, [0.0005, 0.45, 0.78, 0.93, 1, 1.25]), medium: ring(18, [0.0005, 0.6, 0.9, 1, 1.25]), low: ring(14, [0.0005, 0.8, 1, 1.25]) },
  varyings: 'varying vec4 vClove; varying vec2 vWho;',
  shape: /* glsl */ `
    vec3 shape(vec3 q) {
      float a = q.x, r = min(q.y, 1.0), side = clamp((q.y - 1.0) * 4.0, 0.0, 1.0);
      // Pointed at the tip, blunt at the root, one flank rounder than the other.
      float x = cos(a), y = sin(a), flank = 0.5 + 0.5 * y, wide = (0.40 + 0.20 * aSeed.y) * (1.0 - 0.20 * x) * mix(1.0, 0.45 + 0.5 * aSeed.w, flank * flank) * (1.0 + 0.07 * sin(3.0 * a + aSeed.z * 9.0) + 0.05 * sin(5.0 * a + aSeed.y * 20.0));
      vec2 at = vec2(x * (1.0 + 0.06 * pow(max(x, 0.0), 6.0)), y * wide) * r;
      // The inner flank is hollow, the outer one round.
      at.y -= (0.10 + 0.22 * aSeed.w) * at.x * at.x;
      vec2 xz = turn2(at * aAt.w * (1.0 - 0.05 * side), aAt.z);
      // It curls as it dries.
      float bend = aAt.w * (0.05 + 0.22 * aSeed.y) * (at.x * at.x * 0.8 + at.y * at.y * 0.9 - 0.12 + 0.3 * (aSeed.z - 0.5) * at.x);
      vClove = vec4(at, r, side); vWho = aSeed.yz;
      return settle(vec3(xz.x, 0.0010 * (1.0 - 0.35 * smoothstep(0.8, 1.0, r)) - 0.0012 * side + bend, xz.y), 0.8);
    }`,
  pars: 'uniform sampler2D uGrain;',
  colour: /* glsl */ `
    vec4 g1 = texture2D(uGrain, vClove.xy * 0.31 + vWho), g2 = texture2D(uGrain, vClove.yx * 1.3 + vWho.yx);
    diffuseColor.rgb = mix(vec3(0.80, 0.60, 0.29), vec3(0.88, 0.76, 0.48), g1.r);
    // The sprout in the middle, and what is under so thin a slice.
    float sprout = exp(-pow(vClove.y * 9.0, 2.0)) * smoothstep(0.85, 0.2, abs(vClove.x - 0.05));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.70, 0.62, 0.27), 0.45 * sprout);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.30, 0.085), clamp(0.70 * smoothstep(0.62, 0.30, g1.b) + 0.18, 0.0, 1.0));
    float toast = smoothstep(0.52, 0.98, vClove.z + 0.42 * (g1.g - 0.5) + 0.30 * (vWho.x - 0.45));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.27, 0.050), 0.9 * toast);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.25, 0.075, 0.018), 0.85 * smoothstep(0.90, 1.10, vClove.z + 0.42 * (g2.g - 0.5) + 0.25 * (vWho.y - 0.4)));
    foodRough = mix(0.20, 0.42, toast); foodSoft = 0.85; foodGlow = vec3(1.0, 0.82, 0.46); foodAo = mix(1.0, 0.5, vClove.w);
    float r0 = 0.0003 * g2.r - 0.0002 * sprout;
    vec3 relief = vec3(r0, r0 + dFdx(r0), r0 + dFdy(r0));`,
  normal: 'normal = bumped(normal, relief, faceDirection);',
});

/** Oregano: small leaves, whole and broken, that have dried in the oven. */
export const herbs = (): PieceSpec => ({
  key: 'herbs', pieces: [], thin: true, shadow: false, doubleSided: true,
  grid: { high: leaf(2, 4), medium: leaf(2, 4), low: leaf(2, 3) },
  varyings: 'varying vec4 vHerb;',
  shape: /* glsl */ `
    vec3 shape(vec3 q) {
      float u = q.x, v = clamp(q.y, 0.0, aSeed.w > 0.72 ? 0.6 : 1.0), size = aAt.w;
      float wide = size * (0.42 + 0.22 * aSeed.y) * sin(PI * pow(v, 0.8));
      vec3 l = vec3((v - 0.5) * 2.0 * size, size * ((0.32 * aSeed.y + 0.1) * u * u * sin(PI * v) + (aSeed.z - 0.35) * 0.8 * (v - 0.5) * (v - 0.5)) + 0.0007, u * wide);
      l.xz = turn2(l.xz, aAt.z);
      vHerb = vec4(u, v, aSeed.yz);
      return settle(l, 1.0);
    }`,
  colour: /* glsl */ `
    diffuseColor.rgb = mix(vec3(0.030, 0.046, 0.007), vec3(0.090, 0.108, 0.020), vHerb.z);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.038, 0.010), smoothstep(0.45, 0.9, vHerb.w));
    diffuseColor.rgb *= 1.0 + 0.5 * exp(-vHerb.x * vHerb.x * 30.0);
    foodRough = 0.6; foodSoft = 0.3; foodGlow = vec3(0.8, 1.0, 0.3);`,
});

export const salt = (pieces: readonly Piece[], gone: { value: number }): PieceSpec => ({
  key: 'salt', pieces, thin: true, shadow: false, transparent: true, uniforms: { uGone: gone },
  grid: { high: ball(5, 3), medium: ball(5, 3), low: ball(4, 3) },
  varyings: 'varying vec3 vCrumb;',
  shape: /* glsl */ `
    uniform float uGone;
    vec3 shape(vec3 q) {
      float s = sin(q.y), size = aAt.w * (1.0 - smoothstep(0.0, 1.0, uGone * 1.6 - 0.6 * aSeed.y));
      // Flakes, splinters and grains: each axis has its own length, and no corner is square.
      float chip = 1.0 + 0.45 * sin(q.x * 2.0 + aSeed.y * 40.0) * s + 0.3 * sin(q.x * 3.0 + q.y * 2.0 + aSeed.z * 40.0);
      vec3 l = vec3(cos(q.x) * s * (0.55 + 0.9 * aSeed.y), cos(q.y) * (0.30 + 0.55 * aSeed.z), sin(q.x) * s * (0.45 + 0.7 * aSeed.w)) * size * chip;
      l.xy = turn2(l.xy, (aSeed.w - 0.5) * 1.2);
      l.xz = turn2(l.xz, aAt.z); l.y += size * 0.25;
      vCrumb = vec3(aSeed.y, l.y / max(size, 1e-6), aSeed.w);
      return settle(l, 0.0);
    }`,
  colour: /* glsl */ `
    // Wet crystals: what is under them shows through, more at the foot than at the top.
    diffuseColor = vec4(mix(vec3(0.80, 0.62, 0.56), vec3(0.92, 0.90, 0.88), smoothstep(0.0, 0.7, vCrumb.y)), mix(0.34, 0.78, smoothstep(-0.1, 0.8, vCrumb.y + 0.4 * (vCrumb.x - 0.5))));
    foodRough = mix(0.12, 0.4, vCrumb.z); foodSoft = 0.9; foodGlow = vec3(1.0, 0.92, 0.88);`,
});

/** The thread of oil on its way down. uThread: landing point, then the part of its length that exists. */
export const thread = (uniform: { value: unknown }): PieceSpec => ({
  key: 'thread', uniforms: { uThread: uniform },
  pieces: [{ x: 0, z: 0, yaw: 0, size: 0.0009, order: 0, seeds: [0.5, 0.5, 0.5] }],
  grid: { high: ring(8, steps(40, 0, 1)), medium: ring(6, steps(28, 0, 1)), low: ring(5, steps(18, 0, 1)) },
  varyings: '',
  shape: /* glsl */ `
    uniform vec4 uThread;
    vec3 shape(vec3 q) {
      float v = mix(uThread.z, uThread.w, clamp(q.y, 0.0, 1.0)), tip = smoothstep(0.0, 0.05, q.y);
      // It thins as it falls, and swells where it lands.
      float r = aAt.w * (0.75 + 1.1 * v + 0.9 * exp(-v * 90.0) + 0.12 * sin(v * 60.0)) * tip;
      vec3 middle = vec3(uThread.x + 0.006 * sin(v * 7.0) * v, surfaceAt(uThread.xy) + 0.42 * v, uThread.y - 0.36 * v * v - 0.02 * v);
      // Angle runs backwards because the rows climb instead of falling.
      return middle + vec3(cos(q.x), 0.0, -sin(q.x)) * r;
    }`,
  colour: 'diffuseColor.rgb = vec3(0.66, 0.45, 0.075); foodRough = 0.04; foodSoft = 1.0; foodGlow = vec3(1.0, 0.8, 0.3);',
});

/** Two rows in the middle, where it breaks: both close there, and nothing shows between them. */
const halves = (count: number): number[] => [...steps(count, 0, 0.49999), ...steps(count, 0.50001, 1)];
/** Cheese that stretches between the pizza and the slice until it gives way, and both ends shrink back into it. */
export const strands = (pieces: readonly Piece[]): PieceSpec => ({
  key: 'strands', pieces,
  grid: { high: ring(9, halves(20)), medium: ring(7, halves(14)), low: ring(5, halves(10)) },
  varyings: 'varying float vThin;',
  shape: /* glsl */ `
    vec3 shape(vec3 q) {
      vec3 a = vec3(aAt.x, surfaceAt(aAt.xy) - 0.0014, aAt.y), b = moved(a, 1.0);
      float v = clamp(q.y, 0.0, 1.0), far = distance(a, b), snap = mix(0.020, 0.039, aSeed.z);
      // gone: 0 whole, 1 back inside the cheese. loose: how much of the pull has left it.
      float gone = smoothstep(snap, snap + 0.013, far), loose = smoothstep(0.0, 0.07, gone), end = 1.0 - abs(v * 2.0 - 1.0);
      float s = v < 0.5 ? v : 1.0 - v, hang = min(far * 0.34, 0.0046 + 0.0014 * aSeed.w) * smoothstep(0.0, 0.004, far);
      // Whole, it sags like a chain, short of the table. Broken, each half swings down under its own end and gets shorter.
      float kept = s * far * (1.0 - gone) * 0.92;
      float out0 = mix(s, kept * (0.72 - 0.42 * end) / far, loose), down = mix(hang * 4.0 * s * (1.0 - s), kept * (0.35 + 0.65 * end), loose);
      vec3 p = mix(a, b, v < 0.5 ? out0 : 1.0 - out0);
      float near = min(s, 1.0 - s), root0 = exp(-near * far * 330.0);
      float r = aAt.w * (mix(0.8, 0.17, smoothstep(0.002, 0.034, far)) + 0.95 * root0) * (1.0 - smoothstep(0.6, 1.0, gone));
      // A rounded drop at each loose end.
      if (gone > 0.0 && end > 0.999) r = 0.0;
      r *= mix(1.0, sqrt(max(1.0 - pow(end, 8.0), 0.0)) * (1.0 + 1.1 * smoothstep(0.5, 0.9, end)), loose);
      // Its foot spreads flat inside the puddle.
      p.y = max(p.y - down - 0.9 * r * root0, 0.0012);
      vThin = near * far * 330.0;
      vec2 along = normalize(b.xz - a.xz + 1e-6);
      return p + vec3(-along.y * cos(q.x), (1.0 - 0.6 * root0) * sin(q.x), along.x * cos(q.x)) * r * step(0.0004, far);
    }`,
  colour: `diffuseColor.rgb = mix(vec3(0.86, 0.72, 0.48), vec3(0.80, 0.58, 0.31), smoothstep(0.3, 2.5, vThin)); foodRough = 0.16; foodSoft = 0.9; foodGlow = vec3(1.0, 0.78, 0.50);`,
});
