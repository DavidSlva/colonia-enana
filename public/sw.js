// Service worker: deja jugar sin conexión.
// Al instalarse, precarga la página y recorre los archivos que referencia (JS, CSS y el
// Web Worker de la simulación, cuyo nombre lleva un hash y solo aparece dentro del JS principal).
// Después responde primero desde la red y, sin conexión, desde la caché.
// v3 (2026-12-19): los paneles y las demos van en partes que se cargan con import(); el cambio de nombre hace que
// el service worker se reinstale y precargue las partes nuevas (las encuentra en los import("./…js") del JS).
// v4 (2026-12-23): la vista 3D (motor-*.js con three, ~590 KB, y malla-worker-*.js) se precarga a propósito, igual
// que los paneles (los encuentra en el import() de main-*.js): sin conexión el 3D sigue andando. Cuesta ~150 KB
// comprimidos una vez por versión; en un teléfono que se queda en 2D se descargan igual (no se piden al dibujar).
// v5 (2026-12-26, bundle-1): las tarjetas de animal, hoguera y almacén pasan a los paneles y formas.ts sale del
// bundle principal (main-*.js bajó de 259,9 a 237,3 KB).
const CACHE = "colonia-v5";
const SHELL = ["./", "./index.html", "./manifest.webmanifest", "./icon.svg"];
// Rutas entre comillas a archivos estáticos; se resuelven respecto al archivo que las nombra
// (en el JS de Vite el worker aparece como "worker-<hash>.js", relativo a assets/).
const ASSET_RE = /["'`]((?:\.{1,2}\/|\/)?(?:[\w-]+\/)*[\w.-]+\.(?:js|css|svg|png|webp|woff2?))["'`]/g;

async function precache() {
  const cache = await caches.open(CACHE);
  const seen = new Set();
  const queue = [...SHELL];
  while (queue.length) {
    const rel = queue.shift();
    const url = new URL(rel, self.registration.scope).href; // rel puede ser absoluta
    if (seen.has(url)) continue;
    seen.add(url);
    try {
      const res = await fetch(url, { cache: "no-cache" });
      if (!res.ok) continue;
      await cache.put(url, res.clone());
      if (/\.(js|css|html)$|\/$/.test(url)) {
        const text = await res.text();
        for (const m of text.matchAll(ASSET_RE)) {
          const next = new URL(m[1], url);
          if (next.origin === self.location.origin) queue.push(next.href);
        }
      }
    } catch {
      // sin conexión durante la instalación: se completa con la caché en uso
    }
  }
}

self.addEventListener("install", (e) => {
  e.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(async () => {
        const hit = await caches.match(req, { ignoreSearch: true, ignoreVary: true }); // ignoreVary: un "Vary: Origin" del servidor no deja sin caché a los módulos
        if (hit) return hit;
        if (req.mode === "navigate") return (await caches.match(new URL("./", self.registration.scope).href)) ?? Response.error();
        return Response.error();
      }),
  );
});
