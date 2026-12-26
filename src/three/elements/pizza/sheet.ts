import { BufferAttribute, BufferGeometry, Mesh, Sphere, Vector3, type MeshStandardMaterial } from 'three';
import type { Quality } from '../../types';
import { CUT } from './layout';
import { createFood, SURFACE_FRAGMENT, SURFACE_VERTEX, TAPS, type ToppingUniforms } from './surface';

const REACH = 0.119;
const GRID: Record<Quality, readonly [sectors: number, rings: number]> = { high: [72, 20], medium: [60, 17], low: [42, 13] };

const COLOUR = /* glsl */ `
vec2 at = vAt, uv = mapUv(at);
vec4 sm = texture2D(uSauceMap, uv), cm = texture2D(uCheeseMap, uv), under = texture2D(uBase, uv), marks = texture2D(uMarks, uv);
vec4 g1 = texture2D(uGrain, at / 0.052), g2 = texture2D(uGrain, at.yx / 0.0171 + 0.3), g3 = texture2D(uGrain, at / 0.0073 + 0.7);
float sauce = sauceAt(at, sm) * 1000.0, cheese = cheeseAt(cm, under.a) * 1000.0, m = meltOf(cm);

// Sauce: crushed tomato, a smooth pulp in its own water with a few bits. Thin places let the dough through.
float pulp = smoothstep(0.22, 0.80, 0.85 * g1.r + 0.15 * g2.r);
float bits = smoothstep(1.45, 2.05, sauce);
float sauceA = 1.0 - exp(-max(sauce - 0.03, 0.0) * mix(2.1, 2.9, pulp));
vec3 red = mix(vec3(0.36, 0.014, 0.005), vec3(0.47, 0.030, 0.009), pulp);
// Cooking takes the raw crimson out of it.
red = mix(red, mix(vec3(0.33, 0.026, 0.004), vec3(0.46, 0.056, 0.007), pulp), uInflate);
red = mix(red, vec3(0.55, 0.075, 0.012), 0.5 * bits * smoothstep(0.35, 0.65, g2.r));
// It dries from the edge and from the thin places inwards.
float dry = uDry * clamp(1.35 - 0.62 * sauce + 0.7 * (g1.b - 0.5), 0.0, 1.0);
red = mix(red, red * vec3(0.60, 0.50, 0.40), 0.75 * dry + 0.25 * uDry);
float rim = uDry * (1.0 - smoothstep(0.2, 0.75, sauce)) * smoothstep(0.075, 0.098, length(at));
red = mix(red, vec3(0.15, 0.022, 0.008), 0.65 * rim);
// Seen through a thin film, the dough turns the sauce orange, not pink.
red = mix(vec3(0.55, 0.125, 0.030), red, smoothstep(0.15, 0.9, sauceA));
vec3 colour = red;
foodRough = mix(mix(0.10, 0.20, pulp), mix(0.52, 0.70, g2.g), dry);
foodShine = mix(mix(0.045, 0.022, uInflate), 0.012, dry);
foodSoft = 0.55; foodGlow = vec3(1.0, 0.30, 0.12);

// Oil: a clear film. It shows by its shine and by the brighter red under it, hardly by its own colour.
float poured = smoothstep(sm.a - 0.012, sm.a + 0.004, uOil) * step(0.0001, uOil);
float film = smoothstep(0.05, 0.75, sm.b * poured) * uOilLeft;
colour = mix(colour, colour * mix(vec3(1.22, 1.20, 1.05), vec3(1.10, 1.22, 0.75), uInflate) + vec3(0.012, 0.009, 0.001), film);
foodRough = mix(foodRough, 0.07, film);
foodShine = mix(foodShine, 0.065, film);
float alpha = max(sauceA, 0.10 * film);

// Orange fat that leaves the pepperoni and floats around it.
float fat = uFat * smoothstep(0.02, 0.55, marks.r) * smoothstep(0.34, 0.66, g1.r * 0.55 + g2.r * 0.25 + 0.35 * marks.r);

// Cheese: ivory, clear at its thin edge, with whey and fat standing in the hollows.
float cheeseA = 1.0 - exp(-max(cheese - 0.03, 0.0) * 1.7);
if (cheeseA > 0.002) {
  float thick = smoothstep(0.3, 2.4, cheese + 0.9 * (g1.r - 0.5));
  vec3 ivory = mix(vec3(0.78, 0.52, 0.27), vec3(0.88, 0.77, 0.55), thick);
  ivory *= 0.95 + 0.10 * g1.b;
  // Stained by the sauce from below, in clouds.
  ivory = mix(ivory, vec3(0.80, 0.36, 0.13), 0.5 * smoothstep(0.50, 0.70, g1.r * 0.6 + g2.r * 0.4) * (1.0 - 0.75 * thick) * m * min(uThin, 1.0));
  // Yellow cheese runs clearer and browns sooner. Blue cheese stays pale, with mould in its veins.
  vec4 kind = texture2D(uKinds, uv);
  ivory = mix(ivory, mix(vec3(0.80, 0.47, 0.13), vec3(0.88, 0.63, 0.24), thick), 0.85 * kind.g);
  ivory = mix(ivory, vec3(0.84, 0.77, 0.60), 0.8 * kind.r);
  // Veins: the thin line between two halves of the noise, broken into spots of every size.
  vec4 slow = texture2D(uGrain, at / 0.034 + 0.21, 3.0);
  float vein = 1.0 - smoothstep(0.030, 0.105, abs(slow.r - 0.5 + 0.10 * (g2.r - 0.5)));
  float mould = smoothstep(0.25, 0.75, kind.r) * smoothstep(0.12, 0.95, vein * (0.45 + 0.9 * slow.b) + 0.9 * smoothstep(0.56, 0.68, slow.g) + 0.35 * (g2.g - 0.5));
  ivory = mix(ivory, mix(vec3(0.075, 0.115, 0.095), vec3(0.24, 0.29, 0.20), smoothstep(0.3, 0.7, g2.g)), 0.85 * mould);
  float hot = smoothstep(0.40, 0.78, cm.a + 0.10 * kind.g - 0.34 * kind.r + 0.30 * cm.b + 0.16 * (g2.b - 0.5));
  float gilt = uBrown * hot * smoothstep(0.35, 1.1, cheese);
  // Bubbles catch the grill first: a brown skin with a darker, ragged middle.
  float blister = uBrown * smoothstep(0.30, 0.62, cm.b + 0.34 * (g3.r - 0.5) + 0.22 * (g2.r - 0.5)) * smoothstep(0.36, 0.60, cm.a) * (1.0 - 0.8 * kind.r);
  ivory = mix(ivory, vec3(0.70, 0.355, 0.095), 0.82 * gilt);
  ivory = mix(ivory, vec3(0.50, 0.195, 0.045), 0.88 * blister);
  ivory = mix(ivory, vec3(0.13, 0.042, 0.014), 0.8 * smoothstep(0.62, 0.95, cm.b + 0.5 * (g3.g - 0.4)) * blister);
  float whey = m * smoothstep(0.50, 0.60, g1.g * 0.35 + g1.b * 0.35 + g2.r * 0.3) * (1.0 - blister);
  ivory = mix(ivory, ivory * vec3(0.97, 0.87, 0.60), 0.6 * whey);
  float rough = mix(mix(mix(0.33, 0.24, uNear), 0.10, whey), 0.46, max(blister, 0.4 * gilt));
  // Where there is no sauce under it, its clear edge must not borrow the red.
  colour = mix(colour, ivory, cheeseA / max(1.0 - (1.0 - alpha) * (1.0 - cheeseA), 1e-4));
  foodRough = mix(foodRough, rough, cheeseA);
  foodShine = mix(foodShine, 0.042, cheeseA);
  foodSoft = mix(foodSoft, 0.85, cheeseA);
  foodGlow = mix(foodGlow, vec3(1.0, 0.72, 0.42), cheeseA);
  alpha = 1.0 - (1.0 - alpha) * (1.0 - cheeseA);
}
colour = mix(colour, colour * vec3(1.0, 0.50, 0.13) + vec3(0.05, 0.008, 0.0), 0.62 * fat);
foodRough = mix(foodRough, 0.08, fat);

if (uPour > 0.0) {
  float drop = smoothstep(0.05, 0.75, pourAt(at));
  colour = mix(colour, mix(colour * mix(vec3(1.10, 1.22, 0.75), vec3(1.0, 0.95, 0.76), cheeseA) + vec3(0.012, 0.012, 0.0) * (1.0 - cheeseA), colour * vec3(0.95, 0.42, 0.10) + vec3(0.07, 0.010, 0.0), uSpice), drop);
  foodRough = mix(foodRough, 0.07, drop);
  foodShine = mix(foodShine, 0.065, drop);
  alpha = max(alpha, mix(0.12, 0.5, uSpice) * drop);
}
if (uFresh > 0.0) {
  vec4 raw = texture2D(uKinds, uv);
  // Cream first: it runs out of the burrata and stays white and wet.
  float cream = smoothstep(1.0 - uFresh, 1.15 - uFresh, raw.a) * smoothstep(0.05, 0.4, raw.a);
  colour = mix(colour, vec3(0.93, 0.89, 0.78), cream);
  foodRough = mix(foodRough, 0.12, cream); foodShine = mix(foodShine, 0.045, cream); foodSoft = mix(foodSoft, 0.9, cream); foodGlow = mix(foodGlow, vec3(1.0, 0.88, 0.70), cream);
  // Pesto: pounded leaves of every green in their own oil, which runs a little further.
  float paste = raw.b + 0.34 * (g2.r - 0.5), there = smoothstep(1.0 - uFresh, 1.1 - uFresh, raw.b);
  float oily = 0.55 * there * smoothstep(0.10, 0.34, raw.b), thick = there * smoothstep(0.38, 0.54, paste);
  colour = mix(colour, colour * vec3(0.55, 0.72, 0.12) + vec3(0.015, 0.035, 0.0), oily);
  vec3 green = mix(vec3(0.028, 0.080, 0.006), vec3(0.115, 0.215, 0.018), smoothstep(0.25, 0.75, 0.65 * g2.g + 0.35 * g3.r));
  green = mix(green, vec3(0.36, 0.36, 0.11), 0.45 * smoothstep(0.62, 0.74, g3.g));
  colour = mix(colour, green, thick);
  foodRough = mix(foodRough, 0.10, oily); foodRough = mix(foodRough, 0.24, thick * g2.b); foodShine = mix(foodShine, 0.05, max(oily, thick));
  foodSoft = mix(foodSoft, 0.35, thick);
  alpha = max(alpha, max(cream, max(oily, thick)));
}
// Under the belly of the rim hardly any light gets in.
float tucked = uInflate * smoothstep(9.0, -1.0, under.b);
// Shade under whatever has landed. Over bare dough it is only a dark veil.
float shade = 0.80 * smoothstep(0.0, 1.0, marks.r) * smoothstep(marks.g - 0.02, marks.g + 0.06, uLanded.x);
shade = max(shade, 0.62 * marks.b * smoothstep(marks.a - 0.02, marks.a + 0.06, uLanded.y) * (1.0 - cheeseA * (1.0 - uNear)));
shade = max(shade, 0.72 * tucked * tucked);
float line = cutLine(at);
shade = max(shade, 0.9 * line);
colour *= 1.0 - 0.75 * line;
foodAo = 1.0 - shade;
float veil = 0.45 * shade * (1.0 - alpha);
colour *= alpha / max(alpha + veil, 1e-4);
diffuseColor = vec4(colour, clamp(alpha + veil, 0.0, 1.0));
if (diffuseColor.a < 0.004) discard;
`;

const NORMAL = /* glsl */ `
{
  // Relief from the maps, not from the triangles.
  // Steps of one texel: anything else shows the grid of the map.
  const float E = 0.00067, B = 0.001875;
  float h0 = heightAt(vAt), hx = heightAt(vAt + vec2(E, 0.0)), hz = heightAt(vAt + vec2(0.0, E));
  vec2 slope = vec2(baseAt(vAt + vec2(B, 0.0)) - baseAt(vAt - vec2(B, 0.0)), baseAt(vAt + vec2(0.0, B)) - baseAt(vAt - vec2(0.0, B))) / (2.0 * B);
  vec3 n = normalize(vec3((h0 - hx) / E - slope.x, 1.0, (h0 - hz) / E - slope.y));
  normal = normalize((viewMatrix * vec4(n, 0.0)).xyz);
}`;

/** Sauce, oil and melted cheese: one skin over the disc, clear where there is nothing. */
export class Sheet {
  readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;

  constructor(toppings: ToppingUniforms, quality: Quality) {
    const { skin, depth } = createFood({
      key: 'sheet', transparent: true, uniforms: { ...toppings, ...TAPS },
      varyings: 'varying vec2 vAt;',
      shape: `${SURFACE_VERTEX}\nuniform int uTaps;\nvec3 shape(vec3 q) {
        vAt = q.xy;
        float sink = 0.0;
        #ifdef FOOD_DEPTH
          // Out of its own light: so thin a skin would only draw bands on itself.
          sink = 0.0030;
        #endif
        return moved(vec3(q.x, surfaceAt(q.xy) + 0.00012 - sink, q.y), q.z);
      }`,
      pars: /* glsl */ `${SURFACE_FRAGMENT}
        float heightAt(vec2 at) {
          vec2 uv = mapUv(at);
          vec4 cm = texture2D(uCheeseMap, uv), sm = texture2D(uSauceMap, uv);
          float sauce = sauceAt(at, sm), cheese = cheeseAt(cm, texture2D(uBase, uv).a), cover = smoothstep(0.0, 0.0012, cheese);
          float broad = texture2D(uGrain, at / 0.052).r, small = texture2D(uGrain, at.yx / 0.0171 + 0.3).r;
          float film = smoothstep(0.05, 0.75, sm.b * smoothstep(sm.a - 0.012, sm.a + 0.004, uOil) * step(0.0001, uOil)) * uOilLeft;
          if (uPour > 0.0) film = max(film, smoothstep(0.05, 0.75, pourAt(at)));
          // Oil follows the large shapes and drowns the small ones: smooth, but never a bead.
          float fine = (broad * 0.0013 + small * mix(0.00022, 0.00050, uDry)) * (1.0 - 0.8 * film);
          float laid = 0.0;
          if (uFresh > 0.0) { vec4 raw = texture2D(uKinds, uv); laid = uFresh * (0.0013 * raw.a + 0.0021 * smoothstep(0.30, 0.62, raw.b + 0.30 * (small - 0.5))); }
          return laid + sauce * (1.0 - 0.7 * cover) + cheese + film * 0.00008
            + mix(fine * min(sauce * 900.0, 1.0), (broad * 0.0019 * (1.0 - 0.5 * film) + small * 0.0005 * (1.0 - film)) * (1.0 - 0.55 * uNear), cover);
        }`,
      colour: COLOUR, normal: NORMAL,
    });
    this.mesh = new Mesh(createGrid(quality), skin);
    // VSM draws receivers into the shadow map too: they need their real shape there.
    this.mesh.customDepthMaterial = depth;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.renderOrder = 1;
    this.mesh.name = 'pizza-sheet';
  }

  setQuality(quality: Quality): void {
    this.mesh.geometry.dispose();
    this.mesh.geometry = createGrid(quality);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.customDepthMaterial?.dispose();
  }
}

/** Two sectors, the pizza and its slice, that share the vertices along the cuts. x, z, side. */
function createGrid(quality: Quality): BufferGeometry {
  const [sectors, rings] = GRID[quality];
  const position: number[] = [], index: number[] = [];
  for (const [side, from, to] of [[0, CUT[1], CUT[0] + Math.PI * 2], [1, CUT[0], CUT[1]]] as const) {
    const count = Math.round((sectors * (to - from)) / (Math.PI * 2)), first = position.length / 3;
    for (let r = 0; r <= rings; r++) for (let s = 0; s <= count; s++) {
      const a = from + ((to - from) * s) / count, rho = (Math.max(r, 0.002) / rings) * REACH;
      position.push(Math.cos(a) * rho, Math.sin(a) * rho, side);
      if (!r || !s) continue;
      const d = first + r * (count + 1) + s, c = d - 1, b = d - count - 1, a0 = b - 1;
      if ((r + s) % 2) index.push(a0, b, c, b, d, c); else index.push(a0, b, d, a0, d, c);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(position.length), 3));
  geometry.setIndex(index);
  geometry.boundingSphere = new Sphere(new Vector3(), 0.25);
  return geometry;
}
