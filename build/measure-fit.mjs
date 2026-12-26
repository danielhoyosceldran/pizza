// Measures the big letters in ems and writes src/content/fit.json. Run it after changing their text, width or weight.
//   npx vite --port 4320 --strictPort
//   node build/measure-fit.mjs 4320
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const fit = {};
for (const lang of ['ca', 'es']) {
  await page.goto(`http://localhost:${process.argv[2] ?? 5173}/pizza/${lang === 'es' ? 'es/' : ''}`);
  await page.evaluate(() => document.fonts.ready);
  Object.assign(fit, await page.evaluate((shown) => Object.fromEntries(
    [...document.querySelectorAll('main [data-fit]')].filter((line) => line.dataset.fit.endsWith(`.${shown}`))
      .map((line) => [line.dataset.fit, +(line.getBoundingClientRect().width / parseFloat(getComputedStyle(line).fontSize)).toFixed(3)]),
  ), lang));
}
await browser.close();
writeFileSync(new URL('../src/content/fit.json', import.meta.url), `${JSON.stringify(fit, null, 2)}\n`);
console.log(fit);
