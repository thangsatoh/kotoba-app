// Service worker: dùng được offline.
// Đổi VERSION mỗi khi bạn sửa index.html / app.js / style.css để máy người dùng cập nhật ngay.
const VERSION = 'kotoba-v8';
const CORE = ['./', './index.html', './style.css', './app.js', './bunpo.js', './pairs.js', './irregular.js', './roadmap.js', './manifest.webmanifest', './icon-192.png', './icon-512.png', './data/vocab/index.json', './data/bunpo/index.json', './data/english/index.json'];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(VERSION).then(cache => Promise.all(CORE.map(u => cache.add(u).catch(() => null)))).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // File của chính web: ưu tiên mạng (luôn mới nhất), mất mạng thì dùng bản đã lưu
  if (url.origin === self.location.origin) {
    const cacheKey = new Request(url.origin + url.pathname); // bỏ ?t=... để không phình cache
    event.respondWith(
      fetch(req).then(res => {
        if (res && res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(cacheKey, copy)); }
        return res;
      }).catch(() => caches.match(cacheKey).then(hit => hit || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error())))
    );
    return;
  }

  // Tài nguyên ngoài (Tailwind CDN, Google Fonts): dùng bản lưu trước, cập nhật ngầm
  event.respondWith(
    caches.match(req).then(hit => {
      const net = fetch(req).then(res => {
        if (res && (res.ok || res.type === 'opaque')) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
});

// Nhận lệnh "tải sẵn" từ trang: lưu danh sách file vào cache để dùng offline
self.addEventListener('message', event => {
  const data = event.data || {};
  if (data.type !== 'PREFETCH') return;
  const port = event.ports && event.ports[0];
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    let ok = 0, fail = 0;
    await Promise.all((data.urls || []).map(async u => {
      try {
        const url = new URL(u, self.location.href);
        const same = url.origin === self.location.origin;
        const key = same ? new Request(url.origin + url.pathname) : new Request(url.href, { mode: 'no-cors' });
        const res = await fetch(same ? new Request(url.href, { cache: 'reload' }) : key);
        if (res && (res.ok || res.type === 'opaque')) { await cache.put(key, res.clone()); ok++; } else { fail++; }
      } catch (e) { fail++; }
    }));
    if (port) port.postMessage({ ok, fail });
  })());
});
