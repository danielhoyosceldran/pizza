const bar = document.querySelector<HTMLElement>('.bar')!;
const rows = [...document.querySelectorAll<HTMLDetailsElement>('details[data-idea]')];
let turn = 0;

/**
 * Opening an idea closes the one before. If that one was above, everything would move up while the finger is still on the name,
 * so the page scrolls to keep the name still, and only as far as it takes for the whole idea to be seen over the bar.
 * It follows the real height of each frame, so it can change its mind at any time.
 */
function hold(row: HTMLDetailsElement): void {
  const mine = ++turn;
  const summary = row.querySelector('summary')!, fold = row.querySelector<HTMLElement>('.fold')!;
  const start = summary.getBoundingClientRect().top;
  const free = new AbortController();
  const list = row.closest<HTMLElement>('.act')!;
  const stop = (): void => {
    free.abort();
    if (mine === turn) list.style.overflowAnchor = '';
  };
  // Whoever scrolls takes over.
  for (const name of ['wheel', 'touchmove', 'keydown']) addEventListener(name, () => { if (mine === turn) turn++; }, { signal: free.signal, passive: true, once: true });
  list.style.overflowAnchor = 'none';
  let rest = 0;
  const follow = (): void => {
    if (mine !== turn) return stop();
    const top = summary.getBoundingClientRect().top;
    const full = (fold.firstElementChild as HTMLElement).offsetHeight, now = fold.offsetHeight;
    const floor = bar.getBoundingClientRect().top - 12;
    // Never so far up that the name goes under the scene.
    const highest = parseFloat(getComputedStyle(summary).scrollMarginTop) || 16;
    const goal = row.open ? Math.max(Math.min(start, highest), Math.min(start, floor - summary.offsetHeight - full)) : start;
    const move = top - (start + (goal - start) * (full ? now / full : 1));
    if (Math.abs(move) > 0.5) scrollBy({ top: move, behavior: 'instant' });
    const done = row.open ? now >= full : now < 1;
    rest = done ? rest + 1 : 0;
    // The other row may take a little longer.
    if (rest > 8) return stop();
    requestAnimationFrame(follow);
  };
  requestAnimationFrame(follow);
}

export function setupIdeas(): void {
  for (const row of rows) {
    const summary = row.querySelector('summary')!;
    // Runs before the row opens. Opened by a search in the page, the browser already scrolls to the right place.
    summary.addEventListener('click', () => hold(row));
  }
}
