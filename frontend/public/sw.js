// Илова (PWA) учун. Маълумотлар кешланмайди — доим сервердан янгиси олинади,
// алоқа бўлмаса фақат «Алоқа йўқ» саҳифаси кўрсатилади.
const CACHE = 'nasilchilik-2';
const OFFLINE = '/offline.html';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add(new Request(OFFLINE, { cache: 'reload' }))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.mode === 'navigate' && !e.request.url.endsWith('.apk')) e.respondWith(fetch(e.request).catch(() => caches.match(OFFLINE)));
});
