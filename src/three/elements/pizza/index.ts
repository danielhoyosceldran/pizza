import { Color, Group, HalfFloatType, Mesh, Vector4, WebGLRenderTarget } from 'three';
import { createContactShadow } from '../../shared/contactShadow';
import { SECOND_BALL } from '../../shared/doughDisc';
import { createDoughNoise, createDoughUniforms, type DoughUniforms } from '../../shared/doughMaterial';
import { breathe } from '../../shared/breathe';
import type { ElementModule, Quality, StageContext, Theme } from '../../types';
// The ball at the back is the one `dough` leaves there: same body, same shader, already compiled.
import { Body, createCells } from '../dough/body';
import { framing, lighting } from './camera';
import { Disc } from './disc';
import { clamp01, mix, pause, ramp } from './ease';
import { createFields, type Fields } from './fields';
import { burrata, ham, rounds, slabs, strips } from './garnish';
import { createBareMaps, createIdeaMaps, IDEAS, phase, PLAIN, type Garnish, type IdeaMaps } from './ideas';
import { BASIL, CHUNKS, CUT, oilPath, PARMESAN, PEPPERONI, SALT, SPOONS, STRANDS } from './layout';
import { basil, garlic, herbs, mozzarella, parmesan, pepperoni, Pieces, salt, spoonfuls, strands, thread, type PieceSpec } from './pieces';
import { Scissors } from './scissors';
import { Sheet } from './sheet';
import { Steam } from './steam';
import { onTray as onTrayAt } from '../oven/camera';
import { createToppingUniforms, POUR_TURN } from './surface';

const ACTS = ['stretch', 'bake1', 'bake2', 'finish', 'ideas'] as const;
export type PizzaAct = (typeof ACTS)[number];
/** `ideas`: when the second ball has become the raw disc of the first pizza. */
const OPEN = 0.45;

export interface PizzaModule extends ElementModule<PizzaAct> {
  /**
   * What lies on the pizza of `ideas`: two positions in `recipe.ideas` and how far from one to the other, 0..1.
   * Pure: same three numbers, same picture. Animate t in a straight line; the easing is inside.
   *
   * Every change goes through the same bare base with tomato, reached at t = 0.5: the first half only depends on
   * `from` and the second only on `to`. That is what lets the page change its mind at any moment without a jump.
   * To go on to `next` from (from, to, t):
   *   t < 0.5   (from, next, t)       it is still taking `from` off, so it only changes what comes afterwards
   *   t >= 0.5  (to, next, 1 - t)     it takes off what was coming, from the point it had reached
   * and animate t to 1 from there. To go back, `next` is `from`.
   */
  setIdea(from: number, to: number, t: number): void;
  /**
   * Resolves when an idea can be drawn. They are all prepared in idle time after mounting, and the one asked for with
   * setIdea goes first, so calling this is optional: on hover, for instance. Until then the bare base stands in for it.
   */
  prepareIdea(index: number): Promise<void>;
}

export default function createPizza(): PizzaModule {
  const root = new Group();
  /** The pizza and all that lies on it. */
  const served = new Group();
  const dough = createDoughUniforms();
  const dim: DoughUniforms = { ...createDoughUniforms(), uDoughNoise: dough.uDoughNoise };
  const food = createToppingUniforms();
  const curl = { value: 0 }, wilt = { value: 0 }, gone = { value: 0 }, oilThread = { value: new Vector4() };
  let disc: Disc, sheet: Sheet, second: Body, fields: Fields;
  let cells: ReturnType<typeof createCells>;
  let contact: ReturnType<typeof createContactShadow>, contact2: ReturnType<typeof createContactShadow>;
  /** Over the tray, which is darker than the shadow colour of the page. */
  let onTray: ReturnType<typeof createContactShadow>;
  let kinds: Record<'spoons' | 'salt' | 'thread' | 'basil' | 'mozzarella' | 'pepperoni' | 'parmesan' | 'strands', Pieces>;
  /** Toppings of the ideas by name. The ones the story does not use are built later. */
  const garnishes: Partial<Record<Garnish, Pieces>> = {};
  const dressing = new Map<number, Promise<void>>();
  let stage: StageContext, quality: Quality, warming = 0, disposed = false;
  const ideas = new Map<number, IdeaMaps>();
  let bare: IdeaMaps;
  const idea = { from: 0, to: 0, t: 1 };
  let underSlice: ReturnType<typeof createContactShadow>;
  let scissors: Scissors, steam: Steam;
  const tint = new Color(), white = new Color(1, 1, 1);
  let act: PizzaAct = 'stretch';
  let progress = 0;
  let theme: Theme = 'light';
  let ready = false;

  /** Raw disc as `dough` leaves it, with sauce, salt and oil waiting to be placed. */
  const reset = (): void => {
    const u = food;
    u.uInflate.value = u.uMound.value = u.uDry.value = u.uMelt.value = u.uBrown.value = u.uBoil.value = u.uFat.value = 0;
    u.uSauce.value = 1.15;
    u.uOil.value = 1.05;
    u.uOilLeft.value = 1;
    u.uLanded.value.set(0, 0);
    u.uPour.value = u.uApart.value = 0;
    u.uThin.value = 1;
    u.uSpice.value = u.uNear.value = 0;
    u.uCheeseMap.value = fields.cheese;
    u.uMarks.value = fields.marks;
    u.uKinds.value = bare.kinds;
    served.position.set(0, 0, 0);
    u.uCutAt.value.set(1, 1);
    u.uSquash.value.set(0, 0);
    u.uSlice.value.set(0, 0, 0, 0);
    scissors.root.visible = steam.mesh.visible = underSlice.visible = false;
    curl.value = wilt.value = gone.value = 0;
    for (const name in kinds) kinds[name as keyof typeof kinds].landed = 0;
    for (const name in garnishes) {
      const kind = garnishes[name as Garnish]!;
      kind.landed = 0;
      kind.use();
    }
    u.uShade.value = 1;
    disc.mesh.visible = sheet.mesh.visible = true;
    ball(0, false);
    dough.uRelief.value = 0.3;
    dough.uFlour.value = 0.32;
    dough.uWet.value = 0.7;
    dough.uSpeckle.value = 0.3;
    dough.uToast.value = 0;
  };

  /** The second ball leaves the half light at 1, and its skin becomes the one of an open disc. */
  const light = (near: number, open = 0): void => {
    tint.set(SECOND_BALL.tint[theme]).lerp(white, near);
    dim.uDoughColor.value.copy(dough.uDoughColor.value).multiply(tint);
    dim.uFlourColor.value.copy(dough.uFlourColor.value).multiply(tint);
    dim.uSpeckle.value = 0.3 * open;
    dim.uRelief.value = mix(0.25, 0.3, open);
    dim.uFlour.value = mix(0.25, 0.32, open);
    dim.uWet.value = mix(0.4, 0.7, open);
    const u = second.uniforms;
    u.uWobble.value = mix(0.0035, 0.003, open);
    u.uThin.value = mix(0.14, 0.16, open);
    u.uFoot.value = mix(0.003, 0.0045, open);
  };

  /** away: 1 = out of the frame, to the right. */
  const ball = (away: number, visible = true): void => {
    second.mesh.visible = contact2.visible = visible && away < 1;
    second.detail = 'small';
    second.uniforms.uDisc.value.set(0, 0);
    contact2.scale.set(SECOND_BALL.provedHalfWidth * 2, 1, SECOND_BALL.provedHalfWidth * 1.97);
    contact2.material.uniforms['uStrength']!.value = 0.85;
    light(0);
    if (!second.mesh.visible) return;
    const [x, y, z] = SECOND_BALL.position;
    second.mesh.position.set(x + 0.62 * away, y, z);
    contact2.position.set(second.mesh.position.x, contact2.position.y, z);
  };

  const acts: Record<PizzaAct, (p: number) => void> = {
    stretch(p) {
      disc.mesh.visible = false;
      stand(0, 0);
      sheet.mesh.visible = p > 0.65;
      kinds.spoons.landed = p < 0.79 ? clamp01((p - 0.64) / 0.1) : 0;
      const u = food;
      u.uSauce.value = 1.15 * clamp01((p - 0.7) / 0.14) ** 0.85;
      u.uMound.value = 0.0075 * ramp(0.675, 0.735, p) * (1 - ramp(0.72, 0.83, p));
      kinds.salt.landed = clamp01((p - 0.84) / 0.08);
      const run = clamp01((p - 0.915) / 0.06);
      u.uOil.value = 1.05 * run;
      const from = ramp(0.972, 0.995, p), to = clamp01((p - 0.895) / 0.02);
      kinds.thread.landed = to > 0 && from < 1 ? 1 : 0;
      const [x, z] = oilPath(run);
      oilThread.value.set(x, z, Math.max(1 - to, from), 1);
    },
    bake1(p) {
      const u = food;
      const cooked = ramp(0.24, 0.9, p);
      u.uInflate.value = ramp(0.24, 0.86, p);
      u.uDry.value = 0.7 * cooked;
      u.uOilLeft.value = 1 - 0.55 * cooked;
      kinds.salt.landed = 1;
      kinds.salt.mesh.visible = p < 0.6;
      gone.value = ramp(0.2, 0.6, p);
      stand(1, onTrayAt(p, 'bake1'));
      food.uShade.value = shade(ramp(0.03, 0.24, p));
      crust(cooked, 0);
      ball(ramp(0, 0.1, p));
    },
    bake2(p) {
      const u = food;
      const melt = ramp(0.42, 0.80, p), brown = ramp(0.56, 0.9, p);
      u.uInflate.value = 1;
      u.uDry.value = mix(0.7, 1, brown);
      u.uOilLeft.value = 0.45;
      kinds.basil.landed = clamp01((p - 0.07) / 0.08);
      kinds.mozzarella.landed = clamp01((p - 0.13) / 0.1);
      kinds.pepperoni.landed = clamp01((p - 0.21) / 0.08);
      kinds.parmesan.landed = clamp01((p - 0.27) / 0.07);
      u.uLanded.value.set(kinds.pepperoni.drop.value - kinds.pepperoni.fall.value, kinds.basil.drop.value - kinds.basil.fall.value);
      u.uMelt.value = melt;
      kinds.mozzarella.mesh.visible &&= melt < 0.78;
      u.uBrown.value = brown;
      u.uBoil.value = ramp(0.55, 0.75, p) * (1 - 0.6 * ramp(0.88, 1, p));
      u.uFat.value = ramp(0.56, 0.84, p);
      curl.value = ramp(0.52, 0.82, p);
      wilt.value = ramp(0.48, 0.8, p);
      stand(1, onTrayAt(p, 'bake2'));
      food.uShade.value = shade(1 - ramp(0.9, 1, p));
      crust(1, brown);
      ball(1 - ramp(0.9, 1, p));
    },
    finish(p) {
      acts.bake2(1);
      finish(p);
    },
    ideas(p) {
      if (p < 0.18) {
        acts.finish(1);
        // Out to the right, the way the slice went.
        const gone = clamp01(p / 0.18) ** 2 * 0.62;
        served.position.set(0.77 * gone, 0, 0.64 * gone);
      } else again(p);
      const near = ramp(0.05, 0.28, p);
      if (p >= OPEN) return;
      ball(0);
      const open = ramp(0.21, 0.44, p), [x, , z] = SECOND_BALL.position;
      second.mesh.position.set(x * (1 - near), 0.03 * Math.sin(Math.PI * near), z * (1 - near));
      contact2.position.set(second.mesh.position.x, contact2.position.y, second.mesh.position.z);
      light(near, open);
      if (p < 0.21) return;
      second.detail = 'disc';
      const flat = ramp(0.23, 0.33, p), wide = 1 - (1 - open) ** 2;
      second.uniforms.uDisc.value.set(flat, 6 * open);
      const size = mix(SECOND_BALL.provedHalfWidth * 2, (0.078 + 0.062 * wide) * 2.48, flat);
      contact2.scale.set(size, 1, size);
    },
  };

  /** The second pizza, from raw disc to the idea on show. */
  const again = (p: number): void => {
    const u = food;
    disc.mesh.visible = p >= OPEN;
    sheet.mesh.visible = p > OPEN;
    stand(0, 0);
    if (!disc.mesh.visible) return;
    const cooked = ramp(0.54, 0.69, p), brown = ramp(0.60, 0.75, p);
    const [index, amount] = phase(idea.from, idea.to, idea.t), maps = ideas.get(index) ?? bare, shown = maps === bare ? PLAIN : IDEAS[index]!();
    const there = Math.min(amount, clamp01((p - 0.70) / 0.18)), laid = ramp(0, 0.75, there);
    u.uSauce.value = 1.15 * clamp01((p - OPEN) / 0.09) ** 0.85;
    u.uMound.value = 0.0075 * ramp(OPEN, OPEN + 0.02, p) * (1 - ramp(OPEN + 0.02, OPEN + 0.08, p));
    u.uInflate.value = ramp(0.53, 0.70, p);
    u.uThin.value = mix(PLAIN.sauce, shown.sauce, ramp(0, 0.45, there));
    u.uDry.value = mix(PLAIN.dry, shown.dry, there) * cooked;
    u.uOil.value = 1.05 * Math.max(0, shown.oil - 1) * clamp01((there - 0.5) / 0.45);
    u.uCheeseMap.value = maps.cheese;
    u.uMarks.value = maps.marks;
    u.uKinds.value = maps.kinds;
    u.uMelt.value = laid;
    u.uBrown.value = shown.brown * ramp(0.35, 1, there);
    u.uBoil.value = shown.boil * ramp(0.3, 0.8, there);
    u.uFat.value = shown.fat * ramp(0.4, 1, there);
    u.uSpice.value = shown.spice;
    u.uPour.value = 1.05 * Math.min(1, shown.oil) * clamp01((there - 0.55) / 0.45);
    u.uNear.value = 1;
    curl.value = 0.86;
    wilt.value = 0;
    u.uFresh.value = shown.pesto || shown.cream ? ramp(0.55, 0.95, there) : 0;
    // Its shade comes with each piece, by order: baked ones in x, fresh ones in y.
    u.uLanded.value.set(-1, -1);
    for (const name in shown.garnish) {
      const kind = garnishes[name as Garnish]!, fresh = shown.fresh?.includes(name as Garnish);
      kind.use(shown.garnish[name as Garnish]);
      kind.landed = fresh ? clamp01((there - 0.55) / 0.45) : clamp01((there - 0.3) / 0.6);
      const landed = kind.drop.value - kind.fall.value;
      if (fresh) u.uLanded.value.y = landed;
      else u.uLanded.value.x = Math.max(u.uLanded.value.x, landed);
    }
    stand(1, 0);
    crust(cooked, brown);
  };

  const middle = (CUT[0] + CUT[1]) / 2;
  /** Oil, two cuts, and the slice comes away. Nothing moves after 0.85. */
  const finish = (p: number): void => {
    const u = food;
    const run = clamp01((p - 0.03) / 0.13), from = ramp(0.155, 0.185, p), to = clamp01(p / 0.03);
    u.uPour.value = 1.05 * run;
    kinds.thread.landed = to > 0 && from < 1 ? 1 : 0;
    const [x, z] = oilPath(run), c = Math.cos(POUR_TURN), s = Math.sin(POUR_TURN);
    oilThread.value.set(c * x + s * z, c * z - s * x, Math.max(1 - to, from), 1);

    const first = clamp01((p - 0.19) / 0.18), second = clamp01((p - 0.36) / 0.18);
    scissors.root.visible = first > 0 && second < 1;
    // The far cut first, so that the scissors never hide what they have just done.
    const one = scissors.pose(0, first), two = second > 0 ? scissors.pose(1, second) : 1;
    u.uCutAt.value.set(first < 1 ? one : 0, two);
    u.uSquash.value.set(ramp(0.2, 0.4, first) * (1 - 0.35 * ramp(0.9, 1, first)), ramp(0.2, 0.4, second) * (1 - 0.35 * ramp(0.9, 1, second)));

    const apart = ramp(0.53, 0.76, p), far = 0.052 * apart;
    u.uApart.value = ramp(0, 0.03, apart);
    u.uSlice.value.set(Math.cos(middle) * far, Math.sin(middle) * far, 0.007 * Math.sin(Math.PI * apart), 0.10 * apart);
    kinds.strands.landed = p < 0.53 ? 0 : 1;
    // Light gets into the gap.
    contact.material.uniforms['uStrength']!.value = 0.85 - 0.4 * apart;
    underSlice.visible = apart > 0;
    underSlice.material.uniforms['uStrength']!.value = 0.7 * apart;
    underSlice.position.set(Math.cos(middle) * (far + 0.092), underSlice.position.y, Math.sin(middle) * (far + 0.092));
    steam.amount.value = clamp01((p - 0.5) / 0.35);
    steam.mesh.visible = steam.amount.value > 0 && steam.amount.value < 1;
  };

  const shade = (inside: number): number => 1 - (theme === 'light' ? 0.36 : 0.12) * inside;

  /** Contact shadow, on the page or on the tray. */
  const stand = (strength: number, tray: number): void => {
    contact.visible = strength * (1 - tray) > 0;
    onTray.visible = strength * tray > 0;
    contact.material.uniforms['uStrength']!.value = 0.85 * strength * (1 - tray);
    onTray.material.uniforms['uStrength']!.value = 1.1 * strength * tray;
  };

  /** Dries first, then browns. */
  const crust = (cooked: number, brown: number): void => {
    dough.uRelief.value = mix(0.3, 0.55, cooked);
    dough.uFlour.value = mix(0.32, 0.1, cooked);
    dough.uWet.value = mix(0.7, 0.05, cooked);
    dough.uToast.value = brown;
  };

  const apply = (): void => {
    reset();
    acts[act](progress);
  };

  const paint = (): void => {
    scissors.glow = theme === 'light' ? 1.15 : 0.6;
    steam.strength.value = theme === 'light' ? 0.85 : 0.45;
  };

  /** Same numbers as the second ball at the end of `stretch`. */
  const buildBall = (ctx: StageContext): void => {
    cells = createCells();
    second = new Body(dim, cells, 'small', ctx.quality);
    const u = second.uniforms;
    u.uDome.value.set(SECOND_BALL.provedHalfWidth, SECOND_BALL.provedHalfWidth * 0.985, SECOND_BALL.provedHeight, 0.0135);
    u.uDomePower.value.set(2.12, 2.9);
    u.uYaw.value = 2.2;
    u.uOctaves.value = 2;
    // The same picture as the plain one, and it can also open into a disc.
    second.rich = true;
    second.prepare('disc');
    contact2 = createContactShadow(ctx.uniforms);
  };

  const SPECS: Partial<Record<Garnish, () => PieceSpec>> = { garlic, herbs, rounds, slabs, ham, strips, burrata };
  /** Compiles a late topping, skin and shadow, before anything waits for it. */
  const compile = async (kind: Pieces): Promise<void> => {
    const { renderer, camera, scene } = stage, { geometry, material, customDepthMaterial } = kind.mesh;
    const skin = renderer.compileAsync(new Group().add(new Mesh(geometry, material)), camera, scene);
    if (!kind.mesh.castShadow || !customDepthMaterial) return void await skin;
    // Shadows are drawn into a render target, which needs its own shader variant.
    const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType }), before = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    const shadow = renderer.compileAsync(new Mesh(geometry, customDepthMaterial), camera, scene);
    renderer.setRenderTarget(before);
    await Promise.all([skin, shadow]);
    target.dispose();
  };
  const dress = async (index: number): Promise<void> => {
    const one = IDEAS[index]!(), late: Pieces[] = [];
    for (const name of Object.keys(one.garnish) as Garnish[]) {
      let kind = garnishes[name];
      if (!kind) {
        garnishes[name] = kind = new Pieces(SPECS[name]!(), food, quality, 0.5);
        kind.landed = 0;
        served.add(kind.mesh);
      }
      kind.add(one.garnish[name]!);
      // Those of the story were compiled before mounting.
      if (!Object.values(kinds).includes(kind)) late.push(kind);
      await pause();
      if (disposed) return;
    }
    const compiled = Promise.all(late.map((kind) => {
      let done = compiling.get(kind);
      if (!done) compiling.set(kind, done = compile(kind));
      return done;
    }));
    const maps = await createIdeaMaps(one, index, fields);
    await compiled;
    if (disposed) return maps.dispose();
    for (const map of new Set([maps.cheese, maps.marks, maps.kinds])) {
      stage.renderer.initTexture(map);
      await pause();
    }
    if (disposed) return maps.dispose();
    ideas.set(index, maps);
    if (act !== 'ideas' || (idea.from !== index && idea.to !== index)) return;
    apply();
    stage.invalidate();
  };
  /** Three.js breaks if a material goes away while it is still compiling. */
  const compiling = new Map<Pieces, Promise<void>>();
  const prepareIdea = (index: number): Promise<void> => {
    let done = dressing.get(index);
    if (!done && ready && IDEAS[index]) dressing.set(index, done = dress(index));
    return done ?? Promise.resolve();
  };
  const idle = (): Promise<unknown> => new Promise((resolve) => ('requestIdleCallback' in window ? requestIdleCallback(resolve, { timeout: 400 }) : setTimeout(resolve, 30)));
  const dressAll = async (): Promise<void> => {
    for (let index = 0; index < IDEAS.length && !disposed; index++) {
      await idle();
      if (!disposed) await prepareIdea(index);
    }
  };

  return {
    id: 'pizza',
    acts: ACTS,
    root,
    live: false,

    async init(ctx) {
      stage = ctx;
      theme = ctx.theme;
      quality = ctx.quality;
      disc = new Disc(dough, food, quality);
      sheet = new Sheet(food, quality);
      const make = (spec: PieceSpec, fall?: number): Pieces => new Pieces(spec, food, quality, fall);
      kinds = {
        spoons: make(spoonfuls(SPOONS), 0.6), salt: make(salt(SALT, gone), 0.5), thread: make(thread(oilThread), 0.01),
        basil: make(basil(BASIL, wilt), 0.6), mozzarella: make(mozzarella(CHUNKS), 0.6), pepperoni: make(pepperoni(PEPPERONI, curl), 0.6), parmesan: make(parmesan(PARMESAN), 0.5),
        strands: make(strands(STRANDS), 0.01),
      };
      await pause();
      garnishes.basil = kinds.basil;
      garnishes.pepperoni = kinds.pepperoni;
      garnishes.parmesan = kinds.parmesan;
      contact = createContactShadow(ctx.uniforms);
      contact.scale.set(0.3472, 1, 0.3472);
      onTray = createContactShadow(ctx.uniforms);
      onTray.material.uniforms['uShadowColor'] = { value: new Color(0x000000) };
      onTray.scale.copy(contact.scale);
      underSlice = createContactShadow(ctx.uniforms);
      underSlice.scale.set(0.12, 1, 0.12);
      await pause();
      scissors = new Scissors(ctx.environment);
      steam = new Steam(food);
      buildBall(ctx);
      served.add(underSlice, scissors.root, steam.mesh, contact, onTray, disc.mesh, sheet.mesh, ...Object.values(kinds).map((kind) => kind.mesh));
      root.add(served, contact2, second.mesh);
      // The driver compiles in the background while the maps are drawn here.
      const rest = breathe();
      for (const part of [...served.children, contact2, second.mesh]) {
        await rest();
        ctx.renderer.compile(part, ctx.camera, ctx.scene);
      }
      dough.uDoughNoise.value = await createDoughNoise();
      fields = await createFields();
      food.uGrain.value = dough.uDoughNoise.value;
      food.uBase.value = fields.base;
      food.uSauceMap.value = fields.sauce;
      bare = createBareMaps();
      food.uRim.value = fields.rim;
      food.uRing.value = fields.ring;
      food.uCrumb.value = fields.crumb;
      ready = true;
      paint();
      apply();
      // Not awaited: the page must not wait for pizzas that are at the very end of it.
      warming = window.setTimeout(() => void dressAll(), 200);
    },
    setProgress(next, nextAct) {
      act = nextAct;
      progress = clamp01(next);
      apply();
    },
    setIdea(from, to, t) {
      idea.from = from;
      idea.to = to;
      idea.t = clamp01(t);
      if (!ready || act !== 'ideas') return;
      if (!ideas.has(to)) void prepareIdea(to);
      if (!ideas.has(from)) void prepareIdea(from);
      apply();
    },
    prepareIdea,
    resize() {},
    setTheme(next) {
      theme = next;
      if (!ready) return;
      paint();
      apply();
    },
    setQuality(next: Quality) {
      quality = next;
      if (!ready) return;
      for (const part of new Set([disc, sheet, second, ...Object.values(kinds), ...Object.values(garnishes)])) part.setQuality(next);
    },
    dispose() {
      disposed = true;
      clearTimeout(warming);
      for (const [kind, compiled] of compiling) void compiled.finally(() => kind.dispose());
      for (const name in garnishes) {
        const kind = garnishes[name as Garnish]!;
        if (!compiling.has(kind) && !Object.values(kinds).includes(kind)) kind.dispose();
      }
      for (const part of [disc, sheet, second, ...Object.values(kinds)]) part.dispose();
      for (const mesh of [contact, onTray, contact2, underSlice]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      cells.dispose();
      scissors.dispose();
      steam.dispose();
      fields.dispose();
      for (const maps of [bare, ...ideas.values()]) maps.dispose();
      dough.uDoughNoise.value?.dispose();
    },
    framing, lighting,
  };
}
