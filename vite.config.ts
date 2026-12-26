import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: '/pizza/',
  build: { target: 'es2022' },
  server: { port: 5173 },
  plugins: [
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src/pwa',
      filename: 'sw.ts',
      injectRegister: false,
      manifest: false,
      injectManifest: {
        // The readable recipe only. 3D chunks are cached at runtime.
        globPatterns: ['index.html', 'manifest.webmanifest', 'icons/*.png', 'assets/index-*.{js,css}'],
      },
    }),
  ],
});
