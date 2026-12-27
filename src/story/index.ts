import { gsap } from 'gsap';
import type { ActId } from '../content/acts';
import type { DoughElement } from '../three/elements/dough';
import { ramp } from '../three/elements/dough/ease';
import type { FlourModule } from '../three/elements/flour';
import type { PizzaModule } from '../three/elements/pizza';
import { loadElement } from '../three/loader';
import { openContext, Stage } from '../three/stage';
import type { ElementId, ElementModule, Framing, Lighting, Theme } from '../three/types';
import { landedOn, onRelayout, setMood, updatePlace, useFlow } from '../ui/place';
import { endLanding, framingOnTitle, land, landing, measureTitle } from './hero';
import { dressIdeas } from './ideas';
import { moveLetters, releaseLetters } from './letters';
import { followScroll, type Scroll } from './scroll';
import { ACTS, SCORE } from './score';
import { createShade } from './shade';

const root = document.documentElement;
const themeNow = (): Theme => (root.dataset['theme'] === 'dark' ? 'dark' : 'light');
const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const idle = (): Promise<unknown> => new Promise((resolve) => ('requestIdleCallback' in window ? requestIdleCallback(resolve, { timeout: 1500 }) : setTimeout(resolve, 60)));

let stop: (() => void) | undefined;

/** Connects the scenes to the page. Safe to call twice. */
export function startStory(): void {
  if (stop) return;
  const canvas = document.createElement('canvas');
  // One slow thing per turn: the page may already be scrolling.
  let later = setTimeout(() => {
    openContext(canvas);
    later = setTimeout(() => { stop = play(canvas); }, 30);
  });
  stop = () => clearTimeout(later);
}
export function stopStory(): void {
  stop?.();
  stop = undefined;
}

function play(canvas: HTMLCanvasElement): () => void {
  const slot = document.querySelector<HTMLElement>('#stage')!;
  const cook = document.querySelector<HTMLDialogElement>('#cook')!;
  const shade = createShade();
  slot.append(canvas, shade.element);

  const mounted = new Map<ElementId, ElementModule>();
  const loading = new Map<ElementId, Promise<ElementModule>>();
  const listeners = new AbortController();
  const now = { act: ACTS[0]!, progress: 0, scroll: 0 };
  let scroll: Scroll | undefined;
  let undress: (() => void) | undefined;
  let lastMove = 0;
  let entered = false;
  let over = false;

  /** Stills come back in every act, at the same heights: nothing moves. */
  const close = (): void => {
    over = true;
    delete root.dataset['stage'];
    root.dataset['late'] = '';
    for (const act of ACTS) delete document.getElementById(act)!.dataset['live'];
    releaseLetters();
    updatePlace();
  };

  let stage: Stage;
  try {
    stage = new Stage({
      canvas,
      theme: themeNow(),
      onMood: (weights) => { if (root.dataset['stage'] === 'live') setMood(weights); },
      onContextLost: close,
      onResize: () => {
        if (!scroll) return;
        measureTitle(slot.clientHeight);
        scroll.turn();
      },
    });
  } catch {
    // No 3D on this device after all: the page takes its natural heights, with the reader in the same place.
    canvas.remove();
    shade.element.remove();
    useFlow();
    return () => {};
  }

  const ready = (act: ActId): boolean => SCORE[act].cast.every((id) => mounted.has(id));

  /** Camera of the act, with what only the page knows: where the title is, and how a scene arrives after another. */
  const frame = (lead: ElementModule, act: ActId, p: number, y: number): Framing => {
    const { viewport } = stage.context;
    const framing = lead.framing(p, act, viewport);
    if (act === 'hero') return framingOnTitle(framing, lead.framing(0, act, viewport), p, y, viewport);
    // The oven has gone and the ball was never there: it comes up from below with the page. Upright, below is the text: it comes from above.
    const far = act === 'stretch' ? (viewport.portrait ? 0.95 * (1 - Math.min(1, p / 0.05)) ** 1.5 : -2 * (1 - Math.min(1, p / 0.07)) ** 1.5) : 0;
    return far ? { ...framing, anchor: [framing.anchor?.[0] ?? 0, (framing.anchor?.[1] ?? 0) + far] } : framing;
  };
  const light = (lead: ElementModule, act: ActId, p: number): Lighting => {
    const lighting = lead.lighting(p, act, stage.context.theme);
    if (act !== 'stretch') return lighting;
    // The fire of the oven goes out slowly behind the ball.
    return { ...lighting, mix: { mood: 'fire', amount: Math.max(lighting.mix?.amount ?? 0, 1 - ramp(0, 0.1, p)) } };
  };

  /** Puts the scene that belongs to the scroll on the stage. */
  const pose = ({ act, progress: p, scroll: y } = now): void => {
    const { cast } = SCORE[act];
    for (const [id, element] of mounted) element.root.visible = cast.includes(id);
    for (const id of cast) mounted.get(id)!.setProgress(p, act);
    const lead = mounted.get(cast[0])!;
    stage.setFraming(frame(lead, act, p, y));
    stage.setLighting(light(lead, act, p));
    shade.show(act, p, stage.rig.weights);
  };

  const show = (act: ActId, progress: number, y: number): void => {
    if (over) return;
    if (y !== now.scroll) lastMove = performance.now();
    Object.assign(now, { act, progress, scroll: y });
    if (act !== 'hero') endLanding();
    if (!ready(act)) {
      delete root.dataset['stage'];
      return;
    }
    if (root.dataset['stage'] !== 'live') root.dataset['stage'] = 'live';
    if (!entered) enter();
    pose();
    moveLetters(act, progress, ACTS);
  };

  /** The dough falls once, and only on whoever comes in through the front door before the still has taken its place. */
  const enter = (): void => {
    entered = true;
    if (now.act !== 'hero' || now.scroll > 4 || landedOn() || 'late' in root.dataset) return;
    land(mounted.get('dough') as DoughElement, mounted.get('flour') as FlourModule, () => {
      if (now.act === 'hero' && !over) moveLetters('hero', now.progress, ACTS);
      stage.invalidate();
    });
  };

  /** How many acts away an element is needed. What comes counts less than what has passed. */
  const distance = (id: ElementId): number => {
    const at = ACTS.indexOf(now.act);
    return Math.min(...ACTS.map((act, i) => (SCORE[act].cast.includes(id) ? (i < at ? (at - i) * 1.5 : i - at) : Infinity)));
  };
  const fetch = (id: ElementId): Promise<ElementModule> => {
    let element = loading.get(id);
    if (!element) loading.set(id, element = loadElement(id));
    return element;
  };
  const quiet = (): boolean => landing.t >= 3 && performance.now() - lastMove > 300 && !document.hidden;
  /** Shows each act of an element to the GPU before anyone sees it. */
  const rehearse = async (id: ElementId): Promise<void> => {
    const element = mounted.get(id)!;
    for (const act of ACTS) {
      if (!SCORE[act].cast.includes(id)) continue;
      for (const p of [0.5, 0.88]) {
        while (!over && !quiet()) await pause(120);
        await idle();
        if (over) return;
        const trial = (): void => {
          for (const [other, { root: group }] of mounted) group.visible = other === id;
          element.setProgress(p, act);
          stage.setFraming(element.framing(p, act, stage.context.viewport));
        };
        await stage.warm(element, trial, () => { if (ready(now.act)) pose(); });
      }
    }
  };

  const loadAll = async (): Promise<void> => {
    const missing = new Set<ElementId>(['dough', 'flour', 'ingredients', 'oven', 'pizza']);
    for (const id of SCORE[now.act].cast) void fetch(id).catch(() => {});
    while (missing.size && !over) {
      const id = [...missing].sort((a, b) => distance(a) - distance(b))[0]!;
      // Building and compiling wait for a quiet moment, unless the scene is about to come in. Asked again each time: the reader may be somewhere else by then.
      if (distance(id) > 1 && !quiet()) {
        await pause(120);
        continue;
      }
      if (distance(id) > 0) await idle();
      if (over) return;
      missing.delete(id);
      try {
        const element = await fetch(id);
        element.root.visible = false;
        // What the file did on arrival was enough for one turn.
        await pause(0);
        if (over) return;
        await stage.mount(element);
        if (over) return;
        mounted.set(id, element);
      } catch (error) {
        // Its acts keep their stills.
        console.warn(`3D: ${id}`, error);
        continue;
      }
      if (id === 'pizza') {
        undress = dressIdeas(mounted.get('pizza') as PizzaModule, () => stage.invalidate(), () => now.act === 'ideas' && root.dataset['stage'] === 'live');
      }
      for (const act of ACTS) document.getElementById(act)!.toggleAttribute('data-live', ready(act));
      show(now.act, now.progress, now.scroll);
    }
    // In the order they will be seen. An act seen before its turn draws just the same, with a slower first frame.
    for (const id of [...mounted.keys()].sort((a, b) => distance(a) - distance(b))) await rehearse(id);
    root.dataset['cast'] = 'complete';
  };

  const begin = setTimeout(() => {
    measureTitle(slot.clientHeight);
    scroll = followScroll(slot, show);
    scroll.refresh();
    void loadAll();
  });

  const relayout = (): void => {
    if (over) return;
    measureTitle(slot.clientHeight);
    scroll?.refresh();
  };
  onRelayout(relayout, listeners.signal);
  // Late fonts or bigger text. The list of ideas is left out: it opens and closes, and nothing comes after it.
  const heights = new ResizeObserver(debounce(relayout));
  for (const act of ACTS) if (act !== 'ideas') heights.observe(document.getElementById(act)!);

  const page = new MutationObserver(() => {
    if (stage.context.theme === themeNow() || over) return;
    stage.setTheme(themeNow());
    shade.repaint();
    if (ready(now.act)) pose();
    // Now, not in the next frame: the transition between themes takes its picture right after.
    stage.render();
  });
  page.observe(root, { attributeFilter: ['data-theme'] });
  // The cooking mode covers the whole page.
  const covered = new MutationObserver(() => { stage.paused = cook.open; });
  covered.observe(cook, { attributeFilter: ['open'] });

  return () => {
    over = true;
    clearTimeout(begin);
    listeners.abort();
    heights.disconnect();
    page.disconnect();
    covered.disconnect();
    undress?.();
    endLanding();
    scroll?.kill();
    close();
    delete root.dataset['late'];
    delete root.dataset['cast'];
    stage.dispose();
    canvas.remove();
    shade.element.remove();
  };
}

function debounce(run: () => void): () => void {
  const later = gsap.delayedCall(0.15, run).pause();
  return () => void later.restart(true);
}
