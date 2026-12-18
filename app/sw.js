/* SimuTAC · service worker: guarda la aplicación en el equipo para que funcione sin conexión.
 * Estrategia: primero la caché; al publicar una versión nueva cambia BUILD, se descarga todo de nuevo
 * y la versión nueva se aplica la próxima vez que se abre SimuTAC (no interrumpe un supuesto en curso). */
const BUILD = '__BUILD__';
const CACHE = 'simutac-' + BUILD;
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/favicon-32.png',
  'js/core.js', 'js/sound.js', 'js/physics.js', 'js/body3d.js', 'js/phantom.js', 'js/cases.js', 'js/sim-core.js',
  'js/sim-steps1.js', 'js/sim-steps2.js', 'js/sim-steps3.js', 'js/sim-viewer.js', 'js/sim-auto.js', 'js/sim-libre.js', 'js/exam.js', 'js/lab.js',
  'js/content.js', 'js/questions.js', 'js/app.js', 'js/pwa.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('simutac-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    caches.open(CACHE).then(async (c) => {
      if (BUILD === '__BUILD__') { // copia de desarrollo (sin marcar): primero la red, para no probar archivos antiguos
        try { const res = await fetch(req, { cache: 'no-store' }); if (res.ok && res.type === 'basic') c.put(req, res.clone()); return res; } catch (err) { /* sin conexión: se usa la caché */ }
      }
      const hit = await c.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' ? await c.match('index.html') : null);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') c.put(req, res.clone());
      return res;
    })
  );
});

self.addEventListener('message', (e) => { if (e.data === 'skipWaiting') self.skipWaiting(); });
