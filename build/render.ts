import fit from '../src/content/fit.json';
import { acts, type Act } from '../src/content/acts';
import { amountCut, blockTitles, heroLetters, heroLines, timeCuts, type Cut } from '../src/content/letters';
import { recipe, type Lang, type Localized, type Step } from '../src/content/recipe';
import { silhouettes } from '../src/content/silhouettes';
import { ui } from '../src/content/ui';

const LANGS: Lang[] = ['ca', 'es'];
const esc = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Both languages travel together; <html lang> decides which one shows. Switching needs no download and no JavaScript state. */
const both = (render: (lang: Lang) => string): string => LANGS.map((lang) => `<span lang="${lang}">${render(lang)}</span>`).join('');
const t = (text: Localized): string => both((lang) => esc(text[lang]));
const sr = (html: string): string => `<span class="sr">${html}</span>`;
const cutStyle = ([width, weight]: Cut): string => `--w:${width};--b:${weight}`;

const ems = (key: string): number => (fit as Record<string, number>)[key] ?? 6;

/** Text that fills its column. --em is its measured width in ems (build/measure-fit.mjs), so no script has to size it. */
const fitted = (key: string, html: string, cut?: Cut): string =>
  `<span class="fit" data-fit="${key}" style="--em:${ems(key)}${cut ? `;${cutStyle(cut)}` : ''}">${html}</span>`;

function still(act: Act): string {
  const picture = (theme: string): string => {
    const src = (view: string): string => `/src/ui/stills/${act.id}-${theme}-${view}.webp`;
    const tall = act.id === 'hero' ? 'width="1000" height="212"' : act.id === 'ingredients' ? 'width="600" height="1040"' : 'width="768" height="1024"';
    const wide = act.id === 'hero' ? 'width="1700" height="360"' : 'width="1920" height="900"';
    return `<picture class="${theme}"><source media="(orientation: portrait)" srcset="${src('tall')}" ${tall}><source srcset="${src('wide')}" ${wide}><img src="${src('wide')}" alt="" loading="lazy" decoding="async"></picture>`;
  };
  return `<div class="still" aria-hidden="true" style="--ax:${act.anchor}">${picture('light')}${picture('dark')}</div>`;
}

function section(act: Act, className: string, body: string): string {
  const previous = acts[acts.indexOf(act) - 1]?.mood ?? act.mood;
  return `
<section class="act ${className}" id="${act.id}" data-act="${act.id}" data-mood="${act.mood}" data-from="${previous}" style="--h:${act.height}" aria-labelledby="${act.id}-title">
${body}
</section>`;
}

function hero(act: Act): string {
  const { kicker, title, lede, meta } = recipe.hero;
  const letters = (word: string): string =>
    [...word].map((letter, i) => {
      const { cut, height } = heroLetters[i] ?? { cut: [100, 900] as const, height: 1 };
      return `<i style="${cutStyle(cut)};--y:${height}">${esc(letter)}</i>`;
    }).join('');
  // Letters split for the animation would be read one by one: the readable title goes apart.
  const show = both((lang) => {
    const [first = '', ...rest] = title[lang].split(' ');
    return `${fitted(`hero.0.${lang}`, letters(first))}<span class="under" style="--sum:${(rest.reduce((sum, _, i) => sum + ems(`hero.${i + 1}.${lang}`), 0.3)).toFixed(3)}">${rest.map((word, i) => fitted(`hero.${i + 1}.${lang}`, esc(word), heroLines[i])).join(' ')}</span>`;
  });
  return section(act, 'hero', `<div class="frame">
<p class="kicker">${t(kicker)}</p>
<h1 id="hero-title">${sr(t(title))}<span class="word" aria-hidden="true">${still(act)}${show}</span></h1>
<div class="intro">
<p class="lede">${t(lede)}</p>
<ul class="meta">${meta.map(({ value, label }) => `<li><b>${t(value)}</b> ${t(label)}</li>`).join('')}</ul>
</div>
<svg class="hint" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9l7 7 7-7"/></svg>
</div>`);
}

function ingredients(act: Act): string {
  const data = recipe.ingredients;
  const amount = (text: string): string => {
    const [, main = text, rest = ''] = /^([\d,.]+ \S+)(.*)$/.exec(text) ?? [];
    return `<b>${esc(main)}</b>${esc(rest)}`;
  };
  return section(act, 'list under-scene', `<div class="behind"><div class="screen">${still(act)}<div class="veil"></div></div></div>
<div class="column">
<h2 id="ingredients-title"><span class="name">${t(data.title)}</span> <span class="yield">${t(data.yield)}</span></h2>
<h3>${t(data.doughTitle)}</h3>
<ul class="dough">${data.dough.map((item) => `
<li id="ingredient-${item.id}"><span class="amount" style="${cutStyle(amountCut(item.amount.ca))}">${both((lang) => amount(item.amount[lang]))}</span> <span class="what">${t(item.name)}</span></li>`).join('')}
</ul>
<p class="note">${t(data.doughNote)}</p>
<h3>${t(data.toppingsTitle)}</h3>
<dl>${data.toppings.map((item) => `
<div id="topping-${item.id}"><dt>${t(item.label)}</dt><dd>${t(item.text)}</dd></div>`).join('')}
</dl>
</div>`);
}

function stepTitle(step: Step): string {
  const lines = blockTitles[step.id];
  const number = `<span class="n">${step.n}</span> `;
  if (!lines) return `<h3 class="title" id="${step.id}-title">${number}${t(step.title)}</h3>`;
  return `<h3 class="title block" id="${step.id}-title">${number}${both((lang) => {
    const words = step.title[lang].split(' ');
    return lines.map(({ words: count, cut }, i) => {
      const line = (i === lines.length - 1 ? words.splice(0) : words.splice(0, count)).join(' ');
      return fitted(`${step.id}.title.${i}.${lang}`, esc(line), cut);
    }).join(' ');
  })}</h3>`;
}

/** The first figure is the big one; what follows it goes small. */
function stepTime(step: Step): string {
  if (!step.time.ca) return '';
  return `<p class="time">${both((lang) => {
    const [, main = step.time[lang], separator = '', rest = ''] = /^(.*?)( · | \/ )(.*)$/.exec(step.time[lang]) ?? [];
    const gap = separator.includes('/') ? esc(separator) : sr(esc(separator));
    return `${fitted(`${step.id}.time.${lang}`, esc(main), timeCuts[step.id])}${rest && `<span class="rest">${gap}${esc(rest)}</span>`}`;
  })}</p>`;
}

const silhouette = (id: keyof typeof silhouettes): string => `<svg class="shape" viewBox="0 0 48 30" aria-hidden="true"><use href="#shape-${id}"/></svg>`;
const TICK = '<svg class="tick" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

function step(act: Act & { step: Step }): string {
  const { id, glance, text } = act.step;
  return section(act, 'step', `<div class="frame">${still(act)}<div class="veil"></div>
${id === 'cold' ? stepTime(act.step) : ''}
<div class="window"><div class="text">
${stepTitle(act.step)}
${id === 'cold' ? '' : stepTime(act.step)}
<p class="glance">${t(glance)}</p>
<p class="detail">${t(text)}</p>
<button type="button" class="done needs-js" data-done="${id}" aria-pressed="false" aria-labelledby="${id}-done ${id}-title">${silhouette(id)}${TICK}<span id="${id}-done">${t(ui.done)}</span></button>
</div></div>
</div>`);
}

function finish(act: Act): string {
  const text = recipe.steps.at(-1)!.finish!;
  const parts = (lang: Lang): string[] => text[lang].split(' — ');
  return section(act, 'step finish', `<div class="frame">${still(act)}<div class="veil"></div>
<div class="window"><div class="text">
<h3 class="title" id="finish-title">${both((lang) => esc(parts(lang)[0]!))}</h3>
${sr(' — ')}
<p class="glance">${both((lang) => esc(parts(lang).slice(1).join(' — ')))}</p>
</div></div>
</div>`);
}

function ideas(act: Act): string {
  return section(act, 'list ideas under-scene', `<div class="behind"><div class="screen">${still(act)}<div class="veil"></div></div></div>
<div class="column">
<h2 id="ideas-title">${t(recipe.ideasTitle)}</h2>
${recipe.ideas.map((idea, i) => `<details name="idea" data-idea="${i}">
<summary>${t(idea.title)}<svg class="plus" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16M12 4v16"/></svg></summary>
<div class="fold"><div class="idea"><p class="with">${t(idea.ingredients)}</p><p>${t(idea.method)}</p></div></div>
</details>`).join('\n')}
<footer>
<p>${t(recipe.footer)}</p>
${score()}
</footer>
</div>`);
}

/** How many steps are done, with the way to start again and to take that back. */
const score = (): string => `<div class="score needs-js"><span><span data-tally>0</span>/${recipe.steps.length} ${t(ui.tally)}</span>${restart}</div>`;
const restart = `<button type="button" class="plain" data-reset hidden>${t(ui.reset)}</button><button type="button" class="plain" data-undo hidden>${t(ui.undo)}</button>`;
/** Only heard, and only once the step is done. */
const ready = `<span class="sr ready">, ${t(ui.done)}</span>`;

function bar(): string {
  const link = (id: string, inner: string, extra: string): string => `<li${extra}><a href="#${id}">${inner}</a></li>`;
  const ingredientsLabel = `<span class="label">${t(recipe.ingredients.title)}</span>`;
  const time = (s: Step): string => (s.time.ca ? `<span class="now" aria-hidden="true">${both((lang) => esc(s.time[lang].split(/ · | \/ /)[0]!))}</span>` : `<span class="now same" aria-hidden="true">${both((lang) => esc(s.title[lang].split(' ')[0]!))}</span>`);
  return `
<div class="scrim" aria-hidden="true"></div>
<nav class="bar" data-mood="ambient" aria-labelledby="bar-title"><span class="sr" id="bar-title">${t(ui.sections)}</span>
<i class="ride" aria-hidden="true"></i>
<button type="button" class="here needs-js" id="steps-open" aria-expanded="false" aria-controls="steps-list">${sr(`${t(ui.sections)}: `)}<span class="place">${ingredientsLabel}</span><svg class="up" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 15l7-7 7 7"/></svg></button>
<div class="steps" id="steps-list">
<ol>
${link('ingredients', ingredientsLabel, ' class="part"')}
${recipe.steps.map((s) => link(s.id, `${silhouette(s.id)}<span class="n">${s.n}</span> <span class="name">${t(s.title)}</span>${time(s)}${ready}${TICK}`, ` data-step="${s.id}"`)).join('\n')}
${link('ideas', `<span class="label">${t(recipe.ideasTitle)}</span>`, ' class="part"')}
</ol>
${score()}
</div>
<div class="tools">
<a class="tool" id="lang" href="%LANG_HREF%"><span aria-hidden="true">${both((lang) => (lang === 'ca' ? 'ES' : 'CA'))}</span>${sr(t(ui.language))}</a>
<button type="button" class="tool needs-js" id="theme" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path class="half" d="M12 3.5a8.5 8.5 0 0 1 0 17z"/></svg>${sr(t(ui.darkTheme))}</button>
<button type="button" class="cook-open needs-js" id="cook-open" aria-haspopup="dialog">${t(ui.cook)}</button>
</div>
</nav>`;
}

/** Said aloud when the ten steps are done. One in the page and one in the dialog, which silences everything outside it. */
const news = `<p class="sr" role="status" data-news data-ca="${esc(ui.allDone.ca)}" data-es="${esc(ui.allDone.es)}"></p>`;
/** Shown once, over whatever is on the screen: see src/ui/flour.ts. */
const cheer = (): string => `
<div class="cheer" id="cheer" aria-hidden="true" hidden><canvas></canvas><p>${both((lang) => ui.cheer[lang].split(' ').map((word) => `<b>${esc(word)}</b>`).join(' '))}</p></div>${news}`;

const cook = (): string => `
<dialog id="cook" class="cook" data-mood="ambient" aria-labelledby="cook-title">
<header>
<h2 id="cook-title">${t(recipe.stepsTitle)}</h2>
<p class="tally"><span data-tally>0</span>/${recipe.steps.length}</p>
${restart}
<button type="button" class="pill" id="cook-list" aria-pressed="false">${t(recipe.ingredients.title)}</button>
<button type="button" class="tool" id="cook-close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>${sr(t(ui.close))}</button>
</header>
<ol class="numbers">${recipe.steps.map((s) => `<li><button type="button" data-go="${s.id}">${s.n}${sr(` ${t(s.title)}`)}${ready}${TICK}</button></li>`).join('')}</ol>
<div class="sheet" tabindex="0" role="region" aria-labelledby="cook-title" aria-live="polite"></div>
<svg class="more" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9l7 7 7-7"/></svg>
<footer>
<button type="button" id="cook-previous">${t(ui.previous)}</button>
<button type="button" id="cook-done" class="done" aria-pressed="false"><svg class="shape" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/></svg>${TICK}<span>${t(ui.done)}</span></button>
<button type="button" id="cook-next">${t(ui.next)}</button>
<button type="button" id="cook-back" hidden>${t(ui.backTo)} <span id="cook-n"></span></button>
</footer>
${news}
</dialog>`;

export function renderBody(): string {
  const steps = acts.filter((act): act is Act & { step: Step } => !!act.step);
  const act = (id: Act['id']): Act => acts.find((other) => other.id === id)!;
  return `<svg class="shapes" width="0" height="0" aria-hidden="true">${steps.map(({ step: { id } }) => `<symbol id="shape-${id}" viewBox="0 0 48 30">${silhouettes[id]}</symbol>`).join('')}</svg>
<a class="skip" href="#ingredients">${t(ui.skip)}</a>
<main>${hero(act('hero'))}${ingredients(act('ingredients'))}
<h2 class="sr" id="steps">${t(recipe.stepsTitle)}</h2>${steps.map(step).join('')}${finish(act('finish'))}${ideas(act('ideas'))}
</main>${bar()}${cook()}${cheer()}`;
}

export function renderHead(lang: Lang): string {
  const pair = (text: Localized): string => `data-ca="${esc(text.ca)}" data-es="${esc(text.es)}"`;
  return `<title ${pair(ui.siteTitle)}>${esc(ui.siteTitle[lang])}</title>
<meta name="description" ${pair(recipe.hero.lede)} content="${esc(recipe.hero.lede[lang])}">`;
}
