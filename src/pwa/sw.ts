import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

const LEGACY_PREFIX = 'pizza-pas-a-pas-';

self.addEventListener('install', () => void self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const legacy = (await caches.keys()).filter((key) => key.startsWith(LEGACY_PREFIX));
      // pizza-fonts held the Google Fonts files; the fonts are now part of the site.
      await Promise.all([...legacy, 'pizza-fonts'].map((key) => caches.delete(key)));
      await self.clients.claim();
      if (!legacy.length) return;
      // Open pages came from the old cache: reload them once into the current site.
      const pages = await self.clients.matchAll({ type: 'window' });
      // Not awaited: a navigation waits for activation to end, so waiting here would deadlock.
      for (const page of pages) void page.navigate(page.url).catch(() => null);
    })(),
  );
});

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);
// The Spanish page also answers without its last slash or with a query. Workbox tests path and query together.
registerRoute(new NavigationRoute(createHandlerBoundToURL('es/index.html'), { allowlist: [/\/es\/?(\?|$)/] }));
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')));

// Stills, 3D code and assets are heavy: cached on first use, never precached.
registerRoute(
  ({ url, sameOrigin }) => sameOrigin && url.pathname.includes('/assets/'),
  new CacheFirst({ cacheName: 'pizza-assets', plugins: [new ExpirationPlugin({ maxEntries: 80 })] }),
);
