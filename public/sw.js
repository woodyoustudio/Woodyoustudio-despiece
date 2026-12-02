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

  // Páginas: primero internet (para tener siempre la última versión). Si la red es lenta, o está bloqueada
  // y la petición se queda colgada, a los 3,5 s se abre la copia guardada: la app funciona igual,
  // porque los datos viajan por otro camino (la base de datos).
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      const cached = await caches.match('/', { ignoreVary: true });
      const network = fetch(req).then((res) => {
        const isPage = res.ok && (res.headers.get('content-type') || '').includes('text/html');
        if (isPage) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('/', copy));
        }
        return res;
      });
      if (!cached) return network;
      event.waitUntil(network.catch(() => undefined)); // que la actualización termine aunque ya se haya abierto la copia
      const slow = new Promise((resolve) => setTimeout(() => resolve(cached), 3500));
      return Promise.race([network.catch(() => cached), slow]);
    })());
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
