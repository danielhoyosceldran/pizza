import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { renderBody, renderHead } from './render';

/** Same document in Spanish: only the language of <html>, the head and the language link change. */
function toSpanish(html: string, base: string): string {
  return html
    .replace('<html lang="ca"', '<html lang="es"')
    .replace(/<title data-ca="[^"]*" data-es="([^"]*)">[^<]*/, (all, es: string) => all.replace(/>[^<]*$/, `>${es}`))
    .replace(/(<meta name="description" data-ca="[^"]*" data-es=")([^"]*)(" content=")[^"]*/, '$1$2$3$2')
    .replace(`id="lang" href="${base}es/"`, `id="lang" href="${base}"`);
}

/** Writes the whole recipe into the HTML, so it reads without JavaScript. index.html is Catalan and es/index.html Spanish. */
export function recipeHtml(): Plugin {
  let base = '/';
  let out = 'dist';
  return {
    name: 'recipe-html',
    configResolved(config) {
      base = config.base;
      out = config.build.outDir;
    },
    transformIndexHtml: {
      // Before Vite, so that it handles the images like any other in the page.
      order: 'pre',
      handler: (html, { path }) =>
        path.startsWith('/dev/') ? html : html.replace('<!--recipe-head-->', () => renderHead('ca')).replace('<!--recipe-body-->', () => renderBody().replace('%LANG_HREF%', `${base}es/`)),
    },
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        if (request.url?.split(/[?#]/)[0] !== `${base}es/`) return next();
        const source = await readFile(join(server.config.root, 'index.html'), 'utf8');
        response.setHeader('Content-Type', 'text/html');
        response.end(toSpanish(await server.transformIndexHtml('/index.html', source), base));
      });
    },
    // Before the service worker lists the files to keep offline, which happens in closeBundle.
    async writeBundle() {
      const html = await readFile(join(out, 'index.html'), 'utf8');
      await mkdir(join(out, 'es'), { recursive: true });
      await writeFile(join(out, 'es/index.html'), toSpanish(html, base));
    },
  };
}
