import { Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, type BufferGeometry, type DataTexture, type ShaderMaterial } from 'three';
import { ENAMEL_SPECK } from '../../shared/enamel';
import type { ElementModule, Quality, Theme } from '../../types';
import { framing, lighting, traySlide } from './camera';
import { clamp01, mix, pause, ramp } from './ease';
import { createLight, createWear, type OvenLight } from './light';
import { createCoil, createDeck, createEnamel, createHalo, createMetal, createSteam, createUniforms, setMaps, type OvenUniforms } from './materials';
import { createFittings, createTray, createWalls, grillPath, lowerPath, Parts, TUBE } from './shape';

const ACTS = ['preheat', 'bake1', 'bake2'] as const;
export type OvenAct = (typeof ACTS)[number];

/**
 * A household electric oven seen from inside. Metres, world space:
 *   y = 0      top of the tray, where the pizza lies, centred on the origin. The tray never moves
 *   tray       0.455 x 0.372, upside down
 *   cavity     x +-0.235, y -0.235..0.115, z -0.2..0.2 (mouth) while the tray is in. The grill hangs at y = 0.084
 * To take the tray out, the oven slides back along -z instead: whatever is on the tray can stay still.
 */
const OUT = -0.62;
/** Second bake: the tray stays a hand out, or the front of the oven would hide the melting cheese. */
const COOKING = 0.23;
/** Far enough back to be above the picture while the camera looks down: the oven comes and goes by moving, always solid. */
const PARKED = 1.7;
const LIFTED = 0.66;
const DETAIL: Record<Quality, number> = { high: 1, medium: 0.75, low: 0.5 };
const TAPS: Record<Quality, number> = { high: 4, medium: 3, low: 3 };

export default function createOven(): ElementModule<OvenAct> {
  const root = new Group();
  /** Everything but the tray: this is what slides. */
  const body = new Group();
  root.add(body);
  let uniforms: OvenUniforms;
  let light: OvenLight | undefined;
  let wear: DataTexture | undefined;
  let theme: Theme = 'light';
  let quality: Quality = 'high';
  let walls: Mesh, tray: Mesh, fittings: Mesh, coils: Mesh, halo: Mesh, steam: Mesh;
  let ready = false;
  let live = false;
  let act: OvenAct = 'preheat';
  let progress = 0;
  let portrait = false;

  const geometries = (): Record<'walls' | 'tray' | 'fittings' | 'coils', BufferGeometry> => {
    const detail = DETAIL[quality];
    const parts = createFittings(detail);
    const sides = detail > 0.7 ? 8 : 6;
    const coil = new Parts()
      .tube(grillPath(0.045, false), TUBE, sides, (along) => [along, 0, 0])
      .tube(lowerPath(0.06, false), TUBE, sides, (along) => [along, 1, 0]);
    return {
      walls: createWalls(detail), tray: createTray(detail),
      fittings: parts.build({ aLight: [light!.vertices(parts.position, parts.normal), 2] }), coils: coil.build(),
    };
  };

  /** grill and lower: 0..1 temperature. Light follows temperature steeply, as in real metal. */
  const heat = (grill: number, lower: number): void => {
    const u = uniforms;
    const pale = theme === 'light', bright = pale ? 0.62 : 2.8;
    const g = ramp(0.28, 1.02, grill) ** 1.2 * bright, l = ramp(0.28, 1.02, lower) ** 1.2 * bright;
    u.uHeat.value.set(grill, lower);
    const hue = ramp(0.45, 1, grill), low = ramp(0.45, 1, lower);
    u.uGrill.value.setRGB(1, mix(0.07, 0.25, hue), mix(0.008, 0.05, hue)).multiplyScalar(g * 0.95);
    u.uLower.value.setRGB(1, mix(0.07, 0.22, low), mix(0.008, 0.035, low)).multiplyScalar(l * 0.75);
    u.uMirror.value.copy(u.uGrill.value).multiplyScalar(pale ? 30 : 6);
    if (!pale) return;
    // The eye settles on white enamel: it reads as warm white by the grill, never as the orange it really is.
    u.uGrill.value.setRGB(1, mix(0.38, 0.70, hue), mix(0.22, 0.49, hue)).multiplyScalar(g);
    u.uLower.value.setRGB(1, mix(0.34, 0.62, low), mix(0.18, 0.34, low)).multiplyScalar(l * 0.6);
  };

  const acts: Record<OvenAct, (p: number) => void> = {
    preheat(p) {
      const u = uniforms;
      const lit = ramp(0.3, 0.7, p);
      // The lower element first: its glow comes up around the tray before the grill takes over.
      const lower = clamp01((p - 0.2) / 0.36), grill = clamp01((p - 0.22) / 0.47);
      heat(grill ** 0.8, lower ** 0.8 * 0.94);
      // Upright, the ball is close behind: the oven stays until it comes.
      u.uFade.value.set(ramp(0, 0.08, p), portrait ? ramp(0.93, 1.03, p) : ramp(0.9, 1, p));
      u.uStar.value = 1 - ramp(0.3, 0.58, p);
      u.uTrayFade.value = 1;
      base(1 - lit, 0);
      u.uHaze.value = 0.0021 * ramp(0.55, 0.78, p) * (1 - ramp(0.86, 0.9, p));
      u.uSteam.value = 0;
    },
    bake1(p) {
      const u = uniforms;
      const away = mix(PARKED, 0.04, ramp(0.07, 0.24, p)) + 0.32 * ramp(0.72, 1, p);
      heat(0.93, 0.95);
      slide(away);
      u.uHaze.value = 0.0014 * ramp(0.2, 0.3, p) * (1 - ramp(0.84, 0.9, p));
      u.uSteam.value = ramp(0.3, 0.6, p) * (1 - ramp(0.82, 0.95, p));
    },
    bake2(p) {
      const u = uniforms;
      const away = mix(mix(mix(0.36, PARKED, ramp(0, 0.18, p)), COOKING, ramp(0.36, 0.5, p)), 1.2, ramp(0.89, 0.93, p));
      const grill = ramp(0.46, 0.6, p);
      heat(mix(0.93, 1, grill) * (1 - 0.45 * ramp(0.88, 1, p)), mix(0.95, 0.6, grill));
      slide(away);
      // At the end the camera is low: going back would not take the oven out of the picture, so it also rises, with its tray.
      u.uLift.value = LIFTED * ramp(0.948, 1, p);
      u.uHaze.value = 0.0016 * ramp(0.5, 0.6, p) * (1 - ramp(0.86, 0.9, p));
      u.uSteam.value = 1.1 * ramp(0.55, 0.7, p) * (1 - ramp(0.86, 0.93, p));
    },
  };

  /** Light without a source. calm: 1 = before anything glows. */
  const base = (calm: number, room: number): void => {
    const u = uniforms;
    if (theme === 'light') {
      u.uAmbient.value.setRGB(1, mix(0.86, 0.985, calm), mix(0.72, 0.96, calm)).multiplyScalar(mix(0.2, 1.08, calm));
      u.uPale.value.y = calm;
      u.uRoom.value.setRGB(1, 0.86, 0.78).multiplyScalar(0.25 + 0.75 * room);
      u.uStar.value = 0;
    } else {
      u.uAmbient.value.setRGB(mix(1, 0.5, calm), mix(0.42, 0.62, calm), mix(0.26, 1, calm)).multiplyScalar(mix(0.05, 0.16, calm));
      u.uRoom.value.setRGB(1, 0.36, 0.2).multiplyScalar(0.03 + 0.3 * room);
    }
  };

  /** away: 0 = tray inside, 1 = tray out, PARKED = above the picture. */
  const slide = (away: number): void => {
    const u = uniforms;
    u.uShift.value = OUT * away;
    u.uOut.value = ramp(0.05, 0.6, away);
    u.uFade.value.set(1, 0);
    u.uStar.value = 0;
    base(0, ramp(0.1, 0.7, away));
  };

  const apply = (): void => {
    const u = uniforms;
    u.uShift.value = u.uLift.value = u.uOut.value = 0;
    acts[act](progress);
    u.uSlide.value = traySlide(progress, act);
    // It leaves whole. By then it is so far back that the tray hides everything that was cleared.
    u.uClear.value = portrait && !(act === 'bake2' && progress > 0.9 && u.uShift.value < OUT * 1.12) ? 1 : 0;
    const dark = theme === 'dark' && act === 'preheat';
    u.uUsed.value = dark ? 0 : 1;
    u.uTray.value.set(theme === 'light' ? '#2b2a2a' : dark ? '#0b0b0d' : '#1b1a1a');
    body.position.set(0, u.uLift.value, u.uShift.value);
    tray.position.set(0, u.uLift.value, u.uSlide.value);
    const parked = u.uShift.value <= OUT * PARKED + 1e-6 || u.uLift.value >= LIFTED;
    body.visible = !parked && u.uFade.value.x > 0 && u.uFade.value.y < 1;
    tray.visible = u.uTrayFade.value > 0 && (body.visible || u.uOut.value > 0.5) && u.uLift.value < LIFTED;
    halo.visible = u.uHeat.value.x > 0.35;
    steam.visible = u.uSteam.value > 0;
    live = body.visible && (u.uHaze.value > 0 || steam.visible);
  };

  const paint = (): void => {
    const u = uniforms;
    const pale = theme === 'light';
    u.uEnamel.value.set(pale ? '#e9e3d9' : '#1b2033');
    u.uPale.value.x = pale ? 1 : 0;
    u.uKick.value = pale ? 1 : 1.9;
    u.uHalo.value = pale ? 0.24 : 0.5;
    u.uTrayShine.value = pale ? 0.1 : 0.14;
    u.uSpeck.value.set(ENAMEL_SPECK[theme]);
    u.uSpeckWarm.value.set(pale ? '#8b8378' : '#f3dcc0');
  };

  return {
    id: 'oven', acts: ACTS, root,
    get live() { return live; },

    async init(ctx) {
      ({ theme, quality } = ctx);
      uniforms = createUniforms(ctx.uniforms);
      const materials: ShaderMaterial[] = [createEnamel(uniforms), createDeck(uniforms, TAPS[quality]), createMetal(uniforms), createCoil(uniforms), createHalo(uniforms), createSteam(uniforms)];
      light = await createLight();
      wear = await createWear();
      setMaps(uniforms, light, wear);
      await pause();
      const g = geometries();
      walls = new Mesh(g.walls, materials[0]);
      tray = new Mesh(g.tray, materials[1]);
      fittings = new Mesh(g.fittings, materials[2]);
      coils = new Mesh(g.coils, materials[3]);
      halo = new Mesh(g.coils, materials[4]);
      const puffs = new InstancedBufferGeometry();
      const quad = new PlaneGeometry(2, 2);
      puffs.index = quad.index;
      puffs.setAttribute('position', quad.getAttribute('position'));
      const seeds: number[] = [];
      for (let i = 0; i < 9; i++) {
        const a = i * 2.39996, r = 0.115 * Math.sqrt((i + 0.6) / 9);
        seeds.push(Math.cos(a) * r, 0.8 + 0.5 * ((i * 0.37) % 1), Math.sin(a) * r * 0.8 - 0.02, (i * 0.618) % 1);
      }
      puffs.setAttribute('aPuff', new InstancedBufferAttribute(new Float32Array(seeds), 4));
      steam = new Mesh(puffs, materials[5]);
      steam.renderOrder = 5;
      body.add(walls, fittings, coils, halo);
      root.add(tray, steam);
      // Near things first, the walls last: they fill the picture and most of them is covered.
      [tray, coils, fittings, walls].forEach((mesh, i) => { mesh.renderOrder = -20 + i; });
      halo.renderOrder = -5;
      for (const mesh of [walls, tray, fittings, coils, halo, steam]) mesh.frustumCulled = false;
      ready = true;
      paint();
      apply();
    },
    setProgress(next, nextAct) {
      act = nextAct;
      progress = clamp01(next);
      if (ready) apply();
    },
    resize(viewport) {
      portrait = viewport.portrait;
      if (ready) apply();
    },
    setTheme(next) {
      theme = next;
      if (!ready) return;
      paint();
      apply();
    },
    setQuality(next) {
      if (next === quality) return;
      quality = next;
      if (!ready) return;
      const g = geometries();
      for (const [mesh, geometry] of [[walls, g.walls], [tray, g.tray], [fittings, g.fittings], [coils, g.coils]] as const) {
        mesh.geometry.dispose();
        mesh.geometry = geometry;
      }
      halo.geometry = g.coils;
    },
    dispose() {
      for (const mesh of [walls, tray, fittings, coils, halo, steam]) {
        mesh.geometry.dispose();
        (mesh.material as ShaderMaterial).dispose();
      }
      light?.dispose();
      wear?.dispose();
    },
    framing, lighting,
  };
}

