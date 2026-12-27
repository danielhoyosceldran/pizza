import { Color, Group, HalfFloatType, Mesh, WebGLRenderTarget, type Data3DTexture } from 'three';
import { createContactShadow } from '../../shared/contactShadow';
import { SECOND_BALL } from '../../shared/doughDisc';
import { pause } from '../../shared/breathe';
import { createDoughNoise, createDoughUniforms, type DoughUniforms } from '../../shared/doughMaterial';
import type { ElementModule, Quality, StageContext, Theme, Viewport } from '../../types';
import { BLISTERS, Body, createCells, LUMPS, RIPE_GAS, YOUNG_GAS } from './body';
import { Cap } from './cap';
import { clamp01, mix, ramp } from './ease';
import { framing, lighting } from './camera';
import { LIFTS, STATIONS, writeRound } from './poses';
import { createWetFloor, type WetFloor } from './wetFloor';

/** The tongue falls towards the camera, so its width shows and it reads as a sheet, not a trunk. */
const FOLD_ANGLE = 0.62;
/** Where the joining sheet has its sections, metres from the cut face. */
const ROOTS = [-0.016, -0.006, 0.002, 0.009] as const;
const ACTS = ['hero', 'mix', 'rest', 'folds', 'cold', 'divide', 'proof', 'stretch'] as const;
export type DoughAct = (typeof ACTS)[number];

/** Half width x, half width z, height, height of the widest ring, shape exponents above and below it. */
type Shape = readonly [x: number, z: number, height: number, ring: number, above: number, below: number];
const HERO: Shape = [0.09, 0.086, 0.055, 0.009, 2.02, 3];
/** Hanging, the belly rounds out. */
const AIRBORNE: Shape = [0.079, 0.0765, 0.068, 0.029, 2.05, 2.1];
const MIXED: Shape = [0.082, 0.078, 0.055, 0.014, 2.12, 2.9];
const RESTED: Shape = [0.088, 0.0845, 0.048, 0.0078, 1.97, 3];
const FOLDED: Shape = [0.085, 0.083, 0.056, 0.0125, 2.03, 2.9];
const COLD: Shape = [0.1, 0.0965, 0.063, 0.0145, 2.03, 2.9];
const HALF: Shape = [0.088, 0.086, 0.056, 0.01, 2.0, 3];
const BALL: Shape = [SECOND_BALL.halfWidth, SECOND_BALL.halfWidth * 0.985, SECOND_BALL.height, 0.03, 2.05, 2.3];
const PROVED: Shape = [SECOND_BALL.provedHalfWidth, SECOND_BALL.provedHalfWidth * 0.985, SECOND_BALL.provedHeight, 0.0135, 2.12, 2.9];

export interface DoughElement extends ElementModule<DoughAct> {
  /**
   * Entrance of the hero, played once on load: 0 = above the frame, 1 = landed (the default).
   * `support` is the height in metres of whatever it lands on, such as the title letters.
   */
  setLanding(t: number, support?: number): void;
}

export default function createDough(): DoughElement {
  const root = new Group();
  const dough = createDoughUniforms();
  // The second ball shares every texture but lives in half light.
  const dim: DoughUniforms = { ...createDoughUniforms(), uDoughNoise: dough.uDoughNoise };
  let body: Body, second: Body, strand: Body, lumps: Body;
  let cells: Data3DTexture;
  let cap: Cap;
  let wet: WetFloor;
  let contact: ReturnType<typeof createContactShadow>;
  let contact2: ReturnType<typeof createContactShadow>;
  let act: DoughAct = 'hero';
  let progress = 0;
  let landing = 1;
  let support = 0;
  let warming: ReturnType<typeof setTimeout> | undefined;
  let warmed: Promise<void> | undefined;
  let disposed = false;
  let theme: Theme = 'light';
  const tint = new Color();
  const half = new Color();
  /** Soft shadow of the dough in the air: height of the body and 0..1 how much it replaces the sharp one. */
  const aloft = { height: 0, amount: 0 };
  /** Breathing depth, seconds per breath. */
  let breath = 0;
  let period = 6;

  const shape = (target: Body, a: Shape, b: Shape, t: number, squash = 0): void => {
    const u = target.uniforms;
    u.uDome.value.set(mix(a[0], b[0], t) * (1 + squash * 0.45), mix(a[1], b[1], t) * (1 + squash * 0.45), mix(a[2], b[2], t) * (1 - squash), mix(a[3], b[3], t) * (1 - squash));
    u.uDomePower.value.set(mix(a[4], b[4], t), mix(a[5], b[5], t));
  };
  const skin = (wobble: number, lump: number, crease: number, foot: number): void => {
    const u = body.uniforms;
    u.uWobble.value = wobble;
    u.uLumps.value = lump;
    u.uCrease.value = crease;
    u.uFoot.value = foot;
    u.uOctaves.value = lump > 0 ? 4 : 2;
  };
  const surface = (relief: number, flour: number, water: number): void => {
    dough.uRelief.value = relief;
    dough.uFlour.value = flour;
    dough.uWet.value = water;
  };

  /** Everything an act may touch goes back to neutral first: that is what makes each picture independent of the last. */
  const reset = (): void => {
    for (const target of [body, second]) {
      const u = target.uniforms;
      u.uPull.value = u.uSettle.value = u.uTurn.value = u.uYaw.value = 0;
      u.uPasses.value = 1;
      u.uSamples.value = 3;
      u.uGround.value = 1;
      u.uThin.value = 0.12;
      u.uGroove.value.set(0, 0.01);
      u.uCut.value.set(0, 0, 0, 0);
      u.uDisc.value.set(0, 0);
      u.uBlister.value.fill(0);
      u.uGasAt.value = YOUNG_GAS;
      u.uGasGlow.value = u.uCrumb.value = 0;
      target.mesh.position.set(0, 0, 0);
      target.rich = act === 'folds' || act === 'divide' || act === 'stretch';
    }
    body.mesh.visible = contact.visible = true;
    body.uniforms.uCast.value = 1;
    body.detail = 'main';
    dough.uSpeckle.value = dim.uSpeckle.value = 1;
    dough.uGlow.value = 0;
    second.mesh.visible = contact2.visible = strand.mesh.visible = lumps.mesh.visible = wet.visible = false;
    dough.uDissolve.value.set(0, 0.05);
    contact.material.uniforms['uStrength']!.value = contact2.material.uniforms['uStrength']!.value = 0.85;
    root.position.y = 0;
    breath = 0;
    cap.pose(0, false, body.uniforms.uDome.value);
  };

  /** How lit the ball at the back is: it must never compete with the main one. */
  const shade = (away: number): void => {
    tint.set('#ffffff').lerp(half.set(SECOND_BALL.tint[theme]), away);
    dim.uDoughColor.value.copy(dough.uDoughColor.value).multiply(tint);
    dim.uFlourColor.value.copy(dough.uFlourColor.value).multiply(tint);
  };
  const secondBall = (proved: number): void => {
    const [x, y, z] = SECOND_BALL.position;
    const u = second.uniforms;
    second.mesh.visible = contact2.visible = true;
    second.mesh.position.set(x, y, z);
    shape(second, BALL, PROVED, proved);
    u.uYaw.value = 2.2;
    u.uWobble.value = 0.0035;
    u.uThin.value = 0.14;
    u.uLumps.value = u.uCrease.value = 0;
    u.uOctaves.value = 2;
    u.uFoot.value = 0.003;
    dim.uSpeckle.value = 0;
    dim.uRelief.value = 0.25;
    dim.uFlour.value = 0.25;
    dim.uWet.value = 0.4;
    shade(1);
  };

  /** Bubbles of proofed dough, each in its own time. */
  const ripen = (p: number): void => {
    const u = body.uniforms;
    u.uGasAt.value = RIPE_GAS;
    u.uGasGlow.value = 1;
    for (let i = 0; i < BLISTERS; i++) {
      const start = 0.05 + 0.6 * ((i * 0.618 + 0.35) % 1);
      u.uBlister.value[i] = (i === 0 ? 0.0036 : 0.0028) * Math.min(1, Math.sqrt(70 / RIPE_GAS[i]!.w)) * ramp(start, start + 0.32, p);
    }
  };

  const acts: Record<DoughAct, (p: number) => void> = {
    hero(p) {
      const rise = ramp(0, 0.25, p);
      const fall = Math.max(0, 1 - (landing / 0.55) ** 2);
      // Lands, flattens and recovers once.
      const hit = landing > 0.55 && landing < 1 ? Math.sin(((landing - 0.55) / 0.45) * Math.PI) * 0.2 : 0;
      shape(body, HERO, AIRBORNE, Math.max(rise, Math.min(1, fall * 4)), hit);
      skin(0.005, 0, 0.0022, 0.004 * (1 - rise));
      surface(0.7, 0.34, 0.85);
      body.mesh.position.y = 0.045 * rise + 0.55 * fall;
      body.uniforms.uGround.value = 1 - Math.max(rise, Math.min(1, fall * 6));
      contact.material.uniforms['uStrength']!.value = 0.85 * (1 - 0.8 * rise) * (1 - Math.min(1, fall * 5)) * (1 - ramp(0.3, 0.7, p));
      dough.uDissolve.value.set(clamp01((p - 0.25) / 0.55), body.uniforms.uDome.value.z);
      body.mesh.visible = p < 0.8;
      contact.visible = p < 0.7;
      // The higher it hangs, the wider and fainter its shadow: the sharp one gives way to a patch where the light throws it.
      aloft.height = body.mesh.position.y;
      aloft.amount = ramp(0.001, 0.02, aloft.height);
      body.uniforms.uCast.value = 1 - aloft.amount;
      contact2.visible = aloft.amount > 0 && p < 0.8;
      contact2.material.uniforms['uStrength']!.value = 0.62 * aloft.amount * (1 - ramp(0.35, 0.95, dough.uDissolve.value.x)) / (1 + (aloft.height / 0.075) ** 2);
      root.position.y = support;
      breath = 0.012 * (1 - ramp(0.02, 0.2, p)) * (landing < 1 ? 0 : 1);
      period = 6;
    },

    mix(p) {
      const grow = ramp(0.4, 0.74, p);
      const drop = clamp01((p - 0.7) / 0.13);
      const y = 0.11 * (1 - drop * drop);
      // The floor stops it: spreads, then settles.
      const hit = p > 0.83 ? Math.sin(Math.min(1, (p - 0.83) / 0.12) * Math.PI) * 0.2 : 0;
      const size = mix(0.4 * ramp(0.34, 0.46, p), 1, grow);
      shape(body, MIXED, MIXED, 0, hit);
      body.uniforms.uDome.value.multiplyScalar(size);
      const air = 1 - ramp(0.8, 0.86, p);
      skin(0.0075 * size, mix(0.0075, 0.0052, ramp(0.7, 1, p)) * size, 0, 0.002 * (1 - air));
      surface(1.5, 0.62, 0.6);
      body.uniforms.uYaw.value = -2.4 * (1 - ramp(0.35, 0.82, p));
      body.uniforms.uGround.value = 1 - air;
      body.mesh.position.y = y;
      body.mesh.visible = p > 0.35;
      contact.visible = p > 0.7;
      contact.material.uniforms['uStrength']!.value = 0.85 * ramp(0.72, 0.84, p);
      lumps.mesh.visible = p > 0.24 && p < 0.76;
      // Seen from above, the shadow of something this high lands far away and reads as a stain.
      lumps.uniforms.uCast.value = 0;
      body.uniforms.uCast.value = ramp(0.72, 0.83, p);
      const u = lumps.uniforms;
      for (let i = 0; i < LUMPS; i++) {
        const golden = i * 2.39996;
        const t = ramp(0.27 + 0.02 * i, 0.45 + 0.022 * i, p);
        const born = ramp(0.24 + 0.014 * i, 0.36 + 0.014 * i, p);
        const sink = ramp(0.58, 0.76, p);
        const far = mix(0.125 + 0.025 * Math.sin(i * 5.1), 0.052 + 0.012 * Math.sin(i * 3.3), t) * (1 - 0.75 * sink);
        const angle = golden - (1 - ramp(0.27, 0.6, p)) * 2.6 - 2.4 * (1 - ramp(0.35, 0.82, p));
        const scale = born * (0.5 + 0.22 * Math.sin(i * 2.7 + 1)) * (1 - 0.6 * sink);
        u.uLump.value[i]!.set(Math.cos(angle) * far, y + 0.026 + 0.016 * Math.sin(i * 4.3) * (1 - 0.5 * sink), Math.sin(angle) * far * 0.95, scale);
      }
    },

    rest(p) {
      const relax = ramp(0, 0.62, p);
      shape(body, MIXED, RESTED, relax);
      skin(mix(0.0075, 0.0052, relax), mix(0.0052, 0.0012, relax), 0.0013 * relax, mix(0.002, 0.005, relax));
      surface(mix(1.5, 1, relax), mix(0.62, 0.44, relax), mix(0.6, 0.85, relax));
      body.uniforms.uBlister.value[0] = 0.0012 * relax;
      body.uniforms.uBlister.value[6] = 0.0009 * relax;
      breath = 0.015 * ramp(0.25, 0.6, p) * (1 - ramp(0.92, 1, p));
      period = 6;
      // It covers the dough while the text that asks for it is read.
      cap.pose(ramp(0.3, 0.5, p) * (1 - ramp(0.88, 1, p)), p > 0.86, body.uniforms.uDome.value);
    },

    folds(p) {
      const u = body.uniforms;
      const round = Math.min(3, Math.floor(p * 4));
      const t = clamp01(p * 4 - round);
      const done = ramp(0, 1, p);
      shape(body, RESTED, FOLDED, done);
      skin(mix(0.0052, 0.0045, done), 0.0012 * (1 - ramp(0, 0.7, p)), mix(0.0013, 0.0034, done), mix(0.005, 0.0045, done));
      surface(mix(1, 0.6, done), mix(0.44, 0.3, done), mix(0.85, 1, done));
      u.uBlister.value[0] = mix(0.0012, 0.002, done);
      u.uBlister.value[6] = mix(0.0009, 0.0015, done);
      u.uYaw.value = (round * Math.PI) / 2 - FOLD_ANGLE;
      u.uTurn.value = FOLD_ANGLE + ramp(0.74, 0.92, t) * (Math.PI / 2);
      u.uPull.value = ramp(0, 0.11, t);
      u.uPasses.value = u.uPull.value > 0 ? 2 : 1;
      u.uSettle.value = mix(0.45 * ramp(0.72, 0.88, t), 1, ramp(0.84, 1, t));
      u.uSamples.value = u.uSettle.value > 0 ? 6 : 3;
      writeRound(round, t, u.uSpine.value, u.uSection.value, u.uSag.value);
    },

    cold(p) {
      const grown = ramp(0.08, 0.92, p);
      const u = body.uniforms;
      shape(body, FOLDED, COLD, grown);
      skin(mix(0.0045, 0.0035, grown), 0, mix(0.0034, 0.0008, grown), 0.0045);
      surface(mix(0.6, 0.45, grown), mix(0.3, 0.26, grown), 1);
      // The gas gathers on one side, one bubble after another.
      for (let i = 0; i < 5; i++) u.uBlister.value[i] = mix(i === 0 ? 0.002 : 0, 0.0052 - 0.0006 * i, ramp(0.15 + 0.13 * i, 0.5 + 0.1 * i, p));
      u.uBlister.value[6] = 0.0015;
      u.uThin.value = mix(0.12, 0.2, grown);
      breath = 0.005 * ramp(0.1, 0.25, p) * (1 - ramp(0.85, 0.95, p));
      period = 18;
      cap.pose(ramp(0, 0.1, p) * (1 - ramp(0.9, 1, p)), p > 0.5, u.uDome.value);
    },

    divide(p) {
      const u = body.uniforms;
      const press = ramp(0, 0.3, p);
      const apart = 1 - (1 - clamp01((p - 0.3) / 0.38)) ** 1.8;
      const round = ramp(0.5, 0.95, p);
      const cut = p >= 0.3;
      for (const target of cut ? [body, second] : [body]) {
        const v = target.uniforms;
        const side = target === body ? -1 : 1;
        if (round > 0) shape(target, HALF, BALL, round);
        else shape(target, COLD, HALF, apart);
        v.uGroove.value.set(0.94 * press * (1 - ramp(0.3, 0.345, p)), mix(0.02, 0.008, press) + 0.014 * ramp(0.3, 0.345, p));
        v.uWobble.value = 0.0035;
        v.uFoot.value = mix(0.0045, 0.003, round);
        v.uCrease.value = 0.0008 * (1 - apart);
        v.uLumps.value = 0;
        v.uOctaves.value = 2;
        v.uThin.value = mix(0.2, 0.14, round);
        // Handling knocks the bubbles back.
        for (let i = 0; i < 5; i++) v.uBlister.value[i] = (0.0052 - 0.0006 * i) * (1 - ramp(0.1, 0.9, p));
        v.uBlister.value[6] = 0.0015 * (1 - round);
        v.uCrumb.value = ramp(0.3, 0.34, p) * (1 - ramp(0.55, 0.85, p));
        if (cut) v.uCut.value.set(side, 0.075 * round, mix(0.003, 0.024, ramp(0.31, 0.4, p)) * (1 - ramp(0.75, 1, p)), 0.045 * (1 - round));
      }
      surface(mix(0.45, 0.25, p), mix(0.26, 0.16, p), 1);
      dough.uSpeckle.value = dim.uSpeckle.value = 1 - ramp(0.5, 1, p);
      Object.assign(dim.uRelief, { value: dough.uRelief.value });
      dim.uFlour.value = mix(dough.uFlour.value, 0.25, round);
      dim.uWet.value = mix(1, 0.4, round);
      shade(ramp(0.55, 0.95, p));
      const main = body.mesh.position, other = second.mesh.position;
      main.set(-0.028 * apart * (1 - round), 0, 0.03 * apart * (1 - round));
      const [x, , z] = SECOND_BALL.position;
      other.set(mix(0.055 * apart, x, round), 0, mix(-0.055 * apart, z, round));
      second.uniforms.uYaw.value = 2.2 * round;
      second.mesh.visible = contact2.visible = cut;
      wet.visible = p > 0.02;
      wet.material.uniforms['uAmount']!.value = ramp(0.02, 0.4, p) * (1 - ramp(0.8, 1, p));

      // The dough that still joins both faces: a wide sagging sheet first, a thread at the very end.
      const pull = clamp01((p - 0.3) / 0.3);
      const snap = ramp(0.57, 0.67, p);
      strand.mesh.visible = p > 0.3 && snap < 1;
      if (!strand.mesh.visible) return;
      if (!strand.mesh.parent) root.add(strand.mesh);
      const { y: plane, z: soft } = u.uCut.value;
      const reach = plane + soft * 0.3;
      const ax = main.x + reach, bx = other.x - reach;
      const gap = Math.max(bx - ax, 0.001);
      // Sheared, not turned: both ends must stay flat against the faces.
      strand.mesh.matrix.set(1, 0, 0, (ax + bx) / 2, 0, 1, 0, 0, (other.z - main.z) / (bx - ax + 0.02), 0, 1, (main.z + other.z) / 2, 0, 0, 0, 1);
      strand.mesh.matrixWorldNeedsUpdate = true;
      const s = strand.uniforms;
      // Half sizes at the faces and in the middle.
      const rootHigh = mix(0.021, 0.0125, ramp(0, 0.75, pull)), rootWide = mix(0.066, 0.02, ramp(0, 0.85, pull));
      const midHigh = mix(0.014, 0.0009, pull ** 0.5), midWide = mix(0.056, 0.0012, ramp(-0.2, 0.92, pull) ** 0.8);
      const sag = 0.011 * Math.sin(Math.min(1, pull * 1.5) * Math.PI * 0.5) * (1 - snap);
      // The blade reached the board, so what still joins them starts low and is lifted as they part.
      const born = mix(0.12, 1, ramp(0.3, 0.37, p));
      const near = Math.min(1, gap / 0.045);
      for (let i = 0; i < STATIONS; i++) {
        const nth = Math.min(4, Math.max(0, i < 6 ? i - 1 : 10 - i));
        // Metres from the face, starting inside the dough: the sheet flares until it lies against the face.
        const away = nth < 4 ? ROOTS[nth]! * (nth < 2 ? 1 : near) : gap * 0.41;
        const middle = clamp01((2 * away) / gap);
        const flare = Math.exp(-Math.max(0, away) / (0.0055 * near + 0.001));
        // After it snaps, both stubs shrink back into their half.
        const left = ramp(snap * 1.5 - 0.5, snap * 1.5, 1.001 - middle);
        s.uSpine.value[i]!.set((i < 6 ? -1 : 1) * (gap / 2 - away), (0.0205 - sag * middle * (2 - middle)) * born, -Math.PI / 2, mix(midHigh, rootHigh, flare) * left * born);
        s.uSection.value[i]!.set(mix(midWide, rootWide, flare) * left, 0.35 * (1 - flare), mix(0.3, 0.9, pull) * (1 - flare));
      }
    },

    proof(p) {
      const grown = ramp(0, 0.9, p);
      const u = body.uniforms;
      shape(body, BALL, PROVED, grown);
      skin(mix(0.0035, 0.003, grown), 0, 0, mix(0.003, 0.0045, grown));
      surface(mix(0.25, 0.12, grown), mix(0.16, 0.1, grown), mix(1, 0.8, grown));
      dough.uSpeckle.value = 0;
      dough.uGlow.value = 0.34 * grown;
      ripen(p);
      // Proofed skin glows down to the board instead of darkening.
      u.uGround.value = mix(1, 0.45, grown);
      u.uThin.value = mix(0.14, 0.24, grown);
      breath = 0.025 * ramp(0.05, 0.3, p) * (1 - ramp(0.92, 1, p));
      period = 4;
      secondBall(grown);
    },

    stretch(p) {
      const u = body.uniforms;
      // Picked up, dropped on the semolina and flattened by its own weight.
      const lift = p < 0.07 ? ramp(0, 0.07, p) : Math.max(0, 1 - ((p - 0.07) / 0.05) ** 2);
      const hit = p > 0.12 ? Math.sin(Math.min(1, (p - 0.12) / 0.06) * Math.PI) * 0.16 : -0.06 * lift;
      const air = clamp01(lift * 5);
      shape(body, PROVED, PROVED, 0, hit);
      if (p > 0.13) body.detail = 'disc';
      body.mesh.position.y = 0.035 * lift;

      const step = clamp01((p - 0.15) / 0.4) * 6;
      const press = Math.min(5, Math.floor(step));
      // Each press goes down and stays: 70 % of its time moving, 30 % still.
      const pressed = press + ramp(0, 0.7, step - press);
      u.uDisc.value.set(ramp(0.13, 0.25, p), pressed);
      u.uGround.value = mix(0.45, 1, u.uDisc.value.x) * (1 - air);
      const flat = pressed / 6;
      skin(0.003, 0, 0, 0.0045 * (1 - air));
      surface(mix(0.12, 0.3, flat), mix(0.1, 0.32, ramp(0.1, 0.45, p)), mix(0.8, 0.7, flat));
      dough.uSpeckle.value = 0.3 * flat;
      dough.uGlow.value = 0.34 * (1 - u.uDisc.value.x);
      ripen(1);
      for (let i = 0; i < BLISTERS; i++) u.uBlister.value[i]! *= 1 - ramp(0.13, 0.3, p);
      u.uThin.value = mix(0.24, 0.16, flat);
      contact.material.uniforms['uStrength']!.value = 0.85 * (1 - 0.6 * air);
      secondBall(1);
    },
  };

  /** Compiles the rich shaders in the background. The strand joins the scene only then, or the stage would wait for it. */
  const warm = async ({ renderer, camera, scene }: StageContext): Promise<void> => {
    const stand = new Group().add(new Mesh(strand.mesh.geometry, strand.mesh.material));
    const shadow = new Mesh(strand.mesh.geometry, strand.mesh.customDepthMaterial);
    // Shadows are drawn into a render target, which needs its own shader variant.
    const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType });
    const skins = renderer.compileAsync(stand, camera, scene);
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    const shadows = renderer.compileAsync(shadow, camera, scene);
    renderer.setRenderTarget(before);
    await Promise.all([skins, shadows]);
    target.dispose();
    if (!disposed) root.add(strand.mesh);
  };

  const breathe = (swell: number): void => {
    const { x, y } = body.uniforms.uDome.value;
    const { uDisc, uCut } = body.uniforms;
    body.mesh.scale.set(1 + swell * 0.3, 1 + swell, 1 + swell * 0.3);
    // The disc is so low that the patch must reach past its rim to lift it off the board.
    const wide = mix(x, (0.078 + 0.062 * (1 - (1 - uDisc.value.y / 6) ** 2)) * 1.24, uDisc.value.x);
    const half = uCut.value.x === 0 ? 0 : 1 - uCut.value.y / 0.075;
    contact.position.x = body.mesh.position.x - uCut.value.w * half;
    contact.position.z = body.mesh.position.z;
    contact.scale.set(wide * 2 * (1 - 0.45 * half) * body.mesh.scale.x, 1, mix(y, wide, uDisc.value.x) * 2 * body.mesh.scale.z);
    if (act === 'hero') {
      // Key light of the hero: azimuth -48, elevation 48 degrees.
      const reach = (aloft.height + 0.02) * 0.9, wider = 1.15 + aloft.height / 0.09;
      contact2.position.x = 0.743 * reach;
      contact2.position.z = -0.669 * reach;
      contact2.scale.set(x * 2 * wider, 1, y * 2 * wider);
      return;
    }
    const dome = second.uniforms.uDome.value;
    contact2.position.x = second.mesh.position.x + uCut.value.w * half;
    contact2.position.z = second.mesh.position.z;
    contact2.scale.set(dome.x * 2 * (1 - 0.45 * half), 1, dome.y * 2);
  };

  const apply = (): void => {
    reset();
    acts[act](progress);
    breathe(0);
  };

  return {
    id: 'dough',
    acts: ACTS,
    root,
    get live() { return breath > 0; },

    async init(ctx) {
      theme = ctx.theme;
      cells = createCells();
      body = new Body(dough, cells, 'main', ctx.quality);
      root.add(body.mesh);
      // The driver compiles this in the background while the noise is generated here.
      await pause();
      ctx.renderer.compile(root, ctx.camera, ctx.scene);
      dough.uDoughNoise.value = await createDoughNoise();
      second = new Body(dim, cells, 'small', ctx.quality);
      await pause();
      strand = new Body(dough, cells, 'strand', ctx.quality);
      await pause();
      lumps = new Body(dough, cells, 'lumps', ctx.quality);
      await pause();
      const s = strand.uniforms;
      s.uPull.value = 1;
      strand.mesh.matrixAutoUpdate = false;
      s.uPasses.value = 2;
      s.uOctaves.value = 0;
      s.uBubbles.value = 0;
      s.uThin.value = 0.5;
      s.uGround.value = 0;
      const l = lumps.uniforms;
      l.uDome.value.set(0.052, 0.045, 0.06, 0.03);
      l.uDomePower.value.set(2, 2);
      l.uLumps.value = 0.012;
      l.uWobble.value = 0.012;
      l.uGround.value = 0;
      body.prepare('disc');
      cap = new Cap(dough.uDoughNoise);
      await pause();
      wet = createWetFloor(ctx.uniforms, dough.uDoughNoise);
      contact = createContactShadow(ctx.uniforms);
      contact2 = createContactShadow(ctx.uniforms);
      root.add(contact, contact2, wet, second.mesh, lumps.mesh, cap.mesh);
      apply();
      // Not awaited: the hero must not wait for shaders that only the folds need.
      warming = setTimeout(() => { warmed = warm(ctx); }, 200);
    },
    setProgress(next, nextAct) {
      act = nextAct;
      progress = clamp01(next);
      apply();
    },
    setLanding(t, height = support) {
      landing = clamp01(t);
      support = height;
      if (act === 'hero' && body) apply();
    },
    update(time) {
      breathe(breath * Math.sin((time * Math.PI * 2) / period));
    },
    resize(_viewport: Viewport) {},
    setTheme(next) {
      theme = next;
      if (body) apply();
    },
    setQuality(quality: Quality) {
      for (const target of [body, second, strand, lumps]) target.setQuality(quality);
    },
    dispose() {
      clearTimeout(warming);
      disposed = true;
      for (const target of [body, second, lumps]) target.dispose();
      // Three.js breaks if a material goes away while it is still compiling.
      if (warmed) void warmed.finally(() => strand.dispose());
      else strand.dispose();
      for (const mesh of [contact, contact2, wet]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      cap.dispose();
      cells.dispose();
      dough.uDoughNoise.value?.dispose();
    },
    framing: (p, a, viewport) => framing(p, a, viewport, LIFTS),
    lighting,
  };
}
