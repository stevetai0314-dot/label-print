// 沒網路也能打開。改了前端就把版本號 +1。
const CACHE = 'label-print-v17';
const SHELL = ['./', 'index.html', 'manifest.json', 'icon.svg', 'vendor/qrcode.js', 'js/engine.js', 'js/intake.js', 'js/store.js', 'js/label.js', 'js/i18n.js', 'js/help.js', 'js/app.js', ...['slit-zh', 'slit-vi', 'wh-zh', 'wh-vi', 'paper-zh', 'paper-vi'].map(x => `img/help-${x}.webp`)];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('label-print-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
// 一整套檔案都從同一版快取拿，不會新舊混用；開網頁不等網路
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c => (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' ? await c.match('index.html') : null) || fetch(e.request)));
});
