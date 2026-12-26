import type { ActId, ActMood } from '../content/acts';
import { load, save } from './storage';

/** Long pinned scenes need the 3D behind them. Until it is connected, every visitor gets natural heights. */
const STORY = false;

export type MoodWeights = Readonly<Record<ActMood, number>>;

const root = document.documentElement;
const sections = [...document.querySelectorAll<HTMLElement>('.act')];
const layers = [...document.querySelectorAll<HTMLElement>('.backdrop > i')];
const veils = [...document.querySelectorAll<HTMLElement>('[data-mood="fire"] .veil')];
const windows = [...document.querySelectorAll<HTMLElement>('.window')];
const portrait = matchMedia('(orientation: portrait)');
const drivenByCss = CSS.supports('animation-timeline: view()');
const links = [...document.querySelectorAll<HTMLAnchorElement>('.bar ol a')];
const bar = document.querySelector<HTMLElement>('.bar')!;
const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!;

const idOf = (section: HTMLElement): ActId => section.dataset['act'] as ActId;
const moodOf = (section: HTMLElement): ActMood => section.dataset['mood'] as ActMood;

/** The act under a height of the screen, 0..1 from the top. */
function at(height: number): HTMLElement {
  const y = innerHeight * height;
  return sections.findLast((section) => section.getBoundingClientRect().top <= y) ?? sections[0]!;
}
export const currentAct = (): ActId => idOf(at(0.5));

/**
 * Light of the page. The 3D stage must call this from its onMood and set data-stage="live" on <html>,
 * which also hides the stills and stops the scroll estimate below.
 */
export function setMood(weights: MoodWeights): void {
  for (const layer of layers) layer.style.opacity = String(weights[layer.dataset['mood'] as ActMood]);
  for (const veil of veils) veil.style.setProperty('--heat', root.dataset['mode'] === 'story' ? String(weights.fire) : '1');
}

/** Without a stage: each light fades into the next while their border climbs the screen. */
function estimateMood(): void {
  const weights = { ambient: 0, cold: 0, fire: 0 };
  const next = sections.find((section) => section.getBoundingClientRect().top > innerHeight * 0.25) ?? sections.at(-1)!;
  const previous = sections[sections.indexOf(next) - 1] ?? next;
  const amount = Math.min(1, Math.max(0, (innerHeight * 0.9 - next.getBoundingClientRect().top) / (innerHeight * 0.65)));
  weights[moodOf(next)] += amount;
  weights[moodOf(previous)] += 1 - amount;
  setMood(weights);
}

/** Phones paint their status bar like the top of the page, and the scrollbar shows the colour of <html>. */
export function paintChrome(source: Element = at(0.02)): void {
  const color = getComputedStyle(source).getPropertyValue('--back').trim();
  if (themeColor.content === color) return;
  themeColor.content = color;
  root.style.backgroundColor = color;
}

/** Scroll of a tall act, 0..1. */
function progress(section: HTMLElement): number {
  const room = section.offsetHeight - innerHeight;
  return room > 0 ? Math.min(1, Math.max(0, -section.getBoundingClientRect().top / room)) : 0;
}

let shown = '';
function update(): void {
  // Same range as the CSS animation, for browsers without scroll timelines.
  if (!drivenByCss) for (const pane of windows) pane.style.setProperty('--moved', String(Math.min(1, Math.max(0, (progress(pane.closest('.act')!) - 0.1) / 0.75))));
  if (root.dataset['stage'] !== 'live') estimateMood();
  bar.dataset['mood'] = moodOf(at(0.95));
  const act = currentAct();
  if (act === shown) return;
  shown = act;
  paintChrome();
  const target = act === 'hero' ? 'ingredients' : act === 'finish' ? 'bake2' : act;
  for (const link of links) {
    if (link.hash === `#${target}`) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
}

export const jumpTo = (id: string): void => document.getElementById(id)?.scrollIntoView({ behavior: 'instant', block: 'start' });

/** Runs a change that moves the layout and leaves the reader in the same spot of the same act. */
export function keepPlace(change: () => void): void {
  const middle = innerHeight / 2;
  // The nearest piece of text holds the eye better than the section, which can be several screens tall.
  const pieces = [...at(0.5).querySelectorAll<HTMLElement>('h2, li, p, dl > div, summary')].filter((piece) => piece.offsetParent);
  const distance = (piece: HTMLElement): number => {
    const box = piece.getBoundingClientRect();
    return Math.abs((box.top + box.bottom) / 2 - middle);
  };
  const anchor = pieces.length ? pieces.reduce((near, piece) => (distance(piece) < distance(near) ? piece : near)) : at(0.5);
  const before = anchor.getBoundingClientRect().top;
  // Restores its own scroll: the browser would correct it twice.
  root.style.overflowAnchor = 'none';
  change();
  measureFrames();
  scrollBy({ top: anchor.getBoundingClientRect().top - before, behavior: 'instant' });
  root.style.overflowAnchor = '';
  update();
}

/** Landscape: a pinned frame taller than the screen scrolls to its end before it sticks. Portrait: how much text does not fit in its half. */
function measureFrames(): void {
  for (const [frame, height] of [...document.querySelectorAll<HTMLElement>('.frame')].map((frame) => [frame, frame.offsetHeight] as const)) {
    frame.style.setProperty('--frame', `${height}px`);
  }
  const over = windows.map((pane) => {
    const text = pane.firstElementChild as HTMLElement;
    return text.offsetTop + text.offsetHeight + 24 - pane.clientHeight;
  });
  windows.forEach((pane, i) => pane.closest<HTMLElement>('.act')!.style.setProperty('--over', `${portrait.matches ? Math.max(0, over[i]!) : 0}px`));
}

function restore(): void {
  if (location.hash) return;
  const [navigation] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  // On a reload or when going back, the browser already knows the exact spot.
  if (navigation && navigation.type !== 'navigate') return;
  const saved = load('tab');
  // 'steps' comes from the tabs of the old page.
  const id = saved === 'steps' ? 'mix' : saved;
  if (id && id !== 'hero' && sections.some((section) => section.id === id)) jumpTo(id);
}

export function setupPlace(): void {
  measureFrames();
  const observer = new ResizeObserver(measureFrames);
  for (const frame of document.querySelectorAll('.text, .hero .frame')) observer.observe(frame);

  let queued = false;
  const queue = (): void => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      update();
    });
  };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', () => {
    measureFrames();
    queue();
  });
  // A button reached with the keyboard may still be below its half of the screen.
  addEventListener('focusin', (event) => {
    const pane = (event.target as Element).closest?.('.window');
    if (!pane || !portrait.matches || root.dataset['mode'] !== 'story' || !(event.target as Element).matches(':focus-visible')) return;
    pane.closest('.act')!.scrollIntoView({ behavior: 'instant', block: 'end' });
  });
  const remember = (): void => {
    if (document.hidden) save('tab', currentAct());
  };
  document.addEventListener('visibilitychange', remember);
  addEventListener('pagehide', () => save('tab', currentAct()));

  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', ({ matches }) => {
    keepPlace(() => (root.dataset['mode'] = STORY && !matches && 'WebGL2RenderingContext' in window ? 'story' : 'flow'));
  });

  restore();
  update();
}
