// Compares the text of the built pages with src/content/recipe.ts, in both languages: same data, same order. No JavaScript in the page.
//   npm run build && node build/check-recipe.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { recipe } from '../src/content/recipe.ts';

const browser = await chromium.launch();
const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
const clean = (text) => text.replace(/\s+/g, ' ').trim();
let checked = 0;

for (const [lang, file] of [['ca', 'index.html'], ['es', 'es/index.html']]) {
  const html = readFileSync(new URL(`../dist/${file}`, import.meta.url), 'utf8');
  assert.match(html, new RegExp(`<html lang="${lang}"`));
  await page.setContent(html.replace(/<script[\s\S]*?<\/script>/g, ''));
  // Reads the text of one language, leaving out the letters repeated for the big title.
  const read = (selector) => page.locator(selector).evaluateAll((nodes, shown) => nodes.map((node) => {
    const copy = node.cloneNode(true);
    for (const other of copy.querySelectorAll(`[aria-hidden="true"], span[lang]:not([lang="${shown}"])`)) other.remove();
    return copy.textContent;
  }), lang);
  const same = async (selector, expected) => {
    const found = (await read(selector)).map(clean);
    assert.deepEqual(found, expected.map(clean), `${lang} ${selector}`);
    checked += expected.length;
  };
  const { hero, ingredients, steps, ideas } = recipe;
  await same('.kicker', [hero.kicker[lang]]);
  await same('h1', [hero.title[lang]]);
  await same('.lede', [hero.lede[lang]]);
  await same('.meta li', hero.meta.map((item) => `${item.value[lang]} ${item.label[lang]}`));
  await same('#ingredients h2', [`${ingredients.title[lang]} ${ingredients.yield[lang]}`]);
  await same('#ingredients h3', [ingredients.doughTitle[lang], ingredients.toppingsTitle[lang]]);
  await same('.dough li', ingredients.dough.map((item) => `${item.amount[lang]} ${item.name[lang]}`));
  await same('.note', [ingredients.doughNote[lang]]);
  await same('dt', ingredients.toppings.map((item) => item.label[lang]));
  await same('dd', ingredients.toppings.map((item) => item.text[lang]));
  await same('#steps', [recipe.stepsTitle[lang]]);
  await same('.step:not(.finish) h3', steps.map((step) => `${step.n} ${step.title[lang]}`));
  await same('.step .time', steps.filter((step) => step.time[lang]).map((step) => step.time[lang]));
  await same('.step:not(.finish) .glance', steps.map((step) => step.glance[lang]));
  await same('.detail', steps.map((step) => step.text[lang]));
  assert.equal(clean((await read('#finish .text'))[0]), clean(steps.at(-1).finish[lang]));
  await same('#ideas h2', [recipe.ideasTitle[lang]]);
  await same('summary', ideas.map((idea) => idea.title[lang]));
  await same('.idea .with', ideas.map((idea) => idea.ingredients[lang]));
  await same('.idea p:not(.with)', ideas.map((idea) => idea.method[lang]));
  await same('main footer p', [recipe.footer[lang]]);
}
await browser.close();
console.log(`${checked + 2} texts match recipe.ts`);
