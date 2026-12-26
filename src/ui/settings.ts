import type { Lang } from '../content/recipe';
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

export function setupSettings(): void {
  applyLang(root.lang as Lang);
  applyTheme(root.dataset['theme'] ?? 'light');

  langLink.addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    const lang: Lang = root.lang === 'es' ? 'ca' : 'es';
    keepPlace(() => applyLang(lang));
    save('lang', lang);
  });

  themeButton.addEventListener('click', () => {
    const next = root.dataset['theme'] === 'dark' ? 'light' : 'dark';
    save('theme', next);
    if (!('startViewTransition' in document) || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      applyTheme(next);
      return;
    }
    const box = themeButton.getBoundingClientRect();
    const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    root.classList.add('vt-theme');
    const transition = document.startViewTransition(() => applyTheme(next));
    transition.ready
      .then(() => root.animate(
        { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 480, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', pseudoElement: '::view-transition-new(root)' },
      ))
      .catch(() => {});
    void transition.finished.finally(() => root.classList.remove('vt-theme'));
  });
}
