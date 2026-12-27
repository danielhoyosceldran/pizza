import type { ActId } from '../content/acts';
import { mix, ramp } from '../three/elements/dough/ease';
import type { Mood } from '../three/types';
import { ACTS } from './score';

/**
 * What the text stands on: the light of the page itself, laid over the scene on the side of the text. It is one layer that never
 * moves, so it has no edge that climbs the screen, and it takes the same mix of moods as the backdrop, so it is never another colour.
 */
export interface Shade {
  readonly element: HTMLElement;
  /** Reads the colours of the theme again. */
  repaint(): void;
  show(act: ActId, progress: number, weights: Readonly<Record<Mood, number>>): void;
}

/** Right edge of the text in landscape, in % of the width without the margin, and top of the text in portrait, in % of the height. */
const EDGE: Partial<Record<ActId, number>> = { ingredients: 38, preheat: 36, bake1: 36, bake2: 36, finish: 31, ideas: 38 };
const LINE: Partial<Record<ActId, number>> = { hero: 38, ingredients: 38, folds: 52, ideas: 54 };
const MOODS: readonly Mood[] = ['ambient', 'cold', 'fire'];

/** Pale flour or white dust fills the screen here, and a short fade would draw a panel on it. */
const cloud: Partial<Record<ActId, (p: number) => number>> = {
  hero: () => 1,
  ingredients: (p) => 1 - ramp(0.1, 0.25, p),
  proof: (p) => ramp(0.55, 0.8, p),
  preheat: (p) => 1 - ramp(0.2, 0.35, p),
};

/** How much it covers. Dark ink on light needs it only over the oven and over the shadow of the ball. */
const strength: Record<'light' | 'dark', (act: ActId, p: number, fire: number, tall: boolean) => number> = {
  dark: (act, p, _, tall) => (act === 'hero' ? 0.95 * ramp(0.6, 0.95, p) : tall && (act === 'preheat' || act === 'stretch') ? mix(0.95, 1, act === 'preheat' ? ramp(0.8, 1, p) : 1 - ramp(0.2, 0.4, p)) : 0.95),
  light(act, p, fire, tall) {
    // The white enamel is ground enough until the camera backs away from it.
    if (act === 'preheat') return fire * ramp(0.29, 0.39, p);
    // On a phone the ball comes up through the place of the text: it appears from behind.
    if (tall && (act === 'stretch' || act === 'bake1')) return 1;
    if (act === 'stretch') return Math.max(fire, 0.6 * ramp(0.03, 0.1, p));
    if (act === 'bake1') return Math.max(fire, 0.6 * (1 - ramp(0.1, 0.25, p)));
    return fire;
  },
};

export function createShade(): Shade {
  const root = document.documentElement;
  const element = document.createElement('div');
  element.className = 'shade';
  let colors: number[][] = [];
  const last: Record<string, string> = {};
  const set = (name: string, value: string): void => {
    if (last[name] === value) return;
    last[name] = value;
    element.style.setProperty(name, value);
  };
  const repaint = (): void => {
    const style = getComputedStyle(root);
    colors = MOODS.map((mood) => {
      const hex = style.getPropertyValue(`--${mood}-bg`).trim();
      return [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
    });
  };
  repaint();
  // Stars cross these letters: their outline is the colour of the air, whatever it is now.
  const crossed = [...document.querySelectorAll<HTMLElement>('.frame > .time .rest')];
  return {
    element,
    repaint,
    show(act, p, weights) {
      const next = ACTS[ACTS.indexOf(act) + 1] ?? act;
      const reach = (of: Partial<Record<ActId, number>>, usual: number): string => mix(of[act] ?? usual, of[next] ?? usual, ramp(0.88, 1, p)).toFixed(2);
      set('--edge', `${reach(EDGE, 40)}`);
      set('--line', `${reach(LINE, 50)}`);
      const dark = root.dataset['theme'] === 'dark';
      // The dough of the folds comes down to the text: a long fade would eat its foot.
      const short = act === 'folds' ? 0.5 * ramp(0, 0.06, p) * (1 - ramp(0.92, 1, p)) : 0;
      set('--spread', (mix(1, 1.8, dark ? cloud[act]?.(p) ?? 0 : 0) - short).toFixed(3));
      const air = `rgb(${[0, 1, 2].map((i) => MOODS.reduce((sum, mood, k) => sum + weights[mood] * colors[k]![i]!, 0).toFixed(1)).join(' ')})`;
      if (last['background-color'] !== air) for (const text of crossed) text.style.setProperty('--air', air);
      set('background-color', air);
      set('opacity', strength[dark ? 'dark' : 'light'](act, p, weights.fire, innerHeight > innerWidth).toFixed(3));
    },
  };
}
