import type { Lang } from '../content/recipe';
import { byKeyboard, EASE_OUT, isStill } from './motion';
import { keepPlace, paintChrome } from './place';
import { save } from './storage';

const root = document.documentElement;
const langLink = document.querySelector<HTMLAnchorElement>('#lang')!;
const themeButton = document.querySelector<HTMLButtonElement>('#theme')!;
const pageOf = (lang: Lang): string => import.meta.env.BASE_URL + (lang === 'es' ? 'es/' : '');

function applyLang(lang: Lang): void {
  root.lang = lang;
  langLink.href = pageOf(lang === 'es' ? 'ca' : 'es');
  const title = document.querySelector<HTMLElement>('title')!;
  const description = document.querySelector<HTMLMetaElement>('meta[name="description"]')!;
  document.title = title.dataset[lang] ?? document.title;
  description.content = description.dataset[lang] ?? description.content;
  // The address follows the language, so a reload or a shared link keeps it.
  if (location.pathname !== pageOf(lang)) history.replaceState(history.state, '', pageOf(lang) + location.search + location.hash);
}

function applyTheme(theme: string): void {
  root.dataset['theme'] = theme;
  themeButton.setAttribute('aria-pressed', String(theme === 'dark'));
  paintChrome();
}

/** Runs a change of the whole page as a short transition named after it. A second one takes over from the first. */
function swap(name: string, change: () => void): ViewTransition {
  const transition = document.startViewTransition(change);
  root.dataset['swap'] = name;
  latest = transition;
  void transition.finished.catch(() => {}).then(() => { if (latest === transition) delete root.dataset['swap']; });
  return transition;
}
let latest: ViewTransition | undefined;

/** While the page is changing, the browser gives every touch to <html>. The change ends there and then, and the touch goes where it was meant to. */
function passThrough(event: MouseEvent): void {
  if (!latest || !root.dataset['swap'] || event.target !== root) return;
  latest.skipTransition();
  void latest.finished.catch(() => {}).then(() => document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('a, button, summary')?.click());
}
const plain = (event: Event): boolean => !('startViewTransition' in document) || isStill() || byKeyboard(event);

export function setupSettings(): void {
  applyLang(root.lang as Lang);
  applyTheme(root.dataset['theme'] ?? 'light');

  document.addEventListener('click', passThrough);

  langLink.addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    const lang: Lang = root.lang === 'es' ? 'ca' : 'es';
    save('lang', lang);
    const change = (): void => keepPlace(() => applyLang(lang));
    if (plain(event)) change();
    // The words cross-fade, already in their place.
    else swap('lang', change).ready.catch(() => {});
  });

  themeButton.addEventListener('click', (event) => {
    const next = root.dataset['theme'] === 'dark' ? 'light' : 'dark';
    save('theme', next);
    if (plain(event)) {
      root.dataset['swap'] = 'theme';
      applyTheme(next);
      // Painted once without its transitions.
      requestAnimationFrame(() => requestAnimationFrame(() => delete root.dataset['swap']));
      return;
    }
    const box = themeButton.getBoundingClientRect();
    const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    swap('theme', () => applyTheme(next)).ready
      .then(() => root.animate(
        { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 300, easing: EASE_OUT, pseudoElement: '::view-transition-new(root)' },
      ))
      .catch(() => {});
  });
}
