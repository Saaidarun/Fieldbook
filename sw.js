// Change the release name whenever an offline asset changes.
const CACHE = 'fieldbook-shell-20261201-4';
const ROOT = new URL('./', self.registration.scope);
const home = new URL('index.html', ROOT).href;
const files = [
  'index.html', 'app.webmanifest', 'app.js', 'mobile.js', 'icons.js', 'data.js', 'style.css',
  'accounts.js', 'diary-forms.js', 'diary-pages.js', 'ui.js', 'i18n.js', 'ta.js', 'cloud.js', 'supabase-config.js',
  'assets/NotoSansTamil-Regular.ttf', 'assets/NotoSansTamil-Bold.ttf',
  'assets/farm-landscape.webp', 'assets/leaf.svg', 'assets/Rubik-Regular.ttf',
  'assets/Rubik-Bold.ttf', 'assets/icon-192.png', 'assets/icon-512.png',
  'assets/icon-maskable.png', 'assets/apple-touch-icon.png'
];
const assets = new Set(files.map(path => new URL(path, ROOT).href));

async function installShell() {
  const cache = await caches.open(CACHE);
  const responses = await Promise.all(files.map(async file => {
    const url = new URL(file, ROOT).href;
    const response = await fetch(new Request(url, {
      credentials: 'same-origin', cache: 'reload', redirect: 'error'
    }));
    if (!response.ok) throw new Error('Missing app asset');
    if (url === home) {
      const html = await response.clone().text();
      if (!html.includes('<meta name="application-name" content="Fieldbook">')) {
        throw new Error('Sign in before preparing offline access');
      }
    } else if (/text\/html/i.test(response.headers.get('Content-Type') || '')) {
      throw new Error('Unexpected page in place of an app asset');
    }
    return [url, response];
  }));
  await Promise.all(responses.map(([url, response]) => cache.put(url, response)));
}

self.addEventListener('install', event => {
  event.waitUntil(installShell().then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter(key => key.startsWith('fieldbook-shell-') && key !== CACHE);
    await Promise.all(old.map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== ROOT.origin || url.search) return;
  const entry = request.mode === 'navigate' && (url.href === ROOT.href || url.href === home);
  if (!entry && !assets.has(url.href)) return;
  event.respondWith((async () => {
    try {
      // Sign-in pages and explicit access denials must reach the browser while online.
      return await fetch(request);
    } catch (error) {
      const cache = await caches.open(CACHE);
      const local = await cache.match(entry ? home : request.url);
      if (local) return local;
      throw error;
    }
  })());
});
