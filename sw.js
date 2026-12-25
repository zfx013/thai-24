/* Hors ligne : l'app et les données passent par le réseau d'abord (pour recevoir les mises à jour),
   l'audio par le cache d'abord. */
const SHELL = 'thai24-shell-v14', AUDIO = 'thai24-audio-v3', STATIC = 'thai24-static-v1';
const FILES = ['./', 'index.html', 'styles.css', 'app.js', 'manifest.json',
  'data/items.json', 'data/meta.json', 'data/tones.json', 'data/tones-voix.json', 'data/gloses.json', 'data/feminin.json', 'data/dialogues.json', 'data/hymne.json', 'data/culture.json'];

const ASSETS = ['fonts/Andika-Bold.woff2', 'fonts/Andika-Regular.woff2', 'fonts/Chonburi-Regular.woff2', 'fonts/Mitr-Medium.woff2', 'fonts/Mitr-Regular.woff2', 'fonts/Mitr-SemiBold.woff2', 'img/chang-bravo.webp', 'img/chang-courage.webp', 'img/chang-salut.webp', 'img/ic-boucle.webp', 'img/ic-cadenas.webp', 'img/ic-coffre.webp', 'img/ic-conseil.webp', 'img/ic-culture.webp', 'img/ic-ecoute.webp', 'img/ic-etoile.webp', 'img/ic-flamme.webp', 'img/ic-micro.webp', 'img/ic-musique.webp', 'img/ic-nouveau.webp', 'img/ic-popcorn.webp', 'img/ic-rattrapage.webp', 'img/ic-role.webp', 'img/ic-son.webp', 'img/niveau-01.webp', 'img/niveau-02.webp', 'img/niveau-03.webp', 'img/niveau-04.webp', 'img/niveau-05.webp', 'img/niveau-06.webp', 'img/niveau-07.webp', 'img/niveau-08.webp', 'img/niveau-09.webp', 'img/niveau-10.webp', 'img/niveau-11.webp', 'img/niveau-12.webp', 'img/niveau-13.webp', 'img/niveau-14.webp', 'img/niveau-15.webp', 'img/niveau-16.webp', 'img/niveau-17.webp', 'img/niveau-18.webp', 'img/niveau-19.webp', 'img/niveau-20.webp', 'img/niveau-21.webp', 'img/niveau-22.webp', 'img/niveau-23.webp', 'img/niveau-24.webp', 'img/scene-bangkok.webp', 'img/scene-passeport.webp', 'img/scene-vol.webp'];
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
    e.respondWith(caches.open(AUDIO).then(async c => {
      const hit = await c.match(e.request, { ignoreSearch: true });
      if (hit) return hit;
      const r = await fetch(e.request);
      if (r.ok && r.status === 200) c.put(e.request, r.clone());
      return r;
    }));
    return;
  }
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(SHELL).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
});
