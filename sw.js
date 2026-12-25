/* Hors ligne : l'app et les données passent par le réseau d'abord (pour recevoir les mises à jour),
   l'audio par le cache d'abord. */
const SHELL = 'thai24-shell-v19', AUDIO = 'thai24-audio-v3', STATIC = 'thai24-static-v3';
const FILES = ['./', 'index.html', 'styles.css', 'app.js', 'manifest.json',
  'data/items.json', 'data/meta.json', 'data/tones.json', 'data/tones-voix.json', 'data/gloses.json', 'data/feminin.json', 'data/dialogues.json', 'data/hymne.json', 'data/culture.json'];

const ASSETS = ['fonts/Andika-Bold.woff2', 'fonts/Andika-Regular.woff2', 'fonts/Bricolage.woff2', 'img/chang-bravo.webp', 'img/chang-courage.webp', 'img/chang-salut.webp', 'img/e01.webp', 'img/e02.webp', 'img/e03.webp', 'img/e04.webp', 'img/e05.webp', 'img/e06.webp', 'img/e07.webp', 'img/e08.webp', 'img/e09.webp', 'img/e10.webp', 'img/e11.webp', 'img/e12.webp', 'img/e13.webp', 'img/e14.webp', 'img/e15.webp', 'img/e16.webp', 'img/e17.webp', 'img/e18.webp', 'img/e19.webp', 'img/e20.webp', 'img/e21.webp', 'img/e22.webp', 'img/e23.webp', 'img/e24.webp', 'img/n01.webp', 'img/n02.webp', 'img/n03.webp', 'img/n04.webp', 'img/n05.webp', 'img/n06.webp', 'img/n07.webp', 'img/n08.webp', 'img/n09.webp', 'img/n10.webp', 'img/n11.webp', 'img/n12.webp', 'img/n13.webp', 'img/n14.webp', 'img/n15.webp', 'img/n16.webp', 'img/n17.webp', 'img/n18.webp', 'img/n19.webp', 'img/n20.webp', 'img/n21.webp', 'img/n22.webp', 'img/n23.webp', 'img/n24.webp', 'img/r1.webp', 'img/r2.webp', 'img/r3.webp', 'img/r4.webp', 'img/r5.webp', 'img/r6.webp', 'img/r7.webp', 'img/scene-bangkok.webp', 'img/scene-fin.webp', 'img/scene-hymne.webp', 'img/scene-repos.webp', 'img/scene-tons.webp', 'img/scene-vol.webp'];
self.addEventListener('install', e => {
  e.waitUntil(Promise.all([caches.open(SHELL).then(c => Promise.allSettled(FILES.map(f => c.add(f)))), caches.open(STATIC).then(c => Promise.allSettled(ASSETS.map(async f => (await c.match(f)) || c.add(f))))]).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== SHELL && k !== AUDIO && k !== STATIC).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // illustrations et polices : elles ne changent pas, le cache d'abord
  if (/\/(img|fonts)\//.test(url.pathname)) {
    e.respondWith(caches.open(STATIC).then(async c => (await c.match(e.request)) || fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; })));
    return;
  }
  if (url.pathname.includes('/audio/')) {
    // Le fichier entier est gardé en cache ; Safari demande des morceaux (Range) et attend alors une réponse 206.
    e.respondWith(caches.open(AUDIO).then(async c => {
      let hit = await c.match(url.pathname, { ignoreSearch: true });
      if (!hit) { const r = await fetch(url.pathname); if (!r.ok || r.status !== 200) return r; await c.put(url.pathname, r.clone()); hit = r; }
      const range = /bytes=(\d+)-(\d*)/.exec(e.request.headers.get('range') || '');
      if (!range) return hit;
      const buf = await hit.arrayBuffer(), from = +range[1], to = range[2] ? Math.min(+range[2], buf.byteLength - 1) : buf.byteLength - 1;
      return new Response(buf.slice(from, to + 1), { status: 206, headers: { 'Content-Type': hit.headers.get('Content-Type') || 'audio/mp4', 'Content-Range': `bytes ${from}-${to}/${buf.byteLength}`, 'Content-Length': String(to - from + 1), 'Accept-Ranges': 'bytes' } });
    }).catch(() => fetch(e.request)));
    return;
  }
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(SHELL).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
});
