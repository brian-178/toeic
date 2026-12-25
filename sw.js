// 離線支援：程式與題目預先快取；音檔與照片用到時才快取，也可在「更多」頁一次下載。
importScripts('data/assets.js');
const SHELL = 'toeic-shell-' + self.ASSETS.v;
const MEDIA = 'toeic-media';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(self.ASSETS.shell.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith('toeic-shell-') && k !== SHELL).map((k) => caches.delete(k))))
    .then(dropOldMedia)
    .then(() => self.clients.claim()));
});

async function dropOldMedia() {
  const c = await caches.open(MEDIA);
  const keep = new Set([...versioned()].map(([u, k]) => `${u}?v=${k}`));
  await Promise.all((await c.keys()).filter((r) => !keep.has(r.url)).map((r) => c.delete(r)));
}

// iOS 播放音檔會用 Range 請求，快取的完整檔案要自行切成 206 回應。
async function ranged(req, res) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') || '');
  if (!m || res.status !== 200) return res;
  const buf = await res.arrayBuffer();
  const size = buf.byteLength;
  let start = m[1] === '' ? size - Number(m[2]) : Number(m[1]);
  let end = m[1] === '' || m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
  start = Math.max(0, start);
  if (start > end) return new Response('', { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  return new Response(buf.slice(start, end + 1), {
    status: 206,
    headers: { 'Content-Type': res.headers.get('Content-Type') || 'audio/mpeg', 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1), 'Accept-Ranges': 'bytes' },
  });
}

// 快取網址帶版本識別，例如 audio/d1-p2-1.mp3?v=1a2b3c4d
const versioned = () => new Map(Object.entries(self.ASSETS.media).map(([f, k]) => [new URL(f, self.registration.scope).href, k]));

async function media(req) {
  const c = await caches.open(MEDIA);
  const url = req.url.split('?')[0];
  const key = `${url}?v=${versioned().get(url) || '0'}`;
  let res = await c.match(key);
  if (!res) {
    res = await fetch(key);
    if (res.status === 200) await c.put(key, res.clone());
  }
  return ranged(req, res);
}

self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (/\/(audio|images)\/[^/]+\.(mp3|jpg)$/.test(u.pathname)) e.respondWith(media(e.request));
  else if (e.request.mode === 'navigate') e.respondWith(caches.match('index.html').then((r) => r || fetch(e.request)));
  else e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request)));
});
