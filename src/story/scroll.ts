import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type { ActId } from '../content/acts';
import { landedOn } from '../ui/place';
import { clamp01, mix, ramp } from '../three/elements/dough/ease';
import { ACTS, lineOf, SCORE } from './score';

/** Screens scrolled back from where a jump landed until the scene follows the scroll again. */
const LET_GO = 0.4;

export interface Scroll {
  /** Measures the page again, after anything that changes its height. */
  refresh(): void;
  /** The same after the screen changes shape, and leaves the reader at the same point of the same act. */
  turn(): void;
  kill(): void;
}

/** Turns the scroll into (act, progress). The page scrolls by itself: nothing here moves it, pins it or slows it down. */
export function followScroll(stage: HTMLElement, show: (act: ActId, progress: number, scroll: number) => void): Scroll {
  gsap.registerPlugin(ScrollTrigger);
  const sections = ACTS.map((act) => document.getElementById(act)!);
  let screen = 1;
  // Never innerHeight: phones change it while the address bar hides, and every scene would jump.
  const measure = (): void => { screen = stage.clientHeight; };
  measure();
  const upright = matchMedia('(orientation: portrait)');
  const line = (i: number): number => lineOf(ACTS[i]!, upright.matches);
  const topOf = (i: number): number => sections[i]!.getBoundingClientRect().top + scrollY;
  const startOf = (i: number): number => (i ? topOf(i) - line(i) * screen : 0);
  let queued = false;
  /** Section at the middle of the screen, and how much of it has gone past the top. */
  const place = { i: 0, part: 0 };
  /** Width that `place` was taken at. A new width moves everything before turn() hears of it, and that must not count. */
  let width = stage.clientWidth;
  const queue = (): void => {
    if (queued) return;
    queued = true;
    // After every trigger of this frame has been updated.
    queueMicrotask(commit);
  };

  const triggers = ACTS.map((_, i) => ScrollTrigger.create({
    start: () => startOf(i),
    end: () => (i + 1 < ACTS.length ? startOf(i + 1) : topOf(i)),
    onUpdate: queue,
  }));

  /** The text settles after the first stretch and leaves in the last one. */
  function progressIn(i: number, x: number, length: number): number {
    const act = ACTS[i]!;
    const enter = i ? Math.min(line(i) * screen, length / 2) : 0;
    // From the moment the text starts to climb. The next section may already be over the end of this one.
    const exit = i + 1 < ACTS.length ? Math.min(Math.max(0, topOf(i + 1) - line(i + 1) * screen - (topOf(i) + sections[i]!.offsetHeight - screen)), length / 2) : 0;
    const still = length - enter - exit;
    const [from, to] = (still > 0.4 * screen && SCORE[act].held) || SCORE[act].pinned;
    if (x < enter) return mix(0, from, x / enter);
    if (exit && x > length - exit) return mix(to, 1, clamp01((x - length + exit) / exit));
    return still > 1 ? mix(from, to, (x - enter) / still) : to;
  }

  function commit(): void {
    queued = false;
    const y = scrollY;
    let i = triggers.findLastIndex((trigger) => y >= trigger.start);
    if (i < 0) i = 0;
    const act = ACTS[i]!, { start, end } = triggers[i]!;
    let progress = clamp01(progressIn(i, y - start, Math.max(1, end - start)));
    if (landedOn() === act) {
      // After a jump the scene waits, finished, until the scroll catches up with it.
      const { read } = SCORE[act], past = (y - topOf(i)) / screen;
      progress = past >= 0 ? Math.max(progress, read) : mix(read, progress, ramp(0, LET_GO, -past));
    }
    const top = topOf(i), height = sections[i]!.offsetHeight;
    if (stage.clientWidth === width) Object.assign(place, { i, part: (y - top) / height });
    show(act, progress, y);
  }

  ScrollTrigger.addEventListener('refreshInit', measure);
  ScrollTrigger.addEventListener('refresh', queue);
  const refresh = (): void => {
    // Whoever asks has already put the reader in the right place, such as a jump when the kitchen mode gives the scrollbar back.
    width = stage.clientWidth;
    ScrollTrigger.refresh();
    commit();
  };
  return {
    refresh,
    turn() {
      // The canvas also changes size with the quality of the drawing, and then the reader stays where they are.
      if (stage.clientWidth === width) return refresh();
      const { i, part } = place;
      width = stage.clientWidth;
      // First: it puts the scroll back where it found it.
      ScrollTrigger.refresh();
      const box = sections[i]!.getBoundingClientRect();
      if (scrollY > 0) scrollTo({ top: box.top + scrollY + part * box.height, behavior: 'instant' });
      ScrollTrigger.update();
      commit();
    },
    kill() {
      ScrollTrigger.removeEventListener('refreshInit', measure);
      ScrollTrigger.removeEventListener('refresh', queue);
      for (const trigger of triggers) trigger.kill();
    },
  };
}
