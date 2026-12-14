// Limperial Luxury Showroom Service Worker - V26 Tablet/Laptop Workspace
const CACHE_NAME = 'limperial-v4-app-4-6-24';

const STATIC_ASSETS = [
  './',
  './index.html',
  './app-version.js?v=V4.6.24',
  './deluxe-arte-price-reference.js?v=V4.6.22',
  './deluxe-arte-price-reference.css?v=V4.11.07',
  './assets/price-reference/deluxe-arte-photo-map.json',
  './assets/price-reference/deluxe-arte-row-photos.json',
  './showroom-employee-auth.js?v=20261204-access-retry1',
  './showroom-employee-auth.css?v=V4.11.26',
  './showroom-price-visibility.js?v=V4.11.03',
  './showroom-price-visibility.css?v=V4.11.03',
  './customer-shopping-session.js?v=V4.6.22',
  './showroom-scanner.js?v=V4.6.22',
  './showroom-qr-labels.js?v=V4.6.23',
  './showroom-photo-scan.js?v=20261029-photo-crop1',
  './showroom-selling.css?v=20261009-tabletopen1',
  './showroom-responsive-workspace.css?v=20261104-tablet-catalog1',
  './showroom-search-core.js?v=20261008-sellanalytics1',
  './showroom-selling.js?v=20261019-duplicate-rows1',
  './showroom-analytics.js?v=V4.6.22',
  './showroom-phase1.css?v=20261008-lightselect1',
  './showroom-dark-polish.css?v=20261008-selectioncontrast1',
  './showroom-mobile-compact.css?v=20261008-mobilecompact1',
  './showroom-phase1-core.js?v=20261008-recent3days1',
  './showroom-phase1.js?v=V4.6.22',
  './showroom-readability.css?v=20261202-fixed-footer1',
  './promotion-config.js?v=20261007-theme6',
  './quotation-registry.js?v=20261008-history-read1',
  './seasonal-core.js?v=V4.6.21',
  './seasonal-scheduler.js?v=V4.6.20',
  './seasonal-effects.js?v=V4.6.20',
  './seasonal-effects.css?v=V4.6.20',
  './seasonal-promotions.js?v=V4.6.22',
  './assets/seasonal/international-new-year.webp',
  './assets/seasonal/chinese-new-year.webp',
  './assets/seasonal/khmer-new-year.webp',
  './assets/seasonal/pchum-ben-data/01.js?v=20261007-pchumdata1',
  './assets/seasonal/pchum-ben-data/02a.js?v=20261007-pchumdata1',
  './assets/seasonal/pchum-ben-data/02b.js?v=20261007-pchumdata1',
  './assets/seasonal/pchum-ben-data/03.js?v=20261007-pchumdata1',
  './assets/seasonal/pchum-ben-data/04.js?v=20261007-pchumdata1',
  './assets/seasonal/pchum-ben-data/05a.js?v=20261007-pchumdata1',
  './assets/seasonal/pchum-ben-data/05b.js?v=20261007-pchumdata1',
  './assets/seasonal/pchum-ben-data/06a.js?v=20261007-pchumdata1',
  './assets/seasonal/pchum-ben-data/06b.js?v=20261007-pchumdata1',
  './assets/seasonal/pchum-ben-data/07a.js?v=20261007-pchumdata1',
  './assets/seasonal/pchum-ben-data/07b.js?v=20261007-pchumdata1',
  './assets/seasonal/pchum-ben-data/08.js?v=20261007-pchumdata1',
  './assets/seasonal/pchum-ben-data/09.js?v=20261007-pchumdata1',
  './assets/seasonal/pchum-ben-data/10.js?v=20261007-pchumdata1',
  './assets/seasonal/pchum-ben-data/11.js?v=20261007-pchumdata1',
  './assets/seasonal/water-festival.webp',
  './assets/seasonal/christmas.webp',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './icon.svg',
  './apple-touch-icon.png',
  'https://cdn.tailwindcss.com',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css',
  'https://cdnjs.cloudflare.com/ajax/libs/PapaParse/5.4.1/papaparse.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js',
  'https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Playfair+Display:ital,wght@0,400;0,500;0,600;0,700;1,400&family=Battambang:wght@400;700&display=swap'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.allSettled(
        STATIC_ASSETS.map((url) => cache.add(url).catch((err) => console.warn('[SW] skip:', url)))
      );
    })
  );
});

// Force wipe ALL previous caches immediately on activate
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    }).then(() => self.clients.claim())
  );
});

// Network-First for HTML so new updates appear IMMEDIATELY
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  // Never cache authenticated or time-sensitive campaign responses.
  const sensitiveUrl = new URL(request.url);
  if (sensitiveUrl.hostname.endsWith('.supabase.co')) return;
  // Version checks must never be answered from a PWA cache.
  if (sensitiveUrl.origin === self.location.origin && sensitiveUrl.pathname.endsWith('/release-version.json')) return;
  // Never save personal sessions, Google Sheets data, or old public price feeds
  // in PWA caches. Offline sensitive-price access is deliberately disabled.
  if (sensitiveUrl.hostname.includes('google.com') ||
      sensitiveUrl.hostname.includes('script.google.com') ||
      /\/assets\/price-reference\/(?:asfour-actual-sales|arredoluce-actual-sales|deluxe-arte\.json)/.test(sensitiveUrl.pathname)) return;

  const requestUrl = new URL(request.url);
  const isDocument = request.mode === 'navigate' || request.destination === 'document';
  const isVersionedLocalScript = requestUrl.origin === self.location.origin &&
    requestUrl.pathname.endsWith('.js') && requestUrl.searchParams.has('v');
  const isPhotoIndex = requestUrl.origin === self.location.origin &&
    requestUrl.pathname.endsWith('/assets/photo-index.json');

  // Give a normal navigation a short head start to load the current release.
  // If a returning device has a saved shell, do not wait on a stalled connection.
  if (isDocument && requestUrl.origin === self.location.origin) {
    const cached = caches.open(CACHE_NAME).then(cache => cache.match(request).then(hit => hit || cache.match('./index.html'))).catch(() => undefined);
    const network = fetch(request).then(response => {
      if (response.ok) {
        const copy = response.clone();
        const cacheWrite = caches.open(CACHE_NAME).then(cache => cache.put(request, copy)).catch(() => {});
        return { response, cacheWrite };
      }
      return { response };
    }).catch(() => null);
    event.waitUntil(network.then(result => result?.cacheWrite));
    let timer;
    const deadline = new Promise(resolve => { timer = setTimeout(() => resolve(null), 1800); });
    event.respondWith((async () => {
      const first = await Promise.race([network, deadline]);
      clearTimeout(timer);
      if (first && first.response.status < 500) return first.response;
      const fallback = await cached;
      if (fallback) return fallback;
      const eventual = first || await network;
      return eventual?.response || Response.error();
    })());
    return;
  }

  if (isDocument || isPhotoIndex) {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return networkResponse;
        })
        .catch(() => caches.match(isDocument ? './index.html' : request))
    );
    return;
  }

  // Versioned same-origin scripts are immutable between releases. Serve the
  // precached copy immediately; fetch only when this exact version is not cached.
  if (isVersionedLocalScript) {
    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        if (cachedResponse) return cachedResponse;
        return fetch(request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return networkResponse;
        });
      })
    );
    return;
  }

  if (requestUrl.hostname.includes('google.com') || requestUrl.hostname.includes('script.google.com')) {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return networkResponse;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      const fetchPromise = fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return networkResponse;
        })
        .catch(() => {});
      return cachedResponse || fetchPromise;
    })
  );
});
