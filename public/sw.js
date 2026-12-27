const CACHE_NAME = 'htwe-htwe-jewelry-v4'
const STATIC_ASSETS = [
  '/',
  '/rentals',
  '/rentals/new',
  '/items',
  '/customers',
  '/sets',
  '/money',
  '/audit',
  '/calendar',
  '/conflicts',
  '/operations',
  '/marketing',
  '/manifest.json',
  '/icon.svg',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          STATIC_ASSETS.map((asset) =>
            cache.add(asset).catch((err) => {
              console.warn('[SW] Failed to precache asset:', asset, err)
            })
          )
        )
      )
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => {
        return Promise.all(
          keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
        )
      })
      .then(() => self.clients.claim())
  )
})

function shouldBypassCache(req, url) {
  if (req.method !== 'GET') return true

  // Never intercept API routes (especially /api/health) or Supabase endpoints
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/rest/v1') ||
    url.pathname.startsWith('/auth/v1') ||
    url.pathname.startsWith('/storage/v1') ||
    url.pathname.startsWith('/functions/v1') ||
    url.pathname.startsWith('/realtime/v1')
  ) {
    return true
  }

  // Bypass cross-origin requests (e.g. Supabase Cloud / external CDNs)
  if (url.origin !== self.location.origin) {
    return true
  }

  // Bypass local Supabase ports explicitly if ever accessed on same hostname
  if (url.port === '55421' || url.port === '54399') {
    return true
  }

  return false
}

function isCacheableResponse(response) {
  if (!response || response.status !== 200 || response.type !== 'basic') {
    return false
  }
  const cacheControl = response.headers.get('Cache-Control') || ''
  if (cacheControl.toLowerCase().includes('no-store')) {
    return false
  }
  return true
}

self.addEventListener('fetch', (event) => {
  const req = event.request
  const url = new URL(req.url)

  if (shouldBypassCache(req, url)) {
    return
  }

  // 1. Navigation requests: Network-First with Cache-Fallback (app shell)
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((networkResponse) => {
          if (isCacheableResponse(networkResponse)) {
            const responseClone = networkResponse.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put(req, responseClone))
          }
          return networkResponse
        })
        .catch(() => {
          return caches.match(req).then((cached) => {
            return cached || caches.match('/')
          })
        })
    )
    return
  }

  // 2. Static Assets (Next.js static assets, fonts, icons): Cache-First
  if (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.match(/\.(svg|png|jpg|jpeg|gif|webp|woff2|woff|ttf|css|js)$/)
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached
        return fetch(req).then((networkResponse) => {
          if (isCacheableResponse(networkResponse)) {
            const responseClone = networkResponse.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put(req, responseClone))
          }
          return networkResponse
        })
      })
    )
    return
  }

  // 3. Other same-origin GET requests: Network-First with Cache fallback
  event.respondWith(
    fetch(req)
      .then((networkResponse) => {
        if (isCacheableResponse(networkResponse)) {
          const responseClone = networkResponse.clone()
          caches.open(CACHE_NAME).then((cache) => cache.put(req, responseClone))
        }
        return networkResponse
      })
      .catch(() => caches.match(req))
  )
})
