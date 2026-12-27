import type { StepId } from '../content/recipe';
import { firstPending, isDone, onDone, STEPS, toggleDone } from './done';
import { byKeyboard, EASE_OUT, isStill } from './motion';
import { currentAct, jumpTo, paintChrome } from './place';

const dialog = document.querySelector<HTMLDialogElement>('#cook')!;
const sheet = dialog.querySelector<HTMLElement>('.sheet')!;
const [previous, done, next] = ['previous', 'done', 'next'].map((name) => dialog.querySelector<HTMLButtonElement>(`#cook-${name}`)!) as [HTMLButtonElement, HTMLButtonElement, HTMLButtonElement];
const [list, back, backNumber] = ['list', 'back', 'n'].map((name) => dialog.querySelector<HTMLElement>(`#cook-${name}`)!) as [HTMLElement, HTMLElement, HTMLElement];
const numbers = [...dialog.querySelectorAll<HTMLElement>('[data-go]')];

let step: StepId = 'mix';
let opened: StepId = 'mix';
/** Where the step was left to look at the ingredients. */
let left: number | undefined;

/** The text comes from the page itself, in both languages: nothing is written twice. */
function copy(from: string, selector: string): Element[] {
  return [...document.querySelectorAll(`#${from} :is(.frame, .text, .column) > :is(${selector})`)].map((piece) => {
    const clone = piece.cloneNode(true) as HTMLElement;
    for (const part of [clone, ...clone.querySelectorAll<HTMLElement>('*')]) {
      part.removeAttribute('id');
      // The scroll squashes, moves and hides these pieces with inline styles: the copy keeps none of that.
      for (const name of ['transform', 'translate', 'scale', 'rotate', 'opacity', 'visibility']) part.style.removeProperty(name);
    }
    return clone;
  });
}

/** The room changes when the phone turns; the text, when its font arrives or the language changes. */
const sizes = new ResizeObserver(() => { if (dialog.open) fit(); });

/** Puts a text on the sheet. It is there and can be read from the first frame: only its place moves, from the side it comes from. */
function lay(pieces: Element[], from = 0): void {
  const leaf = document.createElement('div');
  leaf.append(...pieces);
  sheet.replaceChildren(leaf);
  sheet.scrollTop = 0;
  sizes.disconnect();
  sizes.observe(sheet);
  sizes.observe(leaf);
  fit();
  if (from && !isStill()) leaf.animate({ transform: [`translateX(${from * 36}px)`, 'none'] }, { duration: 220, easing: EASE_OUT });
}

/** What does not fit gets a smaller time first, and then a sign that there is more below. */
function fit(): void {
  sheet.removeAttribute('data-tight');
  sheet.toggleAttribute('data-tight', sheet.scrollHeight > sheet.clientHeight + 1);
  hint();
}
const hint = (): void => void sheet.toggleAttribute('data-more', sheet.scrollHeight - sheet.scrollTop - sheet.clientHeight > 6);

function showList(open: boolean): void {
  list.setAttribute('aria-pressed', String(open));
  for (const button of [previous, done, next]) button.hidden = open;
  back.hidden = !open;
}

function show(id: StepId, moving = false): void {
  const index = STEPS.indexOf(id), side = Math.sign(index - STEPS.indexOf(step));
  step = id;
  dialog.dataset['mood'] = document.getElementById(id)!.dataset['mood'];
  left = undefined;
  showList(false);
  // «Everything in the bowl» needs to say how much of each.
  const amounts = id === 'mix' ? copy('ingredients', '.dough') : [];
  lay([...copy(id, '.time'), ...copy(id, '.title, .glance'), ...amounts, ...copy(id, '.detail'), ...(id === 'bake2' ? copy('finish', '.title, .glance') : [])], moving ? side : 0);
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

/** The ingredients, one touch away from any step. */
function lookUp(moving: boolean): void {
  left = sheet.scrollTop;
  dialog.dataset['mood'] = document.getElementById('ingredients')!.dataset['mood'];
  backNumber.textContent = String(STEPS.indexOf(step) + 1);
  showList(true);
  lay(copy('ingredients', '*'), moving ? -1 : 0);
  paintChrome(dialog);
}
/** Back to the same line of the same step. */
function goBack(moving: boolean): void {
  const top = left ?? 0;
  show(step);
  sheet.scrollTop = top;
  if (moving && !isStill()) sheet.firstElementChild!.animate({ transform: ['translateX(36px)', 'none'] }, { duration: 220, easing: EASE_OUT });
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
  // Only now it has a size.
  fit();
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
  list.addEventListener('click', (event) => (left === undefined ? lookUp : goBack)(!byKeyboard(event)));
  back.addEventListener('click', (event) => {
    goBack(!byKeyboard(event));
    list.focus({ preventScroll: true });
  });
  // Escape, or the back gesture of a phone: from the ingredients, one step at a time.
  dialog.addEventListener('cancel', (event) => {
    if (left === undefined || event.target !== dialog) return;
    event.preventDefault();
    goBack(false);
    list.focus({ preventScroll: true });
  });
  sheet.addEventListener('scroll', hint, { passive: true });
  dialog.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || left !== undefined) return;
    if (event.key === 'ArrowRight') move(1, false);
    else if (event.key === 'ArrowLeft') move(-1, false);
    else return;
    event.preventDefault();
  });
  document.addEventListener('visibilitychange', () => void keepAwake());
  onDone(renderDone);
}
