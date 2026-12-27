import type { ActId, ActMood } from '../content/acts';
import { load, save } from './storage';

/** Long pinned scenes need the 3D behind them. Same test as in index.html. */
let story = 'WebGL2RenderingContext' in window;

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
const ride = bar.querySelector<HTMLElement>('.ride')!;
const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!;

const idOf = (section: HTMLElement): ActId => section.dataset['act'] as ActId;
const moodOf = (section: HTMLElement): ActMood => section.dataset['mood'] as ActMood;

/** The act under a height of the screen, 0..1 from the top. */
function at(height: number): HTMLElement {
  const y = innerHeight * height;
  return sections.findLast((section) => section.getBoundingClientRect().top <= y) ?? sections[0]!;
}
/** In portrait each step starts before the one above has gone (--seam in acts.css), so its border is higher when it takes over. */
const overlaps = (): boolean => portrait.matches && root.dataset['mode'] === 'story';
const eye = (): number => (overlaps() ? 0.32 : 0.5);
export const currentAct = (): ActId => idOf(at(eye()));

/**
 * Light of the page. The 3D calls this from its onMood while data-stage="live" is on <html>,
 * which also stops the scroll estimate below.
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
  const from = overlaps() ? 0.6 : 0.9;
  const amount = Math.min(1, Math.max(0, (innerHeight * from - next.getBoundingClientRect().top) / (innerHeight * (from - 0.25))));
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

/** Left edge of each item of the bar, 0..1 of its width, and the end of the last one. */
let marks: number[] = [];
function measureBar(): void {
  const items = links.map((link) => link.parentElement!), width = bar.offsetWidth;
  // On a phone the steps are in a list apart, and each one gets the same share of the line.
  if (width < 768) return void (marks = Array.from({ length: items.length + 1 }, (_, i) => i / items.length));
  marks = [];
  let edge = 0;
  // Some widths leave out the parts that are not steps: those take no room.
  for (const item of items) {
    marks.push(item.offsetWidth && marks.length ? item.offsetLeft / width : edge);
    if (item.offsetWidth) edge = (item.offsetLeft + item.offsetWidth) / width;
  }
  marks.push(edge);
}

/** The line over the bar grows with the scroll and ends over the step that is being read. */
function drawRide(act: HTMLElement): void {
  const box = act.getBoundingClientRect(), id = idOf(act), middle = innerHeight * eye();
  const next = sections[sections.indexOf(act) + 1], length = next ? next.getBoundingClientRect().top - box.top : box.height;
  const first = act === sections[0], last = act === sections.at(-1);
  // The middle of the screen goes neither over the start of the page nor past its end.
  const gone = first ? -box.top / Math.max(1, box.height - middle) : (middle - box.top) / Math.max(1, last ? length - middle : length);
  let part = Math.min(1, Math.max(0, gone));
  // The title shares the item of the ingredients, and the last touch the one of the second bake.
  if (id === 'hero') part /= 2;
  else if (id === 'ingredients') part = (1 + part) / 2;
  else if (id === 'finish') part = 0.8 + 0.2 * part;
  else if (id === 'bake2') part *= 0.8;
  const i = links.findIndex((link) => link.hash === `#${itemOf(id)}`);
  const from = marks[i] ?? 0, to = marks[i + 1] ?? from;
  ride.style.transform = `scaleX(${(from + (to - from) * part).toFixed(4)})`;
}

/** The item of the bar that stands for an act. */
const itemOf = (act: ActId): ActId => (act === 'hero' ? 'ingredients' : act === 'finish' ? 'bake2' : act);

const followers = new Set<(link: HTMLAnchorElement) => void>();
/** Called with the current item of the bar, now and whenever it changes. */
export function onPlace(listener: (link: HTMLAnchorElement) => void): void {
  followers.add(listener);
  const link = links.find((other) => other.hasAttribute('aria-current'));
  if (link) listener(link);
}

let shown = '';
function update(): void {
  // Same range as the CSS animation, for browsers without scroll timelines.
  if (!drivenByCss) for (const act of sections) {
    const { top, bottom } = act.getBoundingClientRect();
    if (bottom < 0 || top > innerHeight) continue;
    const gone = `${top > 0 ? -top : Math.max(0, innerHeight - bottom)}px`;
    for (const part of act.querySelectorAll<HTMLElement>('.veil, .window')) part.style.setProperty('--gone', gone);
    for (const part of act.querySelectorAll<HTMLElement>('.still, .veil')) part.style.opacity = overlaps() && top > innerHeight * 0.3 ? '0' : '';
    const above = act.querySelector<HTMLElement>('.frame > .time');
    if (above) above.style.opacity = overlaps() ? String(1 - Math.min(1, Math.max(0, top / innerHeight / 0.09))) : '';
    act.querySelector<HTMLElement>('.text')?.style.setProperty('--read', String(progress(act)));
    const column = act.querySelector<HTMLElement>('.column');
    column?.style.setProperty('--cut', `${(100 * Math.max(0, -column.getBoundingClientRect().top)) / column.offsetHeight}%`);
    if (column && act.id === 'ingredients') column.style.opacity = portrait.matches ? String(1 - Math.min(1, Math.max(0, (innerHeight - bottom) / innerHeight / 0.12))) : '';
  }
  if (root.dataset['stage'] !== 'live') estimateMood();
  bar.dataset['mood'] = moodOf(at(overlaps() ? 0.6 : 0.95));
  if (scrollY > 8) root.dataset['begun'] = '';
  const current = at(eye()), act = idOf(current);
  drawRide(current);
  if (act === shown) return;
  if (shown && act !== landed) landed = undefined;
  shown = act;
  paintChrome();
  for (const link of links) {
    if (link.hash !== `#${itemOf(act)}`) link.removeAttribute('aria-current');
    else {
      link.setAttribute('aria-current', link.parentElement!.dataset['step'] ? 'step' : 'true');
      for (const listener of followers) listener(link);
    }
  }
}

/** The act a jump landed on, until the reader leaves it: its scene shows finished instead of about to begin. */
let landed: ActId | undefined;
export const landedOn = (): ActId | undefined => landed;

export function jumpTo(id: string): void {
  const section = document.getElementById(id);
  if (!section) return;
  landed = sections.includes(section) ? (id as ActId) : undefined;
  section.scrollIntoView({ behavior: 'instant', block: 'start' });
  // Already there, there is no scroll to tell anyone.
  for (const listener of relayouts) listener();
}

const relayouts = new Set<() => void>();
/** Called after the page changes its layout in one go: language, mode or a jump. */
export function onRelayout(listener: () => void, signal: AbortSignal): void {
  relayouts.add(listener);
  signal.addEventListener('abort', () => relayouts.delete(listener));
}

/** Runs a change that moves the layout and leaves the reader in the same spot of the same act. */
export function keepPlace(change: () => void): void {
  const middle = innerHeight / 2;
  // The nearest piece of text holds the eye better than the section, which can be several screens tall.
  const pieces = [...at(eye()).querySelectorAll<HTMLElement>('h2, li, p, dl > div, summary')].filter((piece) => piece.offsetParent);
  const distance = (piece: HTMLElement): number => {
    const box = piece.getBoundingClientRect();
    return Math.abs((box.top + box.bottom) / 2 - middle);
  };
  const anchor = pieces.length ? pieces.reduce((near, piece) => (distance(piece) < distance(near) ? piece : near)) : at(eye());
  const before = anchor.getBoundingClientRect().top;
  // Restores its own scroll: the browser would correct it twice.
  root.style.overflowAnchor = 'none';
  change();
  measureFrames();
  scrollBy({ top: anchor.getBoundingClientRect().top - before, behavior: 'instant' });
  root.style.overflowAnchor = '';
  for (const listener of relayouts) listener();
  update();
}

/** Landscape: a pinned frame taller than the screen scrolls to its end before it sticks. Portrait: see turnPages(). */
function measureFrames(): void {
  for (const [frame, height] of [...document.querySelectorAll<HTMLElement>('.frame')].map((frame) => [frame, frame.offsetHeight] as const)) {
    frame.style.setProperty('--frame', `${height}px`);
  }
  measureBar();
  turnPages();
}

/** Number and time of a step in one line, or its title if it has no time. The title itself is still there for screen readers. */
function briefOf(pane: HTMLElement): HTMLElement {
  const text = pane.firstElementChild as HTMLElement, made = text.querySelector<HTMLElement>(':scope > .brief');
  if (made) return made;
  const line = document.createElement('div');
  line.className = 'brief';
  line.ariaHidden = 'true';
  const number = text.querySelector('.title .n')?.textContent ?? '';
  for (const lang of ['ca', 'es']) {
    const words = document.createElement('span');
    words.lang = lang;
    const main = text.querySelector(`.time span[lang='${lang}'] .fit`)?.textContent
      ?? [...text.querySelectorAll(`.title span[lang='${lang}'] .fit`)].map((part) => part.textContent).join(' ');
    words.textContent = `${number} · ${main}`;
    line.append(words);
  }
  text.append(line);
  return line;
}

/**
 * In portrait the text has half a screen. What does not fit there takes two turns, and nothing is ever cut in half: first the title,
 * the time and the short version, all still; then the long version and the button, under as much of the title as there is room for.
 */
function turnPages(): void {
  const paged = portrait.matches && root.dataset['mode'] === 'story';
  // Smaller letters first, and then as small as it takes for the first turn to be seen whole.
  const spare = (pane: HTMLElement): number => {
    const text = pane.firstElementChild as HTMLElement, glance = text.querySelector<HTMLElement>(':scope > .glance')!;
    return pane.clientHeight - text.offsetTop - 12 - glance.offsetTop - glance.offsetHeight;
  };
  const acts = windows.map((pane) => pane.closest<HTMLElement>('.act')!);
  for (const act of acts) {
    act.removeAttribute('data-tight');
    act.style.removeProperty('--squeeze');
  }
  if (paged) {
    const tight = windows.map((pane) => spare(pane) < 0);
    acts.forEach((act, i) => act.toggleAttribute('data-tight', tight[i]));
    const squeeze = windows.map((pane, i) => {
      const missing = tight[i] ? -spare(pane) : 0;
      const letters = [...pane.querySelectorAll<HTMLElement>('.text > .title:not(.block), .text > * .fit')].reduce((sum, line) => sum + line.offsetHeight, 0);
      return missing > 0 ? Math.max(0.55, 1 - (missing + 4) / letters) : 1;
    });
    acts.forEach((act, i) => { if (squeeze[i]! < 1) act.style.setProperty('--squeeze', squeeze[i]!.toFixed(3)); });
  }
  const plans = windows.map((pane) => {
    const text = pane.firstElementChild as HTMLElement;
    const piece = (name: string): HTMLElement | null => text.querySelector(`:scope > ${name}`);
    const [title, time, glance, detail, done] = ['.title', '.time', '.glance', '.detail', '.done'].map(piece);
    const room = pane.clientHeight - text.offsetTop - 12;
    if (!paged || !title || !glance || !detail || !done || text.offsetHeight <= room) return null;
    const end = (element: HTMLElement): number => element.offsetTop + element.offsetHeight;
    const gap = detail.offsetTop - end(glance), tail = end(done) - detail.offsetTop;
    const first = Math.max(0, end(glance) - room);
    const kept = first ? undefined : [time, title].find((element) => element && end(element) + gap + tail <= room);
    // With no room for the title, one line says which step this is.
    const line = kept ? null : briefOf(pane), brief = line && line.offsetWidth <= text.offsetWidth && line.offsetHeight + 10 + tail <= room ? line.offsetHeight + 10 : 0;
    const top = kept ? end(kept) + gap : brief;
    return { brief, first, second: Math.max(0, top + tail - room), lift: detail.offsetTop - top, title: Number(!!kept), time: Number(!!kept && kept === time) };
  });
  windows.forEach((_, i) => {
    const act = acts[i]!, plan = plans[i];
    act.toggleAttribute('data-pages', !!plan);
    if (!plan) return;
    act.toggleAttribute('data-brief', plan.brief > 0);
    act.style.setProperty('--first', `${plan.first}px`);
    act.style.setProperty('--second', `${plan.second}px`);
    act.style.setProperty('--lift', `${plan.lift}px`);
    act.style.setProperty('--keep-title', `${plan.title}`);
    act.style.setProperty('--keep-time', `${plan.time}`);
  });
}

export const updatePlace = (): void => update();

/** The 3D cannot run here: back to natural heights, in the same place. */
export function useFlow(): void {
  story = false;
  keepPlace(() => (root.dataset['mode'] = 'flow'));
}

/** Act on the screen and how much of it has gone by, kept for a reload. */
function keepSpot(): void {
  const act = at(eye()), box = act.getBoundingClientRect();
  try {
    sessionStorage.setItem('spot', JSON.stringify([act.id, -box.top / box.height]));
  } catch {
    // The browser finds the place by itself, more or less.
  }
}
/**
 * Safari comes back to the pixel it was at before turnPages() has made the page longer, or to the step in the address however far
 * the reader had gone since. The same act and the same part of it hold in every browser, and in the others nothing moves.
 */
function backToSpot(): void {
  let spot: unknown;
  try {
    spot = JSON.parse(sessionStorage.getItem('spot') ?? 'null');
  } catch {
    return;
  }
  if (!Array.isArray(spot)) return;
  const act = sections.find(({ id }) => id === spot[0]), part = Number(spot[1]);
  if (!act || !Number.isFinite(part)) return;
  const go = (): void => {
    const box = act.getBoundingClientRect(), off = box.top + part * box.height;
    if (Math.abs(off) > 1) scrollBy({ top: off, behavior: 'instant' });
  };
  go();
  // The browser places the page once more when everything has loaded, unless the reader has begun to move.
  const moved = new AbortController();
  for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) addEventListener(type, () => moved.abort(), { signal: moved.signal, passive: true });
  const again = (): void => {
    if (!moved.signal.aborted) go();
  };
  addEventListener('load', () => {
    again();
    requestAnimationFrame(() => requestAnimationFrame(() => {
      again();
      moved.abort();
    }));
  }, { once: true });
}

function restore(): void {
  const [navigation] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  if (navigation?.type === 'reload') return backToSpot();
  // When going back, the browser already knows the exact spot.
  if (navigation && navigation.type !== 'navigate') return;
  if (location.hash) {
    // The browser has already gone there, or is about to.
    const id = location.hash.slice(1) as ActId;
    if (sections.some((section) => section.id === id)) landed = id;
    return;
  }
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
  addEventListener('pagehide', () => {
    save('tab', currentAct());
    keepSpot();
  });

  // Links to a part of the page: the browser scrolls after this.
  document.addEventListener('click', (event) => {
    const link = (event.target as Element).closest?.<HTMLAnchorElement>('a[href^="#"]');
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const id = link.hash.slice(1);
    if (!sections.some((section) => section.id === id)) return;
    requestAnimationFrame(() => jumpTo(id));
  });
  // Going back lands where the reader was: on a step just as a link left it, or somewhere else.
  addEventListener('popstate', () => requestAnimationFrame(() => {
    const section = sections.find(({ id }) => id === location.hash.slice(1));
    landed = section && Math.abs(section.getBoundingClientRect().top) < 2 ? idOf(section) : undefined;
    for (const listener of relayouts) listener();
  }));

  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', ({ matches }) => {
    keepPlace(() => (root.dataset['mode'] = story && !matches ? 'story' : 'flow'));
    dispatchEvent(new Event('story'));
  });

  restore();
  update();
}
