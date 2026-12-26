import type { StepId } from '../content/recipe';
import { isDone, onDone } from './done';
import { onPlace } from './place';

/** On a phone the bar only has room for the current step: it is a button that opens the list with all of them. */
const bar = document.querySelector<HTMLElement>('.bar')!;
const button = bar.querySelector<HTMLButtonElement>('#steps-open')!;
const here = button.querySelector<HTMLElement>('.place')!;
const list = bar.querySelector<HTMLElement>('.steps')!;
const scrim = document.querySelector<HTMLElement>('.scrim')!;
const inline = matchMedia('(min-width: 768px)');

const isOpen = (): boolean => button.getAttribute('aria-expanded') === 'true';

function set(open: boolean): void {
  if (open === isOpen()) return;
  button.setAttribute('aria-expanded', String(open));
  bar.toggleAttribute('data-open', open);
  scrim.toggleAttribute('data-open', open);
  // Low screens do not fit the twelve rows.
  if (open) list.querySelector('[aria-current]')?.scrollIntoView({ behavior: 'instant', block: 'nearest' });
}

export function setupSteps(): void {
  button.addEventListener('click', () => set(!isOpen()));
  // On the way down: the finger is telling the list to go away, there is no need to wait for it to lift.
  scrim.addEventListener('pointerdown', () => set(false));
  list.addEventListener('click', (event) => {
    // The browser takes the focus to the section, like with any other link to a part of the page.
    if ((event.target as Element).closest('a')) set(false);
  });
  bar.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !isOpen()) return;
    set(false);
    button.focus({ preventScroll: true });
  });
  bar.addEventListener('focusout', ({ relatedTarget }) => {
    if (isOpen() && relatedTarget && !list.contains(relatedTarget as Node) && relatedTarget !== button) set(false);
  });
  inline.addEventListener('change', () => set(false));
  let step: string | undefined;
  const mark = (): void => void button.toggleAttribute('data-ready', isDone(step as StepId));
  onPlace((link) => {
    step = link.parentElement!.dataset['step'];
    here.replaceChildren(...[...link.childNodes].map((node) => node.cloneNode(true)));
    mark();
  });
  onDone(mark);
}
