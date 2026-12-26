import type { Piece } from './layout';
import { ring, steps, type PieceSpec } from './pieces';

/**
 * Toppings that only the ideas use. Each family is one shader and one draw call; `Piece.kind` tells its members apart.
 * They are built after the pizza is on the page, so they cost nothing at the start.
 */
export const ROUND = { potato: 0, courgette: 1, aubergine: 2, cherry: 3, olive: 4 } as const;
export const SLAB = { mushroom: 0, artichoke: 1 } as const;
export const STRIP = { anchovy: 0, onion: 1, pepper: 2, rosemary: 3 } as const;
export const HAM = { fresh: 0, baked: 1 } as const;

const NOISE = /* glsl */ `uniform sampler2D uGrain; uniform float uBrown;`;
/** Seeds lying towards the middle, one per cell at most. */
const SEEDS = /* glsl */ `
  float seeds(vec2 at, float cells, float share, vec2 who) {
    vec2 g = at * cells, cell = floor(g);
    vec3 h = fract(sin(vec3(dot(cell + who, vec2(127.1, 311.7)), dot(cell + who, vec2(269.5, 183.3)), dot(cell + who, vec2(419.2, 371.9)))) * 43758.5);
    vec2 d = g - cell - 0.5 - (h.xy - 0.5) * 0.45, out0 = normalize((cell + 0.5) / cells + 1e-4);
    float e = length(vec2(dot(d, out0) / 0.30, dot(d, vec2(-out0.y, out0.x)) / 0.17)), w = max(fwidth(g.x) + fwidth(g.y), 0.02) * 2.5;
    return smoothstep(1.0 + w, 1.0 - w, e) * step(h.z, share);
  }`;
const BUMP = 'normal = bumped(normal, relief, faceDirection);';
const RELIEF = 'vec3 relief = vec3(r0, r0 + dFdx(r0), r0 + dFdy(r0));';
const is = (kind: number): string => `abs(kind - ${kind.toFixed(1)}) < 0.5`;
const none: readonly Piece[] = [];

/** Everything that is cut across: potato, courgette, aubergine, halves of cherry tomato and rings of olive. */
export const rounds = (): PieceSpec => ({
  key: 'rounds', pieces: none,
  grid: { high: ring(24, [0.0005, 0.35, 0.7, 1, 1.08, 1.17, 1.25]), medium: ring(22, [0.0005, 0.45, 0.8, 1, 1.12, 1.25]), low: ring(16, [0.0005, 0.6, 1, 1.12, 1.25]) },
  varyings: 'varying vec4 vRound; varying vec4 vWho;',
  shape: /* glsl */ `
    vec3 shape(vec3 q) {
      float a = q.x, r = min(q.y, 1.0), side = clamp((q.y - 1.0) * 4.0, 0.0, 1.0), kind = aCut.z, size = aAt.w;
      float out0 = 1.0 + 0.035 * sin(2.0 * a + aSeed.z * 6.0) + 0.020 * sin(5.0 * a + aSeed.w * 9.0), rad = r, y = 0.0;
      vec2 flat0 = vec2(cos(a), sin(a));
      if (${is(ROUND.potato)}) {
        // So thin that it takes any shape, one over another.
        y = 0.0010 + 0.0030 * aSeed.x + size * r * r * (0.07 * sin(2.0 * a + aSeed.y * 6.283) + 0.05 * sin(3.0 * a + aSeed.w * 6.283) + 0.05) - 0.0011 * side;
        flat0.y *= 0.86 + 0.12 * aSeed.w;
      } else if (${is(ROUND.cherry)}) {
        // Cut face up, resting on its skin.
        y = size * mix(0.62 + 0.035 * (1.0 - r * r) - 0.05 * smoothstep(0.9, 1.0, r), 0.0, 1.0 - sqrt(max(1.0 - side * side, 0.0)));
        rad = r * (1.0 - 0.75 * side * side * side);
        vec2 lean = vec2(aSeed.y - 0.5, aSeed.z - 0.5) * 0.7;
        y += dot(flat0 * rad, lean) * size * 0.5 * (1.0 - side);
      } else if (${is(ROUND.olive)}) {
        rad = mix(0.40, 1.0, r) - 0.10 * side;
        y = size * (0.18 + 0.52 * sin(3.14159 * clamp(0.10 + 0.72 * r, 0.0, 1.0))) * (1.0 - side) - 0.0006;
        flat0.y *= 0.88 + 0.1 * aSeed.w;
      } else {
        // Roasted before, so its edge has shrunk and curls.
        y = 0.0021 - 0.0006 * smoothstep(0.88, 1.0, r) - 0.0020 * side + size * r * r * (0.05 + 0.06 * sin(2.0 * a + aSeed.y * 6.283));
        flat0.y *= 0.82 + 0.16 * aSeed.w;
      }
      vec2 local = flat0 * rad;
      vec2 xz = turn2(local * out0 * size, aAt.z);
      vRound = vec4(local, r, side); vWho = vec4(aSeed.yzw, kind);
      vec3 p = settle(vec3(xz.x, y, xz.y), ${is(ROUND.cherry)} || ${is(ROUND.olive)} ? 0.0 : 0.85);
      // The mozzarella went on after them and has run over their edges.
      if (${is(ROUND.potato)}) p.y -= 0.95 * cheeseAt(texture2D(uCheeseMap, mapUv(aAt.xy + xz)), texture2D(uBase, mapUv(aAt.xy + xz)).a);
      return p;
    }`,
  pars: NOISE + SEEDS,
  colour: /* glsl */ `
    float kind = vWho.w, r = vRound.z, r0 = 0.0;
    vec2 at = vRound.xy;
    vec4 g1 = texture2D(uGrain, at * 0.33 + vWho.xy), g2 = texture2D(uGrain, at.yx * 1.05 + vWho.yz);
    foodAo = 1.0 - 0.45 * vRound.w;
    if (${is(ROUND.potato)}) {
      vec3 c = mix(vec3(0.80, 0.63, 0.30), vec3(0.87, 0.75, 0.46), g1.r);
      float gold = smoothstep(0.55, 1.15, r + 0.85 * (g1.b - 0.5) + 0.45 * (vWho.x - 0.5));
      c = mix(c, vec3(0.70, 0.39, 0.095), 0.80 * gold);
      c = mix(c, vec3(0.36, 0.15, 0.040), 0.75 * smoothstep(0.98, 1.16, r + 0.75 * (g1.g - 0.5) + 0.35 * (vWho.y - 0.5)));
      c = mix(c, vec3(0.62, 0.30, 0.07), 0.15 * smoothstep(0.50, 0.75, g2.r));
      foodAo *= 1.0 - 0.18 * smoothstep(0.90, 1.0, r);
      diffuseColor.rgb = c; foodRough = mix(0.17, 0.34, gold); foodSoft = 0.85; foodGlow = vec3(1.0, 0.80, 0.36); r0 = 0.0004 * g2.r;
    } else if (${is(ROUND.courgette)}) {
      vec3 c = mix(vec3(0.58, 0.57, 0.27), vec3(0.72, 0.67, 0.38), g1.r);
      // Three beds of seeds around the middle.
      float a = atan(at.y, at.x), bed = smoothstep(0.62, 0.48, r) * (0.6 + 0.4 * cos(3.0 * a + vWho.x * 6.0));
      float seed = seeds(at, 8.5, 0.62, vWho.xy) * smoothstep(0.62, 0.52, r) * smoothstep(0.12, 0.22, r);
      c = mix(c, vec3(0.62, 0.60, 0.22), 0.5 * bed); c = mix(c, vec3(0.80, 0.72, 0.44), 0.6 * seed);
      float grilled = smoothstep(0.42, 0.85, g1.b + 0.25 * r + 0.15 * (vWho.y - 0.5));
      c = mix(c, vec3(0.42, 0.23, 0.055), 0.7 * grilled);
      float rind = max(smoothstep(0.90, 0.96, r), vRound.w);
      c = mix(c, mix(vec3(0.028, 0.095, 0.014), vec3(0.075, 0.18, 0.030), g2.r), rind);
      diffuseColor.rgb = c; foodRough = mix(0.30, 0.42, grilled); foodSoft = 0.65; foodGlow = vec3(0.9, 1.0, 0.4); r0 = 0.0003 * g2.r - 0.0002 * seed;
    } else if (${is(ROUND.aubergine)}) {
      vec3 c = mix(vec3(0.55, 0.40, 0.19), vec3(0.72, 0.57, 0.31), g1.r);
      float seed = seeds(at, 13.0, 0.55, vWho.xy) * smoothstep(0.80, 0.66, r) * smoothstep(0.18, 0.32, r);
      c = mix(c, vec3(0.40, 0.25, 0.095), 0.5 * seed);
      float grilled = smoothstep(0.34, 0.82, g1.b + 0.22 * r + 0.18 * (vWho.y - 0.5));
      c = mix(c, vec3(0.27, 0.13, 0.040), 0.75 * grilled);
      float rind = max(smoothstep(0.90, 0.95, r), vRound.w);
      c = mix(c, mix(vec3(0.030, 0.008, 0.026), vec3(0.075, 0.020, 0.058), g2.r), rind);
      diffuseColor.rgb = c; foodRough = mix(0.42, 0.26, rind); foodSoft = 0.45 * (1.0 - rind); foodGlow = vec3(1.0, 0.75, 0.4); r0 = 0.0006 * g2.r - 0.0003 * seed;
    } else if (${is(ROUND.cherry)}) {
      // Raw: firm wall, wet jelly in two or three chambers, pale seeds.
      float a = atan(at.y, at.x) + vWho.x * 6.283, count = vWho.y > 0.5 ? 3.0 : 2.0;
      float wall = smoothstep(0.10, 0.26, abs(sin(0.5 * count * a)) * r) * smoothstep(0.80, 0.70, r) * smoothstep(0.12, 0.22, r);
      vec3 c = mix(vec3(0.58, 0.036, 0.012), vec3(0.67, 0.075, 0.022), g1.r);
      c = mix(c, vec3(0.36, 0.020, 0.005), 0.85 * wall);
      float seed = wall * seeds(at, 6.5, 0.75, vWho.xy);
      c = mix(c, vec3(0.86, 0.62, 0.27), 0.75 * seed);
      float rind = max(smoothstep(0.92, 0.97, r), vRound.w);
      c = mix(c, vec3(0.62, 0.020, 0.008), rind);
      diffuseColor.rgb = c; foodRough = mix(0.16, 0.07, max(wall, rind)); foodShine = 0.055; foodSoft = 0.5; foodGlow = vec3(1.0, 0.22, 0.08); r0 = 0.0004 * seed - 0.0008 * wall;
    } else {
      vec3 c = mix(vec3(0.020, 0.012, 0.014), vec3(0.060, 0.030, 0.028), g1.r);
      // The cut inside is browner than the skin.
      c = mix(vec3(0.115, 0.060, 0.034), c, smoothstep(0.05, 0.35, r));
      diffuseColor.rgb = c; foodRough = mix(0.34, 0.17, r); foodShine = 0.05; foodSoft = 0.1; r0 = 0.0002 * g2.r;
    }
    ${RELIEF}`,
  normal: BUMP,
});

/** Things sliced along, thin: the mushroom keeps its cap and stem, the artichoke its leaves. */
export const slabs = (): PieceSpec => ({
  key: 'slabs', pieces: none,
  grid: { high: ring(44, [0.0005, 0.4, 0.75, 0.94, 1, 1.25]), medium: ring(36, [0.0005, 0.5, 0.92, 1, 1.25]), low: ring(28, [0.0005, 0.7, 1, 1.25]) },
  varyings: 'varying vec4 vSlab; varying vec4 vWho;',
  shape: /* glsl */ `
    float mushroom(vec2 d) {
      float cap = 1.0 / length(vec2(d.x / (0.94 + 0.10 * aSeed.y), d.y / (0.72 + 0.14 * aSeed.z)));
      if (d.y < 0.0) cap = min(cap, 0.17 / max(-d.y, 1e-3));
      float stem = d.y < 0.0 ? min((0.23 + 0.09 * aSeed.w) / max(abs(d.x), 1e-3), (0.72 + 0.26 * aSeed.y) / max(-d.y, 1e-3)) : 0.0;
      return max(cap, stem);
    }
    float artichoke(vec2 d) {
      float a = atan(d.x, d.y), bulb = 0.60 + 0.42 * exp(-a * a * 2.2);
      // Tips of leaves around the top, a flat cut heart below.
      bulb *= 1.0 + 0.16 * (abs(sin(a * 4.0 + aSeed.y)) - 0.5) * smoothstep(2.0, 1.1, abs(a));
      float stalk = d.y < 0.0 ? min(0.20 / max(abs(d.x), 1e-3), (0.62 + 0.25 * aSeed.z) / max(-d.y, 1e-3)) : 0.0;
      return max(d.y < 0.0 ? min(bulb, 0.40 / max(-d.y, 1e-3)) : bulb, stalk);
    }
    vec3 shape(vec3 q) {
      float r = min(q.y, 1.0), side = clamp((q.y - 1.0) * 4.0, 0.0, 1.0), size = aAt.w, kind = aCut.z;
      vec2 d = vec2(cos(q.x), sin(q.x)), at = d * r * (kind < 0.5 ? mushroom(d) : artichoke(d));
      float bend = size * ((0.04 + 0.13 * aSeed.w) * at.x * at.x + (aSeed.z - 0.4) * 0.16 * at.y * at.y);
      vec2 xz = turn2(at * size * (1.0 - 0.04 * side), aAt.z);
      vSlab = vec4(at, r, side); vWho = vec4(aSeed.yzw, kind);
      vec3 p = settle(vec3(xz.x, 0.0019 - 0.0005 * smoothstep(0.9, 1.0, r) - 0.0019 * side + bend, xz.y), 0.75);
      return p;
    }`,
  pars: NOISE,
  colour: /* glsl */ `
    vec2 at = vSlab.xy; float r = vSlab.z, r0;
    vec4 g1 = texture2D(uGrain, at * 0.31 + vWho.xy), g2 = texture2D(uGrain, at.yx * 0.95 + vWho.yz);
    vec3 c;
    if (vWho.w < 0.5) {
      c = mix(vec3(0.74, 0.60, 0.39), vec3(0.86, 0.76, 0.57), g1.r);
      // Dark gills hang inside the cap, at both sides of the stem.
      float gills = smoothstep(-0.18, -0.10, at.y) * smoothstep(0.16, 0.03, at.y + 0.22 * at.x * at.x) * smoothstep(0.20, 0.32, abs(at.x));
      c = mix(c, vec3(0.20, 0.105, 0.050) * (0.7 + 0.6 * g2.r), 0.90 * gills);
      float rind = smoothstep(0.88, 0.97, r) * step(-0.05, at.y);
      c = mix(c, vec3(0.43, 0.25, 0.115), 0.85 * max(rind, 0.6 * vSlab.w));
      // Browned in a dry pan.
      c = mix(c, vec3(0.50, 0.27, 0.090), 0.75 * smoothstep(0.46, 0.68, g1.b + 0.12 * r + 0.12 * (vWho.x - 0.5)));
      foodRough = 0.36; foodSoft = 0.6; foodGlow = vec3(1.0, 0.78, 0.48); r0 = 0.0004 * g2.r - 0.0006 * gills;
    } else {
      float a = atan(at.x, at.y), layer = r * 3.6 - 0.62 * abs(sin(a * 4.0 + vWho.x + 1.57 * floor(r * 3.6))) + 0.5 * (g1.r - 0.5);
      // Leaf over leaf: a soft dark step where one ends.
      float seam = smoothstep(0.45, 0.88, fract(layer)) * smoothstep(1.0, 0.90, fract(layer)) * smoothstep(0.20, 0.45, r) * step(-0.38, at.y) * (0.4 + 0.9 * g1.b);
      c = mix(vec3(0.60, 0.50, 0.235), vec3(0.285, 0.255, 0.080), smoothstep(0.15, 0.80, r + 0.3 * (g1.g - 0.5)));
      c = mix(c, vec3(0.17, 0.155, 0.040), 0.75 * seam);
      // The fuzzy heart.
      c = mix(c, vec3(0.70, 0.56, 0.30), 0.7 * smoothstep(0.34, 0.10, length(at - vec2(0.0, 0.05))));
      c = mix(c, vec3(0.29, 0.155, 0.040), 0.85 * smoothstep(0.80, 1.06, r + 0.5 * (g1.b - 0.5) + 0.2 * max(at.y, 0.0)));
      foodRough = 0.34; foodSoft = 0.55; foodGlow = vec3(1.0, 0.86, 0.36); r0 = 0.0003 * g2.r - 0.0009 * seam;
    }
    diffuseColor.rgb = c; foodAo = 1.0 - 0.45 * vSlab.w;
    ${RELIEF}`,
  normal: BUMP,
});

/** A slice of cooked ham, so thin that it falls in frills. */
export const ham = (): PieceSpec => ({
  key: 'ham', pieces: none, doubleSided: true,
  grid: { high: { columns: 8, from: -1, to: 1, rows: steps(34, 0, 1) }, medium: { columns: 7, from: -1, to: 1, rows: steps(26, 0, 1) }, low: { columns: 5, from: -1, to: 1, rows: steps(20, 0, 1) } },
  varyings: 'varying vec4 vHam; varying vec4 vWho;',
  shape: /* glsl */ `
    vec3 shape(vec3 q) {
      // Gathered at one end like a skirt: the folds start there and open towards a frilled edge.
      float u = q.x, v = q.y, size = aAt.w, far = 0.015 + 0.985 * (0.5 + 0.5 * u);
      float open = (v - 0.5) * (2.7 + 0.9 * aSeed.w), wave = v * (17.0 + 6.0 * aSeed.y) + aSeed.z * 6.283 + 0.9 * sin(v * 7.0 + aSeed.w * 6.0);
      float reach = far * (1.0 + 0.16 * sin(v * 6.0 + aSeed.y * 6.0) + 0.07 * sin(v * 15.0 + aSeed.z * 9.0)) * 1.45, high = far * (0.13 + 0.05 * sin(v * 9.0 + aSeed.w * 6.0)) * (1.25 - 0.45 * far);
      float lean = open + 0.13 * sin(wave + 0.9);
      vec3 l = vec3(cos(lean) * reach - 0.70, high * (1.0 + cos(wave)) + 0.05 * (1.0 - far) + 0.05 * sin(u * 4.0 + v * 8.0) * far * far, sin(lean) * reach) * size;
      l.xz = turn2(l.xz, aAt.z);
      vHam = vec4(u, v, cos(wave), far); vWho = vec4(aSeed.yzw, aCut.z);
      return settle(l + vec3(0.0, 0.0012 + 0.0045 * aSeed.x, 0.0), 0.7);
    }`,
  pars: NOISE,
  colour: /* glsl */ `
    vec2 at = vec2(vHam.x, vHam.y * 3.0);
    vec4 g1 = texture2D(uGrain, at * 0.24 + vWho.xy), g2 = texture2D(uGrain, at.yx * 0.8 + vWho.yz);
    float baked = vWho.w, edge = smoothstep(0.70, 0.97, vHam.x);
    vec3 c = mix(vec3(0.74, 0.29, 0.215), vec3(0.83, 0.43, 0.335), smoothstep(0.35, 0.65, g1.r));
    // Paler muscle lines, and the rind of fat along one side.
    c = mix(c, vec3(0.88, 0.60, 0.48), 0.55 * smoothstep(0.045, 0.0, abs(g1.g - 0.5)));
    c = mix(c, vec3(0.90, 0.76, 0.60), 0.8 * smoothstep(0.86, 0.97, vHam.x + 0.10 * (g2.g - 0.5)));
    c = mix(c, vec3(0.60, 0.21, 0.105), 0.55 * baked);
    c = mix(c, vec3(0.30, 0.085, 0.035), 0.75 * baked * smoothstep(0.55, 1.05, 0.5 * edge + 0.35 * (vHam.z + 1.0) + 0.5 * (g2.r - 0.5)));
    diffuseColor.rgb = c;
    // Light hardly reaches the bottom of the folds.
    foodAo = mix(0.42, 1.0, smoothstep(-1.0, 0.35, vHam.z));
    foodRough = mix(0.27, 0.40, baked); foodSoft = 0.85 - 0.3 * baked; foodGlow = vec3(1.0, 0.50, 0.38);
    float r0 = 0.0003 * g2.r;
    ${RELIEF}`,
  normal: BUMP,
});

/** Long and narrow: anchovy fillets, onion, roasted pepper and needles of rosemary. */
export const strips = (): PieceSpec => ({
  key: 'strips', pieces: none, thin: true,
  grid: { high: ring(7, steps(11, 0, 1)), medium: ring(6, steps(9, 0, 1)), low: ring(6, steps(8, 0, 1)) },
  varyings: 'varying vec4 vStrip; varying vec4 vWho;',
  shape: /* glsl */ `
    vec3 shape(vec3 q) {
      float v = clamp(q.y, 0.0, 1.0), t = v * 2.0 - 1.0, kind = aCut.z, size = aAt.w;
      // Half width, half height, bend and how blunt the ends are.
      vec4 k = ${is(STRIP.anchovy)} ? vec4(0.165, 0.026, 0.26, 0.42) : (${is(STRIP.onion)} ? vec4(0.095, 0.050, 1.15, 0.30) : (${is(STRIP.pepper)} ? vec4(0.155, 0.055, 0.75, 0.18) : vec4(0.085, 0.055, 0.12, 0.6)));
      float bend = k.z * (0.45 + 1.1 * aSeed.y), wave = 0.10 * sin(t * 3.0 + aSeed.z * 6.283);
      float ends = pow(max(1.0 - pow(abs(t), 2.0), 0.0), k.w);
      if (${is(STRIP.anchovy)}) ends *= 1.0 - 0.45 * v;
      // An arc of a circle, whatever its curvature.
      float turn = bend * t, along = abs(bend) > 0.01 ? sin(turn) / bend : t, off = abs(bend) > 0.01 ? (1.0 - cos(turn)) / bend : 0.0;
      vec2 mid = vec2(along, off - 0.33 * bend * 0.5 + wave * (kind > 2.5 ? 0.2 : (kind < 0.5 ? 0.45 : 1.0))), across = vec2(-sin(turn), cos(turn));
      // Backwards, because the rows run along it.
      float side = cos(q.x), up = -sin(q.x);
      vec2 at = mid + across * side * k.x * ends;
      float twist = side * (aSeed.w - 0.5) * k.x * (kind < 0.5 ? 0.6 : 1.4) * sin(t * 2.0 + aSeed.z * 5.0);
      // Pepper is a gutter: the flesh inside, the skin out.
      float hollow = ${is(STRIP.pepper)} ? 0.07 * side * side : 0.0;
      float y = (up * k.y * ends + k.y * 0.7 + twist * ends + hollow + 0.05 * (aSeed.y - 0.3) * t * t) * size;
      vec2 xz = turn2(at * size, aAt.z);
      vStrip = vec4(side, v, up, ends); vWho = vec4(aSeed.yzw, kind);
      // Onion and rosemary lie on the potato, not under it.
      if (${is(STRIP.onion)} || ${is(STRIP.rosemary)}) y += 0.0032;
      return settle(vec3(xz.x, y, xz.y), 0.9);
    }`,
  pars: NOISE,
  colour: /* glsl */ `
    float kind = vWho.w, side = vStrip.x, v = vStrip.y, r0 = 0.0;
    vec4 g1 = texture2D(uGrain, vec2(side * 0.10 + vWho.x, v * 0.75 + vWho.y)), g2 = texture2D(uGrain, vec2(side * 0.22 + vWho.y, v * 2.1 + vWho.z));
    vec3 c;
    if (${is(STRIP.anchovy)}) {
      // Cured fillet: mahogany flesh, a silver line where the skin was.
      c = mix(vec3(0.15, 0.042, 0.022), vec3(0.28, 0.092, 0.044), g1.r);
      // The groove left by the backbone, and flakes at a slant to it.
      float line = smoothstep(0.16, 0.02, abs(side + 0.20 * (g1.g - 0.5))), flake = 0.5 + 0.5 * sin(v * 75.0 + abs(side) * 9.0 + 5.0 * g1.b);
      c = mix(c, vec3(0.42, 0.27, 0.19), 0.35 * smoothstep(0.55, 0.95, abs(side)) * g2.g * 1.6);
      c *= (1.0 - 0.50 * line) * (0.86 + 0.14 * flake);
      c = mix(c, vec3(0.12, 0.035, 0.018), 0.5 * smoothstep(0.55, 0.65, g2.r));
      foodRough = 0.20; foodShine = 0.055; foodSoft = 0.4; foodGlow = vec3(1.0, 0.45, 0.25); r0 = 0.0004 * g2.r - 0.0008 * line + 0.0001 * flake;
    } else if (${is(STRIP.onion)}) {
      c = mix(vec3(0.84, 0.70, 0.42), vec3(0.90, 0.82, 0.60), g1.r);
      float gold = smoothstep(0.40, 0.95, 1.0 - vStrip.w + 0.9 * g1.b + 0.5 * (vWho.x - 0.4));
      c = mix(c, vec3(0.50, 0.23, 0.055), 0.85 * gold);
      foodRough = 0.24; foodSoft = 0.9; foodGlow = vec3(1.0, 0.82, 0.45);
    } else if (${is(STRIP.pepper)}) {
      vec3 skin = vWho.z > 0.62 ? vec3(0.15, 0.24, 0.028) : (vWho.z > 0.30 ? vec3(0.60, 0.050, 0.014) : vec3(0.78, 0.40, 0.030));
      c = skin * (0.75 + 0.5 * g1.r);
      // Blistered and black where it touched the heat.
      c = mix(c, vec3(0.060, 0.028, 0.014), 0.85 * smoothstep(0.60, 0.72, g1.b + 0.12 * abs(side)));
      foodRough = 0.24; foodShine = 0.05; foodSoft = 0.55; foodGlow = vec3(1.0, 0.6, 0.25); r0 = 0.0005 * g2.r;
    } else {
      c = mix(vec3(0.045, 0.085, 0.026), vec3(0.115, 0.165, 0.060), g1.r);
      c = mix(c, vec3(0.30, 0.34, 0.20), 0.6 * smoothstep(0.22, 0.05, abs(side)));
      c = mix(c, vec3(0.11, 0.055, 0.018), smoothstep(0.80, 1.0, v) * step(0.4, vWho.y));
      foodRough = 0.5; foodSoft = 0.3; foodGlow = vec3(0.8, 1.0, 0.4);
    }
    diffuseColor.rgb = c; foodAo = mix(0.45, 1.0, smoothstep(-0.7, 0.4, vStrip.z));
    ${RELIEF}`,
  normal: BUMP,
});

/** Burrata torn by hand on the hot pizza: a wet white skin, open, with cream and threads inside. Nothing melts it. */
export const burrata = (): PieceSpec => ({
  key: 'burrata', pieces: none,
  grid: { high: ring(40, [0.0005, 0.14, 0.28, 0.42, 0.55, 0.67, 0.78, 0.87, 0.94, 1]), medium: ring(30, [0.0005, 0.2, 0.4, 0.58, 0.74, 0.88, 1]), low: ring(20, [0.0005, 0.3, 0.6, 0.85, 1]) },
  varyings: 'varying vec4 vTorn; varying vec2 vWho;',
  shape: /* glsl */ `
    vec3 shape(vec3 q) {
      float r = q.y, size = aAt.w;
      vec2 d = vec2(cos(q.x), sin(q.x));
      // Pulled apart along its own x: ragged tongues at both ends, a rounder skin at the sides.
      float rag = textureLod(uGrain, d * 0.16 + aSeed.yz, 1.0).r - 0.5, pull = abs(d.x);
      vec2 l = d * r * (1.0 + 0.75 * rag + 0.10 * pull * sin(5.0 * q.x + aSeed.w * 6.283)) * vec2(1.08, 0.90);
      vec4 fold = textureLod(uGrain, vec2(l.x * 0.13, l.y * 0.22) + aSeed.zw, 2.0);
      float body = pow(max(1.0 - r * r, 0.0), 0.55);
      // Skin on one side stands higher and leans over the threads.
      float skin = smoothstep(-0.25, 0.35, l.y + 0.5 * (fold.g - 0.5));
      float high = body * (0.34 + 0.15 * skin + 0.48 * (fold.r - 0.5) * smoothstep(0.0, 0.35, r) + 0.028 * sin(l.y * 13.0 + 6.0 * fold.b) * (1.0 - skin));
      vTorn = vec4(l, clamp(high * 2.4, 0.0, 1.0), skin); vWho = aSeed.yz;
      vec2 xz = turn2(l * size, aAt.z);
      return settle(vec3(xz.x, max(high, 0.02 * body) * size + 0.0002, xz.y), 0.85);
    }`,
  pars: `${NOISE}
    float threads(vec2 l, vec2 who, float skin) {
      return texture2D(uGrain, vec2(l.x * 0.13, l.y * 0.42) + who).r * mix(0.0020, 0.0008, skin) + texture2D(uGrain, l * 0.30 + who.yx).r * 0.0010;
    }`,
  colour: /* glsl */ `
    vec4 g1 = texture2D(uGrain, vec2(vTorn.x * 0.13, vTorn.y * 0.42) + vWho);
    float skin = vTorn.w, deep = 1.0 - vTorn.z;
    diffuseColor.rgb = mix(vec3(0.90, 0.80, 0.59), vec3(0.945, 0.91, 0.79), smoothstep(0.32, 0.60, g1.r + 0.25 * skin));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84, 0.68, 0.42), 0.35 * deep * (1.0 - skin));
    foodRough = mix(0.10, 0.20, skin); foodShine = 0.055;
    foodSoft = 1.35; foodGlow = vec3(1.0, 0.90, 0.72);
    foodAo = mix(0.78, 1.0, smoothstep(0.05, 0.55, vTorn.z));
    vec3 relief = vec3(threads(vTorn.xy, vWho, skin), threads(vTorn.xy + dFdx(vTorn.xy), vWho, skin), threads(vTorn.xy + dFdy(vTorn.xy), vWho, skin));`,
  normal: BUMP,
});
