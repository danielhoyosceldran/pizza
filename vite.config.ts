import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { recipeHtml } from './build/recipe-html';

export default defineConfig({
  base: '/pizza/',
  build: { target: 'es2022' },
  server: { port: 5173 },
  plugins: [
    recipeHtml(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src/pwa',
      filename: 'sw.ts',
      injectRegister: false,
      manifest: false,
      injectManifest: {
        // The readable recipe only. Stills and 3D are cached at runtime.
        globPatterns: ['index.html', 'es/index.html', 'fonts/*.woff2', 'manifest.webmanifest', 'icons/*.png', 'assets/index-*.{js,css}'],
      },
    }),
  ],
});
