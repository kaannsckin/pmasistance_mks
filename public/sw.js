/*
 * PlanAsistan servis çalışanı: çevrimdışı açılış (UI-KRC-07).
 *
 * Önce ağ: çevrimiçi kullanıcı her zaman en güncel sürümü alır (yeni yayından sonra eski
 * uygulama gösterilmez). Ağ yoksa son başarılı kopya önbellekten verilir; sayfa gezinmeleri
 * uygulamanın kabuğuna (index.html) düşer. Veri tarayıcının deposundadır, önbellekte değil.
 * API çağrıları (/api/) ve başka sitelerin dosyaları önbelleğe uğramaz.
 */
const CACHE = 'planasistan-v6';
const SHELL = ['/', '/index.html'];

self.addEventListener('install', event => {
  self.skipWaiting();
  // Kabukla birlikte kabuğun bağladığı derleme dosyaları da alınır: ilk açılıştan hemen sonra
  // bağlantı kesilse bile uygulama açılır (servis çalışanı ilk yüklemeyi göremez)
  event.waitUntil(
    caches.open(CACHE)
      .then(async cache => {
        await cache.addAll(SHELL);
        const html = await (await cache.match('/index.html'))?.text();
        const assets = [...new Set((html || '').match(/\/assets\/[^"'\s)]+/g) || [])];
        await cache.addAll(assets);
      })
      .catch(() => {})
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Yalnız uygulamanın kendi dosyaları önbelleğe girer: sayfa kabuğu, adı özetli derleme
// dosyaları (/assets/) ve kökteki sabit dosyalar (manifest, simge). Sorgu dizgili istekler
// (güncelleme denetimi /index.html?v=…), "no-store" istekleri, /api/ ve başka sitelerin
// dosyaları dokunulmadan ağa gider: önbellek şişmez, kişisel veri önbelleğe yazılmaz.
const cacheable = url =>
  url.search === '' && (url.pathname.startsWith('/assets/') || /^\/[^/]+\.(?:json|ico|png|svg|webmanifest)$/.test(url.pathname));

const networkFirst = (req, key) =>
  fetch(req)
    .then(res => {
      if (res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then(cache => cache.put(key, copy)).catch(() => {});
      }
      return res;
    });

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || req.cache === 'no-store') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (req.mode === 'navigate') {
    // Sayfa gezinmeleri tek kabuğa düşer (tek sayfalı uygulama): tek kopya tutulur
    event.respondWith(
      networkFirst(req, '/index.html')
        .catch(async () => (await caches.match('/index.html')) || (await caches.match('/')) || Response.error())
    );
    return;
  }
  if (!cacheable(url)) return;
  event.respondWith(networkFirst(req, req).catch(async () => (await caches.match(req)) || Response.error()));
});
