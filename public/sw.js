// Service worker de Despiece: deja abrir la app sin internet.
// Solo guarda el código de la app (mismo origen). Los datos de Supabase NO pasan por aquí:
// la app guarda su propia copia de lo último que leyó.
// Subir el número fuerza a todos los aparatos a borrar la copia anterior y empezar de cero.
const CACHE = 'despiece-v2';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'cache-urls') {
    event.waitUntil(
      caches.open(CACHE).then((cache) =>
        Promise.all(event.data.urls.map(async (u) => {
          try {
            const res = await fetch(u, { cache: 'reload' });
            const isAsset = new URL(u).pathname.startsWith('/assets/');
            const looksLikePage = (res.headers.get('content-type') || '').includes('text/html');
            if (res.ok && !(isAsset && looksLikePage)) await cache.put(u, res);
          } catch { /* sin conexión o error: no se guarda */ }
        })),
      ),
    );
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;

  // Páginas: primero internet (para tener siempre la última versión); sin internet, la guardada.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('/', copy));
          return res;
        })
        .catch(() => caches.match('/', { ignoreVary: true }).then((r) => r || Response.error())),
    );
    return;
  }

  // Archivos de la app (nombres con código único): primero la copia guardada.
  event.respondWith(
    caches.match(req, { ignoreVary: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        // Solo se guarda lo que de verdad es el archivo pedido. Si el servidor responde con la página
        // de inicio en lugar del archivo (pasa mientras se publica una versión nueva), NO se guarda:
        // guardarla dejaría la app rota hasta borrar los datos del navegador.
        const type = res.headers.get('content-type') || '';
        const looksLikePage = type.includes('text/html');
        const isAsset = url.pathname.startsWith('/assets/');
        if (res.ok && !(isAsset && looksLikePage)) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      });
    }),
  );
});
