/* codestudio-sw v106 — CodeStudio Mobile IDE PWA Service Worker */
const V = 'cs-sw-v106';
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png'
];
const HOSTS = [
  'cdnjs.cloudflare.com',
  'unpkg.com',
  'cdn.jsdelivr.net',
  'cdn.tailwindcss.com'
];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(V);
    await Promise.allSettled(
      SHELL.map(async url => {
        try {
          const res = await fetch(url, { cache: 'reload' });
          if (res && res.ok) await c.put(new Request(url), res);
        } catch (err) {}
      })
    );
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) {
      if (k !== V && k.indexOf('cs-sw-') === 0) await caches.delete(k);
    }
    await self.clients.claim();
  })());
});

function fetchT(req, ms) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  return fetch(req, { signal: ac.signal }).finally(() => clearTimeout(t));
}

async function nav(req) {
  const c = await caches.open(V);
  try {
    const res = await fetchT(req, 5000);
    if (res && res.ok) {
      c.put(new Request('./index.html'), res.clone());
      c.put(new Request(req.url), res.clone());
    }
    return res;
  } catch (err) {
    return (
      (await c.match(new Request(req.url), { ignoreSearch: true })) ||
      (await c.match(new Request('./index.html'), { ignoreSearch: true })) ||
      (await c.match(new Request('./'), { ignoreSearch: true })) ||
      Response.error()
    );
  }
}

async function staleWhileRevalidate(req) {
  const c = await caches.open(V);
  const cached = await c.match(req, { ignoreSearch: true });
  const network = fetch(req)
    .then(res => {
      if (res && res.ok) c.put(req, res.clone());
      return res;
    })
    .catch(() => null);
  return cached || (await network) || Response.error();
}

async function lib(req) {
  const c = await caches.open(V);
  const m = await c.match(req, { ignoreVary: true });
  if (m) return m;
  const res = await fetch(req);
  if (res && (res.ok || res.type === 'opaque')) c.put(req, res.clone());
  return res;
}

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (r.mode === 'navigate' && u.origin === location.origin) {
    e.respondWith(nav(r));
    return;
  }
  if (
    u.origin === location.origin &&
    /\.(png|webmanifest|svg|ico)$/i.test(u.pathname)
  ) {
    e.respondWith(staleWhileRevalidate(r));
    return;
  }
  if (HOSTS.indexOf(u.hostname) >= 0) {
    e.respondWith(lib(r));
  }
  // Diğer tüm istekler (AI, GitHub, bulut derleme vb.) doğrudan ağa gider.
});

self.addEventListener('message', e => {
  const d = e.data || {};
  const src = e.source;
  const say = o => { try { src && src.postMessage(o); } catch (x) {} };
  if (d.type === 'warm' && Array.isArray(d.urls)) {
    e.waitUntil((async () => {
      const c = await caches.open(V);
      let done = 0, failed = 0;
      for (const url of d.urls) {
        try {
          const same = new URL(url, location.href).origin === location.origin;
          const res = await fetch(url, same ? { cache: 'reload' } : { mode: 'cors' });
          if (res.ok) await c.put(new Request(url), res);
          else failed++;
        } catch (x) {
          failed++;
        }
        done++;
        say({ type: 'warm-progress', done, total: d.urls.length, failed });
      }
      say({ type: 'warm-done', done, total: d.urls.length, failed });
    })());
  } else if (d.type === 'clear') {
    e.waitUntil(caches.delete(V).then(() => say({ type: 'cleared' })));
  } else if (d.type === 'status') {
    e.waitUntil(caches.open(V).then(c => c.keys()).then(k => say({ type: 'status', n: k.length })));
  }
});
