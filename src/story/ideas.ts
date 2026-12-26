import { gsap } from 'gsap';
import type { PizzaModule } from '../three/elements/pizza';

/** Milliseconds are not enough here: the toppings leave one by one and the new ones fall. */
const SECONDS = 1.3;

/** Opening an idea of the list changes the pizza. The rule for changing one's mind half way is written next to setIdea(). */
export function dressIdeas(pizza: PizzaModule, draw: () => void, onScreen: () => boolean): () => void {
  const rows = [...document.querySelectorAll<HTMLDetailsElement>('details[data-idea]')];
  const indexOf = (row: HTMLElement): number => Number(row.dataset['idea']);
  const now = { from: 0, to: 0, t: 1 };
  let tween: gsap.core.Tween | undefined;
  let turn = 0;
  const apply = (): void => {
    pizza.setIdea(now.from, now.to, now.t);
    if (onScreen()) draw();
  };

  const change = async (next: number): Promise<void> => {
    if (next === now.to) return;
    const mine = ++turn;
    tween?.kill();
    if (now.t < 0.5) now.to = next;
    else Object.assign(now, { from: now.to, to: next, t: 1 - now.t });
    const ready = pizza.prepareIdea(next);
    if (!onScreen()) {
      now.t = 1;
      await ready;
      return void (mine === turn && apply());
    }
    const go = (t: number): gsap.core.Tween => (tween = gsap.to(now, { t, duration: (t - now.t) * SECONDS, ease: 'none', onUpdate: apply }));
    // Half way there is only the base: it can wait there if the toppings are still being made.
    if (now.t < 0.5) await go(0.5);
    await ready;
    if (mine === turn) go(1);
  };

  const listeners = new AbortController();
  for (const row of rows) {
    row.addEventListener('toggle', () => { if (row.open) void change(indexOf(row)); }, listeners);
    row.querySelector('summary')!.addEventListener('pointerenter', () => void pizza.prepareIdea(indexOf(row)), listeners);
  }
  // Opened before the 3D arrived, for example by searching in the page.
  const open = rows.find((row) => row.open);
  if (open) now.from = now.to = indexOf(open);
  apply();
  return () => {
    turn++;
    tween?.kill();
    listeners.abort();
  };
}
