import { Group, type Object3D } from 'three';
import type { ElementModule, Framing, Lighting, Quality, StageContext, Theme, Viewport } from '../../types';
import { framing as doughFraming, lighting as doughLighting } from '../dough/camera';
import { framing as ingredientsFraming, lighting as ingredientsLighting } from '../ingredients/camera';
import { heapAt, type Heap } from '../ingredients/layout';
import { framing as ovenFraming, lighting as ovenLighting } from '../oven/camera';
import { Clouds } from './clouds';
import { Dust } from './dust';
import { clamp01, mix, pause, ramp } from './ease';
import { Grains } from './grains';
import { Ground } from './ground';
import { burst, FALL, HIT, shed } from './hero';
import { createFlourUniforms, setZones } from './light';
import { Motes } from './motes';
import { breath, settle, whirl } from './settle';
import { Stars } from './stars';
import { loadClouds, type CloudMaps } from './textures';
import { Veil } from './veil';

const ACTS = ['hero', 'ingredients', 'mix', 'cold', 'proof', 'preheat', 'stretch'] as const;
export type FlourAct = (typeof ACTS)[number];

export interface FlourModule extends ElementModule<FlourAct> {
  /**
   * The dough falls and the flour jumps. Same clock as setLanding() of `dough`: t = 1 is 900 ms after the start.
   * The flour needs until t = 3 to settle. Pure: any t gives its picture. height: where the dough lands, metres.
   */
  setLanding(t: number, height?: number): void;
}

const NO_LIFTS: readonly number[] = [0.4, 0.4, 0.4, 0.4];

export default function createFlour(): FlourModule {
  const root = new Group();
  const flour = createFlourUniforms();
  let maps: CloudMaps | undefined;
  let clouds: Clouds, dust: Dust, veil: Veil, ground: Ground, grains: Grains, stars: Stars, motes: Motes;
  /** Parts the hero does not need: they compile once it is on screen. */
  let later: Object3D[] = [];
  let warming: ReturnType<typeof setTimeout> | undefined;
  let warmed: Promise<unknown> | undefined;
  let ready = false;
  let disposed = false;
  let act: FlourAct = 'hero';
  let progress = 0;
  let landing = 3;
  let support = 0;
  let theme: Theme = 'light';
  let quality: Quality = 'high';
  let portrait = false;
  const heap: Heap = { x: 0, z: 0, radius: 0, height: 0 };

  const acts: Record<FlourAct, (p: number) => void> = {
    hero(p) {
      const since = (landing - HIT) * FALL;
      const d = (p - 0.25) / 0.55, fill = ramp(0.72, 1, p), solid = ramp(0.83, 0.93, p);
      veil.set(1.05 * ramp(0.72, 0.93, p), ramp(0.6, 1, p), solid);
      // For the second the dough takes to land, the light matters more than the text under it.
      flour.uQuiet.value = (landing > HIT ? ramp(1.5, 1.8, landing) : 1) * (1 - ramp(0.3, 0.4, p));
      if (solid >= 1) return;
      const base = support + 0.045 * ramp(0, 0.25, p);
      burst(clouds, since, support, 1 - ramp(0.1, 0.42, p), quality);
      // What the veil hides is only cost, and big puffs are most of it.
      shed(clouds, d, base, fill, 1 - ramp(0.8, 0.88, p), quality);
      const up = ramp(0, 0.25, p);
      flour.uBody.value.set(base + mix(0.022, 0.032, up), mix(0.092, 0.081, up), mix(0.034, 0.037, up), 1 - ramp(0.35, 0.6, d));
      dust.blast.value.set(since, 1 - ramp(0.8, 0.95, p), support, 1 - ramp(0.02, 0.2, p));
      dust.dissolve.value.set(d, base, fill, 1);
      dust.show(since > 0, d > 0);
      const thrown = clamp01(since * 4);
      ground.set(0.62 * ramp(0, 0.5, since) * (1 - ramp(0.7, 0.9, p)), 0.6 * Math.max(thrown * (1 - ramp(0.3, 1.5, since)), 0.8 * ramp(0.35, 0.75, p) * (1 - fill)), 0.12 + 0.13 * (1 - Math.exp(-6 * Math.max(since, 0))));
    },

    ingredients(p) {
      // Opens exactly on the last picture of the hero.
      veil.set(1.05 * (1 - ramp(0.01, 0.12, p)), 1 + 0.6 * ramp(0, 0.14, p), 1 - ramp(0, 0.05, p));
      flour.uQuiet.value = ramp(0.06, 0.13, p);
      settle(clouds, p, quality);
      for (let i = 0; i < 2; i++) {
        heapAt(i ? 'strongFlour' : 'flour', p, heap);
        grains.heaps.value[i]!.set(heap.x, heap.z, heap.radius, heap.height);
      }
      grains.set('heaps', p, p < 0.2 ? 1 - ramp(0.17, 0.2, p) : 0);
    },

    mix(p) {
      whirl(clouds, p, quality);
      if (p < 0.72) grains.set('whirl', p);
      // The body drops at 0.83 and the board answers.
      const since = (p - 0.828) * 5, left = 1 - ramp(0.9, 0.985, p);
      if (since <= 0 || left <= 0) return;
      breath(clouds, (p - 0.828) / 0.15, 0.07, 0.7, quality);
      flour.uBody.value.set(0.022, 0.086, 0.034, 1);
      dust.blast.value.set(since, left, 0, 0);
      dust.show(true, false);
    },

    cold(p) {
      stars.set(Math.PI * ramp(0.05, 0.95, p), ramp(0.02, 0.12, p) * (1 - ramp(0.88, 0.97, p)), 1);
    },

    proof(p) {
      const come = clamp01((p - 0.3) / 0.7);
      motes.set(come, 0, ramp(0.3, 0.5, p), ramp(0.8, 0.99, p));
      // Upright, the last gap would frame a piece of the ball: there it closes sooner.
      veil.set(1.05 * (portrait ? ramp(0.62, 0.82, p) : ramp(0.66, 0.96, p)), 1.4 * ramp(0.6, 1, p), portrait ? ramp(0.69, 0.78, p) : ramp(0.9, 0.98, p), ramp(0.72, 0.98, p));
      // The text of this act has gone by the time the dust closes.
      flour.uQuiet.value = 1 - ramp(0.72, 0.84, p);
    },

    preheat(p) {
      if (p > 0.25) return;
      // Same picture as the end of `proof`, whatever lens and light the oven brings.
      motes.set(1 + 0.5 * ramp(0, 0.12, p), clamp01(p / 0.13), 1 - ramp(0.13, 0.19, p), 1);
      veil.set(1.05 * (1 - ramp(0.07, 0.19, p)), 1.4 + 0.5 * ramp(0, 0.18, p), 1 - ramp(0.05, 0.1, p), 1);
      flour.uQuiet.value = 0;
    },

    stretch(p) {
      if (p >= 0.65) return;
      grains.set('semolina', p, ramp(0, 0.01, p));
      breath(clouds, (p - 0.118) / 0.13, 0.07, 0.55, quality);
      breath(clouds, (p - 0.555) / 0.09, 0.115, 0.3, quality);
      // Upright, the text starts right under the dough: there the limit wins.
      flour.uBody.value.set(0.03, 0.08, 0.036, !portrait && p > 0.11 && p < 0.25 ? 1 : 0);
    },
  };

  const apply = (): void => {
    if (!ready) return;
    // Every act starts from nothing, so no picture depends on the one before.
    clouds.clear();
    dust.show(false, false);
    ground.set(0, 0, 1);
    veil.set(0, 0);
    grains.set('heaps', 0, 0);
    stars.set(0, 0, 0);
    motes.set(0, 0, 0, 0);
    flour.uBody.value.w = 0;
    flour.uQuiet.value = 1;
    setZones(flour, theme, portrait, act === 'hero');
    acts[act](progress);
    clouds.commit();
  };

  const paint = (): void => {
    for (const part of [veil, stars, motes]) part.setTheme(theme);
  };

  return {
    id: 'flour',
    acts: ACTS,
    root,
    // What drifts follows uTime, which only runs while the dough breathes.
    live: false,

    async init(ctx: StageContext) {
      ({ theme, quality } = ctx);
      clouds = new Clouds(ctx.uniforms, flour);
      dust = new Dust(ctx.uniforms, flour, quality);
      veil = new Veil(ctx.uniforms, flour);
      ground = new Ground(ctx.uniforms, flour);
      root.add(ground.mesh, clouds.mesh, dust.points, veil.mesh);
      // The driver compiles in the background while the picture is unpacked here.
      ctx.renderer.compile(root, ctx.camera, ctx.scene);
      maps = await loadClouds(ctx.asset('flour/clouds.webp'));
      flour.uShapes.value = maps.shapes;
      flour.uVeil.value = maps.veil;
      ctx.renderer.initTexture(maps.shapes);
      await pause();
      ctx.renderer.initTexture(maps.veil);
      await pause();
      grains = new Grains(ctx.uniforms, flour, quality);
      await pause();
      stars = new Stars(ctx.uniforms, flour, quality);
      await pause();
      motes = new Motes(ctx.uniforms, flour);
      await pause();
      for (const part of [veil, stars, motes]) {
        part.setTheme(theme);
        await pause();
      }
      stars.setView(portrait);
      motes.setView(portrait);
      later = [grains.points, stars.trails, stars.heads, motes.points];
      ready = true;
      apply();
      warming = setTimeout(() => {
        if (!later.length) return;
        const stand = new Group().add(...later);
        warmed = ctx.renderer.compileAsync(stand, ctx.camera, ctx.scene).then(() => { if (!disposed) root.add(...later); });
      }, 250);
    },
    setProgress(next, nextAct) {
      act = nextAct;
      progress = clamp01(next);
      apply();
      // Asked for before they had compiled: better a slow frame than a missing one.
      if (act !== 'hero') for (const part of later) if (part.visible && part.parent !== root) root.add(part);
    },
    setLanding(t, height = support) {
      landing = Math.min(3, Math.max(0, t));
      support = height;
      if (act === 'hero') apply();
    },
    resize(viewport: Viewport) {
      portrait = viewport.portrait;
      flour.uScreen.value.set(viewport.width * viewport.pixelRatio, viewport.height * viewport.pixelRatio);
      if (!ready) return;
      stars.setView(portrait);
      motes.setView(portrait);
      apply();
    },
    setTheme(next) {
      theme = next;
      if (!ready) return;
      paint();
      apply();
    },
    setQuality(next) {
      quality = next;
      if (!ready) return;
      for (const part of [dust, grains, stars]) part.setQuality(next);
      apply();
    },
    dispose() {
      disposed = true;
      clearTimeout(warming);
      for (const part of [clouds, dust, veil, ground]) part.dispose();
      const rest = (): void => { for (const part of [grains, stars, motes]) part.dispose(); };
      // Three.js breaks if a material goes away while it is still compiling.
      if (warmed) void warmed.finally(rest);
      else rest();
      maps?.shapes.dispose();
      maps?.veil.dispose();
    },
    framing(p, a, viewport): Framing {
      if (a === 'ingredients') return ingredientsFraming(p, a, viewport);
      return a === 'preheat' ? ovenFraming(p, a, viewport) : doughFraming(p, a, viewport, NO_LIFTS);
    },
    lighting(p, a, next): Lighting {
      if (a === 'ingredients') return ingredientsLighting(p, a, next);
      return a === 'preheat' ? ovenLighting(p, a, next) : doughLighting(p, a, next);
    },
  };
}
