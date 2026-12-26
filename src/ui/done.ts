import type { StepId } from '../content/recipe';
import { cheer, puff } from './flour';
import { load, save } from './storage';

const KEY = 'steps-done';
const LEGACY_KEY = 'done';
/** The end has been celebrated, until the reader starts again. */
const CHEERED_KEY = 'steps-cheered';
export const STEPS: readonly StepId[] = ['mix', 'rest', 'folds', 'cold', 'divide', 'proof', 'preheat', 'stretch', 'bake1', 'bake2'];

/** The 8 steps of the old page: its step 2 joined the rest and the folds, and its step 8 both bakes. */
const LEGACY: Record<string, readonly StepId[]> = {
  1: ['mix'], 2: ['rest', 'folds'], 3: ['cold'], 4: ['divide'], 5: ['proof'], 6: ['preheat'], 7: ['stretch'], 8: ['bake1', 'bake2'],
};

function list(json: string | null): unknown[] {
  try {
    const value: unknown = JSON.parse(json ?? '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function read(): Set<StepId> {
  const saved = load(KEY);
  // The old key is read once and never written, so nothing is lost if this page is rolled back.
  const ids = saved === null ? list(load(LEGACY_KEY)).flatMap((id) => LEGACY[String(id)] ?? []) : list(saved);
  return new Set(STEPS.filter((id) => ids.includes(id)));
}

let done = read();
/** What the last reset took away. */
let undo: Set<StepId> | undefined;
const listeners = new Set<() => void>();

function commit(): void {
  save(KEY, JSON.stringify(STEPS.filter((id) => done.has(id))));
  render();
}

export const isDone = (id: StepId): boolean => done.has(id);
export const firstPending = (): StepId => STEPS.find((id) => !done.has(id)) ?? 'mix';
export const onDone = (listener: () => void): void => void listeners.add(listener);

/** The button gets the answer: a pinch of flour, or the whole cloud with the last step. */
export function toggleDone(id: StepId, button: HTMLElement): void {
  undo = undefined;
  const added = !done.delete(id);
  if (added) done.add(id);
  commit();
  if (!added) return;
  puff(button);
  if (done.size < STEPS.length || load(CHEERED_KEY)) return;
  save(CHEERED_KEY, '1');
  cheer(button);
}

function render(): void {
  for (const button of document.querySelectorAll<HTMLElement>('[data-done]')) button.setAttribute('aria-pressed', String(done.has(button.dataset['done'] as StepId)));
  for (const mark of document.querySelectorAll<HTMLElement>('.bar [data-step], [data-go]')) {
    mark.toggleAttribute('data-ready', done.has((mark.dataset['step'] ?? mark.dataset['go']) as StepId));
  }
  for (const button of document.querySelectorAll<HTMLElement>('[data-reset]')) button.hidden = !done.size;
  for (const button of document.querySelectorAll<HTMLElement>('[data-undo]')) button.hidden = !undo;
  for (const tally of document.querySelectorAll('[data-tally]')) tally.textContent = String(done.size);
  for (const listener of listeners) listener();
}

export function setupDone(): void {
  if (load(KEY) === null && done.size) commit();
  else render();
  document.addEventListener('click', (event) => {
    const target = event.target as Element;
    const button = target.closest<HTMLElement>('[data-done]');
    if (button) toggleDone(button.dataset['done'] as StepId, button);
    // One takes the place of the other, and the focus with it: a floury finger can always go back.
    const swap = target.closest<HTMLElement>('[data-reset], [data-undo]');
    if (!swap) return;
    const back = 'undo' in swap.dataset;
    [done, undo] = back ? [undo ?? done, undefined] : [new Set(), done];
    if (!back) save(CHEERED_KEY, '');
    else if (done.size === STEPS.length) save(CHEERED_KEY, '1');
    commit();
    swap.parentElement!.querySelector<HTMLElement>(back ? '[data-reset]' : '[data-undo]')!.focus({ preventScroll: true });
  });
  // The page can be open twice, for example in the browser and as an app.
  addEventListener('storage', ({ key }) => {
    if (key !== KEY) return;
    done = read();
    undo = undefined;
    render();
  });
}
