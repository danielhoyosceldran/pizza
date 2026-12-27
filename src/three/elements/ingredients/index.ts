import { Color, Group, type Mesh } from 'three';
import type { ElementModule, Quality, SharedUniforms, StageContext, Theme, Viewport } from '../../types';
import { pause } from '../../shared/breathe';
import { framing, lighting } from './camera';
import { Decals, DECALS, type DecalId } from './decals';
import { Grains, PINCH } from './grains';
import { clamp01, heapAt, mix, PLACE, ramp, SETTLE, settled, TURN_START, type Heap, type IngredientsAct } from './layout';
import { Liquids } from './liquid';
import { createPowderUniforms, createYeast, Heaps, type PowderUniforms } from './powder';
import { Sack, SACKS } from './sacks';
import { createGrain, createPaper, type Paper } from './textures';
import { Vessel, VESSEL } from './vessel';
import { Whirl } from './whirl';

export { SETTLE, heapAt } from './layout';

const slot = Object.fromEntries(DECALS.map((id, i) => [id, i])) as Record<DecalId, number>;
/** Where the bags stand, and which way they slide off. */
const BAGS = [
  { x: -0.112, z: -0.098, turn: 0.16, awayX: -0.1, awayZ: -0.38 },
  { x: 0.098, z: -0.13, turn: -0.2, awayX: 0.12, awayZ: -0.38 },
] as const;
/** Rays per pixel through the glass. */
const RAYS: Record<Quality, number> = { high: 3, medium: 2, low: 1 };
const OIL = { radius: 0.0455, depth: 0.0026 } as const;
/** 330 ml held between the two arms of flour. */
const POOL = { radius: 0.07, depth: 0.0165 } as const;
/** Linear colour of the backdrop, to tint what is seen through the glass. */
const BACKDROP: Record<Theme, string> = { light: '#f3aca1', dark: '#38101a' };
const ROOM: Record<Theme, readonly [room: string, mist: string, rim: string]> = { light: ['#b57d76', '#000000', '#000000'], dark: ['#544b50', '#20272c', '#8a8286'] };

/** The two heaps end facing each other, so the arms are symmetrical when the mix begins. */
const ANGLE = [Math.atan2(PLACE.flour.z, PLACE.flour.x), Math.atan2(PLACE.strongFlour.z, PLACE.strongFlour.x)] as const;
const FAR = [Math.hypot(PLACE.flour.x, PLACE.flour.z), Math.hypot(PLACE.strongFlour.x, PLACE.strongFlour.z)] as const;

/** Angle and distance each small thing takes in the gap between the arms before the mix. */
const GAP = { salt: [1.86, 0.15], sugar: [2.14, 0.168], oil: [1.2, 0.147], yeast: [1.66, 0.112] } as const;

const gapAngle = (id: keyof typeof GAP, turn: number): number => mix(Math.atan2(PLACE[id].z, PLACE[id].x), GAP[id][0], turn);
const gapFar = (id: keyof typeof GAP, turn: number): number => mix(Math.hypot(PLACE[id].x, PLACE[id].z), GAP[id][1], turn);

export default function createIngredients(): ElementModule<IngredientsAct> {
  const root = new Group();
  let shared: SharedUniforms;
  let paper: Paper;
  let powder: PowderUniforms;
  let heaps: Heaps, grains: Grains, liquids: Liquids, vessel: Vessel, decals: Decals, whirl: Whirl;
  let sacks: Sack[] = [];
  let yeast: Mesh;
  let act: IngredientsAct = 'ingredients';
  let progress = 0;
  const heap: Heap = { x: 0, z: 0, radius: 0, height: 0 };
  const back = new Color(), gold = new Color();
  const paint = (theme: Theme): void => {
    back.set(BACKDROP[theme]);
    if (theme === 'light') gold.setRGB(0.8, 0.68, 0.08);
    else gold.setRGB(2.1, 1.22, 0.12);
    vessel.uniforms.uRoom.value.set(ROOM[theme][0]);
    vessel.uniforms.uMist.value.set(ROOM[theme][1]);
    vessel.uniforms.uRim.value.set(ROOM[theme][2]);
  };

  /** Falls with weight and stops dead, with one tiny bounce. Returns the height left, 0..1. */
  const fall = (id: keyof typeof SETTLE, p: number, share: number): number => {
    const [start, end] = SETTLE[id];
    const t = clamp01((p - start) / ((end - start) * share));
    if (t < 0.72) return 1 - (t / 0.72) ** 2;
    return Math.sin(((t - 0.72) / 0.28) * Math.PI) * 0.018;
  };

  const apply = (): void => {
    const still = act === 'ingredients';
    const p = still ? progress : 1;
    const m = still ? 0 : progress;
    const t = clamp01((p - TURN_START) / (1 - TURN_START));
    const turn = ramp(0, 1, t);
    const spin = still ? 0.55 * t * t : 0.55 + 7.4 * m + 1.5 * m * m;
    const lift = ramp(0.1, 0.38, m);

    // Flour.
    for (let i = 0; i < 2; i++) {
      heapAt(i ? 'strongFlour' : 'flour', p, heap);
      const arm = mix(0.55 * turn, 1, still ? 0 : ramp(0, 0.14, m));
      const volume = 1 - ramp(0.3, 0.58, m);
      const long = mix(mix(heap.radius, 0.112, turn), 0.19, ramp(0, 0.2, m)) * mix(1, 0.5, ramp(0.32, 0.56, m));
      const wide = mix(mix(heap.radius, 0.051, turn), 0.060, ramp(0, 0.12, m)) * mix(1, 0.6, ramp(0.3, 0.56, m));
      const full = heap.height * (heap.radius * heap.radius) / Math.max(long * wide, 1e-6);
      const height = Math.min(full, mix(wide * 0.78, 0.04, turn)) * mix(0.35, 1, volume);
      const far = mix(mix(FAR[i]!, 0.113, turn), 0.045, ramp(0.05, 0.56, m));
      const angle = mix(ANGLE[i]!, i ? 0 : Math.PI, turn) + spin;
      powder.uSize.value[i]!.set(long, wide, height, 0);
      powder.uPlace.value[i]!.set(Math.cos(angle) * far, Math.sin(angle) * far, angle, far);
      powder.uArm.value[i]!.set(arm, 0.22 * turn + 0.2 * ramp(0, 0.3, m), 0.1 * turn, angle + Math.PI / 2);
      powder.uSweep.value[i]!.set(0.4 * ramp(0.35, 1, t) + 0.6 * ramp(0, 0.09, m), 0.15 * ramp(0, 0.12, m) + 0.95 * ramp(0.1, 0.44, m) + 0.9 * ramp(0.42, 0.57, m), ramp(0.02, 0.16, m), m);
      const id = i ? slot.strongFlour : slot.flour;
      decals.set(id, heap.x, heap.z, heap.radius, heap.radius, clamp01(heap.radius / 0.03) * (1 - ramp(0, 0.45, t)));
    }
    whirl.mesh.visible = m > 0 && m < 0.6;
    heaps.flour.visible = p > SETTLE.flour[0] + 0.02 && m < 0.58;

    // Salt and sugar.
    for (let i = 0; i < 2; i++) {
      const id = i ? 'sugar' : 'salt';
      const [radius, tall] = PINCH[id];
      const [start, end] = SETTLE[id];
      const grown = Math.cbrt(ramp(start + (end - start) * 0.25, end, p));
      const sunk = 1 - ramp(0.0 + 0.02 * i, 0.22 + 0.03 * i, m);
      const angle = gapAngle(id, turn) + spin;
      const far = gapFar(id, turn) * mix(1, 0.1, 1 - sunk);
      const x = Math.cos(angle) * far, z = Math.sin(angle) * far;
      powder.uSize.value[2 + i]!.set(radius * grown * Math.sqrt(sunk), radius * grown * Math.sqrt(sunk), tall * grown * sunk, lift * 0.1);
      powder.uPlace.value[2 + i]!.set(x, z, angle, far);
      powder.uArm.value[2 + i]!.set(0, 0, ramp(0.05, 0.4, m) * 0.5, spin);
      decals.set(slot[id], x, z, radius * grown, radius * grown, grown * (1 - ramp(0, 0.15, m)) * 0.7);
      grains.uniforms.uDrop.value[2 + i] = clamp01((p - start) / (end - start));
      grains.uniforms.uShift.value[i]!.set(gapAngle(id, turn) - gapAngle(id, 0), gapFar(id, turn) - gapFar(id, 0));
    }
    heaps.pinches.visible = p > SETTLE.salt[0] && m < 0.42;
    grains.uniforms.uDrop.value[0] = settled('flour', p);
    grains.uniforms.uDrop.value[1] = settled('strongFlour', p);
    grains.uniforms.uSpin.value.set(spin, m);
    grains.mesh.visible = p > SETTLE.flour[0] && m < 0.45;

    // Yeast.
    {
      const gone = ramp(0.08, 0.34, m);
      const angle = gapAngle('yeast', turn) + spin;
      const far = gapFar('yeast', turn) * mix(1, 0.08, gone);
      const up = fall('yeast', p, 0.85);
      yeast.visible = p > SETTLE.yeast[0] && gone < 1;
      yeast.position.set(Math.cos(angle) * far, up * 0.26 + lift * 0.12, Math.sin(angle) * far);
      yeast.rotation.set(up * 2.2 + gone * 3, 0.5 + spin, up * 1.1);
      yeast.scale.setScalar(1 - ramp(0.8, 1, gone));
      decals.set(slot.yeast, yeast.position.x, yeast.position.z, 0.0048, 0.0045, yeast.visible ? (1 - clamp01(up * 9)) * (1 - ramp(0, 0.12, m)) * 1.0 : 0);
    }

    // Bags.
    sacks.forEach((sack, i) => {
      const bag = BAGS[i]!, id = i ? 'strongFlour' : 'flour', shape = SACKS[i]!;
      const up = fall(id, p, 0.5);
      const away = t * t * (1.9 - 0.9 * t);
      sack.group.visible = p > SETTLE[id][0] && t < 0.9;
      sack.group.position.set(bag.x + bag.awayX * away, up * 0.42, bag.z + bag.awayZ * away);
      sack.group.rotation.set(-0.05 * Math.sin(Math.min(t * 2.2, 1) * Math.PI), bag.turn - spin * 0.25, 0.05 * up);
      decals.set(i ? slot.sackB : slot.sackA, sack.group.position.x, sack.group.position.z, shape.width / 2, shape.depth / 2, sack.group.visible ? 1 - clamp01(up * 5) : 0);
      decals.look[i ? slot.sackB : slot.sackA]!.z = sack.group.rotation.y;
    });

    // Glass: the water spreads at the centre while its level goes down, then the empty glass slides off.
    {
      const up = fall('water', p, 0.6);
      const [start, end] = SETTLE.water;
      const calm = clamp01((p - start) / (end - start));
      const rock = calm > 0.4 && calm < 1 ? Math.sin((calm - 0.4) * 34) * (1 - calm) ** 2 * 0.16 : 0;
      const poured = ramp(0.04, 0.62, t);
      const away = clamp01((t - 0.35) / 0.6) ** 2;
      vessel.mesh.visible = p > start && t < 0.95;
      vessel.mesh.position.set(PLACE.water.x + 0.3 * away, up * 0.4, PLACE.water.z + 0.05 * away);
      vessel.uniforms.uOrigin.value.copy(vessel.mesh.position);
      vessel.uniforms.uWater.value = mix(VESSEL.full, VESSEL.base, poured);
      vessel.uniforms.uTiltWater.value.x = rock;
      vessel.uniforms.uTiltWater.value.y = rock * 0.4;
      vessel.uniforms.uShadeAlpha.value = 1 - clamp01(up * 6);
      decals.set(slot.glass, vessel.mesh.position.x, vessel.mesh.position.z, VESSEL.outer, VESSEL.outer, vessel.mesh.visible ? 1 - clamp01(up * 5) : 0, 1 - poured);

      const drained = 1 - ramp(0.14, 0.45, m);
      const size = Math.cbrt(poured * drained);
      const pool = liquids.uniforms.uPool.value[1]!, flow = liquids.uniforms.uFlow.value[1]!;
      pool.set(0, 0, POOL.radius * Math.sqrt(poured * drained), POOL.depth * size * mix(1, 1.6, lift));
      flow.set(spin * 1.1, lift * 0.108, ramp(0.2, 1, t) * 0.4 + 0.6 * ramp(0, 0.2, m), 0);
      decals.set(slot.pool, 0, 0, pool.z, pool.z, size * (1 - ramp(0.02, 0.2, m)) * 0.8, 0);
    }

    // Oil.
    {
      const [start, end] = SETTLE.oil;
      const grown = Math.sqrt(ramp(start, end, p)), gone = ramp(0.03, 0.4, m);
      const angle = gapAngle('oil', turn) + spin + gone * 0.5;
      const far = gapFar('oil', turn) * mix(1, 0.12, gone);
      const x = Math.cos(angle) * far, z = Math.sin(angle) * far, size = OIL.radius * grown * Math.sqrt(1 - gone);
      liquids.uniforms.uPool.value[0]!.set(x, z, size, OIL.depth * Math.min(1, grown * 1.4) * mix(1, 1.6, gone));
      liquids.uniforms.uFlow.value[0]!.set(spin + 0.6, lift * 0.115 + 0.012 * ramp(0.03, 0.12, m), 0.8 * ramp(0, 0.2, m), 0);
      decals.set(slot.oil, x, z, size, size, grown * (1 - ramp(0.02, 0.14, m)), 1);
    }
    liquids.mesh.visible = p > SETTLE.oil[0] && m < 0.45;

    // The glass throws its shadow where the suggested light says.
    const light = lighting(p, 'ingredients', 'light');
    const azimuth = (light.azimuth! * Math.PI) / 180;
    decals.light.set(-Math.sin(azimuth), -Math.cos(azimuth), 1 / Math.tan((light.elevation! * Math.PI) / 180));
    decals.mesh.visible = m < 0.45;
  };

  return {
    id: 'ingredients',
    acts: ['ingredients', 'mix'],
    root,
    live: false,

    async init(ctx: StageContext) {
      shared = ctx.uniforms;
      const grain = await createGrain();
      paper = await createPaper();
      powder = createPowderUniforms(grain);
      await pause();
      heaps = new Heaps(powder, ctx.quality);
      yeast = createYeast(powder);
      sacks = [];
      for (const shape of SACKS) {
        sacks.push(new Sack(shape, paper, ctx.quality));
        await pause();
      }
      grains = new Grains(ctx.quality);
      whirl = new Whirl(powder, ctx.quality);
      await pause();
      liquids = new Liquids(grain, ctx.quality);
      vessel = new Vessel(shared.uShadowColor.value);
      vessel.uniforms.uRays.value = RAYS[ctx.quality];
      vessel.uniforms.uBack.value = liquids.uniforms.uBack.value = back;
      liquids.uniforms.uGold.value = gold;
      paint(ctx.theme);
      decals = new Decals(shared, grain);
      await pause();
      root.add(heaps.flour, heaps.pinches, yeast, ...sacks.map((sack) => sack.group), grains.mesh, whirl.mesh, liquids.mesh, vessel.mesh, decals.mesh);
      apply();
    },
    setProgress(next, nextAct) {
      act = nextAct;
      progress = clamp01(next);
      apply();
    },
    resize(_viewport: Viewport) {},
    setTheme: paint,
    setQuality(quality: Quality) {
      vessel.uniforms.uRays.value = RAYS[quality];
      for (const part of [heaps, grains, whirl, liquids, ...sacks]) part.setQuality(quality);
    },
    dispose() {
      for (const part of [heaps, grains, whirl, liquids, vessel, decals, ...sacks]) part.dispose();
      yeast.geometry.dispose();
      (yeast.material as { dispose(): void }).dispose();
      powder.uGrain.value.dispose();
      paper.texture.dispose();
    },
    framing,
    lighting,
  };
}

