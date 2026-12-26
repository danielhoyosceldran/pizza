import type { ActId } from '../content/acts';
import { clamp01, mix, ramp } from '../three/elements/dough/ease';
import { pressure } from './hero';

const pieces = <T extends string>(selector: T): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(selector)];
const pizza = pieces('.word > .fit i, .word > span > .fit i').map((letter) => ({ letter, height: Number(letter.style.getPropertyValue('--y')) }));
const under = pieces('.under');
const heroText = pieces('.hero .kicker, .hero h1, .hero .intro');
const titleOf = (act: ActId): HTMLElement => document.getElementById(`${act}-title`)!;
const folds = titleOf('folds'), stretch = titleOf('stretch'), bake2 = titleOf('bake2');

/** Set only when it changes: most frames leave the letters as they were. */
const last = new WeakMap<HTMLElement, string>();
function transform(element: HTMLElement, value: string): void {
  if (last.get(element) === value) return;
  last.set(element, value);
  element.style.transform = value;
}
const scale = (element: HTMLElement, x: number, y: number): void => transform(element, `scale(${x.toFixed(4)}, ${y.toFixed(4)})`);

/** The letters answer to the dough and keep their volume: what they lose in height they gain in width. Pure, like the scenes. */
const acts: Partial<Record<ActId, (p: number) => void>> = {
  hero(p) {
    const weight = pressure(p);
    for (const { letter, height } of pizza) scale(letter, 1, 1 - (1 - height) * weight);
    // The lines below take a little of the blow.
    for (const line of under) scale(line, 1, 1 - 0.09 * Math.max(0, weight - 1) / 0.28);
    const gone = ramp(0.4, 0.6, p);
    for (const text of heroText) {
      text.style.opacity = String(1 - gone);
      if (text.tagName !== 'H1') transform(text, `translateY(${(-28 * gone).toFixed(1)}px)`);
    }
  },
  /** Grows with each pull and comes back when the hand lets go. The pulls get shorter. */
  folds(p) {
    const round = Math.min(3, Math.floor(p * 4)), t = p * 4 - round;
    const pull = ramp(0.02, 0.36, t) * (1 - ramp(0.44, 0.7, t)) * (1 - 0.15 * round);
    const settle = -0.18 * Math.sin(clamp01((t - 0.62) / 0.26) * Math.PI);
    const up = innerWidth < innerHeight ? 0.1 : 0.26;
    scale(folds, 1 - 0.1 * (pull + settle), 1 + up * (pull + settle));
  },
  /** Tall and narrow like the ball, then flat and wide like the disc, one press at a time. */
  stretch(p) {
    const step = clamp01((p - 0.15) / 0.4) * 6, press = Math.min(5, Math.floor(step));
    const flat = (press + ramp(0, 0.7, step - press)) / 6;
    const tall = innerWidth < innerHeight ? 0.12 : 0.24;
    scale(stretch, mix(0.8, 1, flat), mix(1 + tall, 1, flat));
  },
  /** Swells in the heat. */
  bake2(p) {
    const swell = ramp(0.45, 0.85, p);
    scale(bake2, 1, mix(0.86, 1, swell));
  },
};

let shown: ActId | undefined;
/** The act on screen moves its letters; the ones around it wait at their first or last pose. */
export function moveLetters(act: ActId, progress: number, order: readonly ActId[]): void {
  if (act !== shown) {
    const at = order.indexOf(act);
    for (const other of Object.keys(acts) as ActId[]) if (other !== act) acts[other]!(order.indexOf(other) < at ? 1 : 0);
    shown = act;
  }
  acts[act]?.(progress);
}

export function releaseLetters(): void {
  for (const element of [...pizza.map(({ letter }) => letter), ...under, ...heroText, folds, stretch, bake2]) {
    element.style.transform = element.style.opacity = '';
    last.delete(element);
  }
  shown = undefined;
}
