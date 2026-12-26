import type { StepId } from '../content/recipe';
import { firstPending, isDone, onDone, STEPS, toggleDone } from './done';
import { byKeyboard, EASE_OUT, isStill } from './motion';
import { currentAct, jumpTo, paintChrome } from './place';

const dialog = document.querySelector<HTMLDialogElement>('#cook')!;
const sheet = dialog.querySelector<HTMLElement>('.sheet')!;
const [previous, done, next] = ['previous', 'done', 'next'].map((name) => dialog.querySelector<HTMLButtonElement>(`#cook-${name}`)!) as [HTMLButtonElement, HTMLButtonElement, HTMLButtonElement];
const numbers = [...dialog.querySelectorAll<HTMLElement>('[data-go]')];

let step: StepId = 'mix';
let opened: StepId = 'mix';

/** The text comes from the page itself, in both languages. */
function copy(from: string, selector: string): Element[] {
  return [...document.querySelectorAll(`#${from} :is(.frame, .text) > :is(${selector})`)].map((piece) => {
    const clone = piece.cloneNode(true) as Element;
    clone.removeAttribute('id');
    return clone;
  });
}

/** The text is there and can be read from the first frame: only its place moves, from the side it comes from. */
function show(id: StepId, moving = false): void {
  const index = STEPS.indexOf(id), side = Math.sign(index - STEPS.indexOf(step));
  step = id;
  dialog.dataset['mood'] = document.getElementById(id)!.dataset['mood'];
  const leaf = document.createElement('div');
  leaf.append(...copy(id, '.time'), ...copy(id, '.title, .glance, .detail'), ...(id === 'bake2' ? copy('finish', '.title, .glance') : []));
  sheet.replaceChildren(leaf);
  if (moving && side && !isStill()) leaf.animate({ transform: [`translateX(${side * 36}px)`, 'none'] }, { duration: 220, easing: EASE_OUT });
  sheet.scrollTop = 0;
  for (const number of numbers) {
    if (number.dataset['go'] === id) number.setAttribute('aria-current', 'step');
    else number.removeAttribute('aria-current');
  }
  // Not disabled: that would throw away the focus at both ends.
  previous.setAttribute('aria-disabled', String(index === 0));
  next.setAttribute('aria-disabled', String(index === STEPS.length - 1));
  renderDone();
  paintChrome(dialog);
}

const renderDone = (): void => done.setAttribute('aria-pressed', String(isDone(step)));

function move(by: number, moving: boolean): void {
  const id = STEPS[STEPS.indexOf(step) + by];
  if (id) show(id, moving);
}

let lock: WakeLockSentinel | null = null;
async function keepAwake(): Promise<void> {
  if (!('wakeLock' in navigator) || document.hidden || !dialog.open || (lock && !lock.released)) return;
  try {
    lock = await navigator.wakeLock.request('screen');
    // Closed while the browser was answering.
    if (!dialog.open) await lock.release();
  } catch {
    // Low battery or not allowed: cooking goes on without it.
  }
}

function open(): void {
  const act = currentAct();
  opened = STEPS.find((id) => id === act) ?? (act === 'finish' ? 'bake2' : firstPending());
  show(opened);
  dialog.showModal();
  sheet.focus({ preventScroll: true });
  void keepAwake();
}

export function setupCook(): void {
  document.querySelector('#cook-open')!.addEventListener('click', open);
  dialog.querySelector('#cook-close')!.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    void lock?.release().catch(() => {});
    lock = null;
    // Leaves the page on the step that was being cooked.
    if (step !== opened) jumpTo(step);
    paintChrome();
  });
  previous.addEventListener('click', (event) => move(-1, !byKeyboard(event)));
  next.addEventListener('click', (event) => move(1, !byKeyboard(event)));
  done.addEventListener('click', () => toggleDone(step, done));
  for (const number of numbers) number.addEventListener('click', (event) => show(number.dataset['go'] as StepId, !byKeyboard(event)));
  dialog.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'ArrowRight') move(1, false);
    else if (event.key === 'ArrowLeft') move(-1, false);
    else return;
    event.preventDefault();
  });
  document.addEventListener('visibilitychange', () => void keepAwake());
  onDone(renderDone);
}
