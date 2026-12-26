// Screenshots and numbers for one element in the lab. Needs `npx vite --port <port>` running.
//   (--with dough,flour mounts other elements alongside)
//   node scripts/shoot.mjs --port 5201 --el dough --out .shots/dough --act folds,cold --p 0,0.5,1
//     [--theme light,dark] [--view desktop,mobile] [--quality high] [--yaw 0,40] [--pitch 0] [--zoom 1] [--idea 0] [--landing 3] [--bench] [--remount]
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  if (!process.argv[i].startsWith('--')) continue;
  const next = process.argv[i + 1];
  args[process.argv[i].slice(2)] = next && !next.startsWith('--') ? next : 'true';
}
const list = (key, fallback) => (args[key] ?? fallback).split(',');
const VIEWS = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } };
const out = args.out ?? `.shots/${args.el}`;
mkdirSync(out, { recursive: true });

// The full browser uses the real GPU; the default headless shell renders in software.
const browser = await chromium.launch({ channel: 'chromium' });
let failed = false;
for (const view of list('view', 'desktop,mobile')) {
  const page = await browser.newPage({ viewport: VIEWS[view], deviceScaleFactor: view === 'mobile' ? 2 : 1 });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) { failed = true; console.log(`[${view}] ${m.type()}: ${m.text().slice(0, 600)}`); } });
  page.on('pageerror', (e) => { failed = true; console.log(`[${view}] ${e}`); });
  const quality = args.quality ?? (view === 'mobile' ? 'medium' : 'high');
  await page.goto(`http://localhost:${args.port ?? 5173}/pizza/dev/lab.html?bare=1&el=${args.el}&with=${args.with ?? ''}&idea=${args.idea ?? 0}&landing=${args.landing ?? 3}&quality=${quality}`);
  await page.waitForSelector('html[data-ready]', { state: 'attached', timeout: 45000 });
  const acts = args.act ? args.act.split(',') : await page.evaluate(() => [...window.lab.acts]);
  if (args.bench) {
    for (const act of acts) console.log(view, act, JSON.stringify(await page.evaluate((a) => { window.lab.set({ act: a }); return window.lab.bench(2.2); }, act)));
  } else if (args.startup) {
    console.log(view, 'startup', JSON.stringify(await page.evaluate(() => window.lab.startup)));
  } else if (args.remount) {
    // Measured with the element on screen, or its geometry is never uploaded and leaks go unseen.
    for (const act of acts) console.log(view, 'remount', act, JSON.stringify(await page.evaluate((next) => { window.lab.set(next); return window.lab.remount(); }, { act, p: +(args.p ?? 0.5) })));
  } else {
    for (const act of acts) for (const theme of list('theme', 'light,dark')) for (const p of list('p', '0,0.5,1')) for (const yaw of list('yaw', '0')) {
      const next = { act, theme, p: +p, yaw: +yaw, pitch: +(args.pitch ?? 0), zoom: +(args.zoom ?? 1) };
      await page.evaluate((s) => window.lab.set(s), next);
      await page.waitForTimeout(60);
      await page.screenshot({ path: `${out}/${act}-${p}-${theme}-${view}${+yaw ? `-y${yaw}` : ''}.png` });
    }
  }
  await page.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
