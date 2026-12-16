// The Vite build injects the version and the complete list of output files.
const prefix = 'rhythm-trainer:' + self.registration.scope + ':';
const cacheName = prefix + '__VERSION__';
const files = /* __FILES__ */ [];
const urls = new Set(files.map((file) => new URL(file, self.registration.scope).href));
const index = new URL('index.html', self.registration.scope).href;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll([...urls].map((url) => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(prefix) && key !== cacheName).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function navigate(request) {
  // Prefer the latest deployment, keeping the complete installed copy for offline starts.
  try {
    const response = await fetch(request, { cache: 'no-cache' });
    if (response.ok) return response;
    return (await caches.match(index, { cacheName })) ?? response;
  } catch (error) {
    const fallback = await caches.match(index, { cacheName });
    if (fallback) return fallback;
    throw error;
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  url.search = '';
  if (request.mode === 'navigate' && (url.href === self.registration.scope || url.href === index)) {
    event.respondWith(navigate(request));
  } else if (urls.has(url.href)) {
    event.respondWith(caches.match(url.href, { cacheName }).then((hit) => hit ?? fetch(request)));
  }
});
