const CACHE_NAME = 'htwe-htwe-jewelry-v2'
const STATIC_ASSETS = [
  '/',
  '/manifest.json',
  '/icon.svg',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS)
    }).then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      )
    }).then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  const url = new URL(req.url)

  // Do not intercept non-GET requests or backend Supabase API requests
  if (
    req.method !== 'GET' ||
    url.pathname.startsWith('/rest/v1') ||
    url.pathname.startsWith('/auth/v1') ||
    url.hostname === '127.0.0.1' && url.port === '55421'
  ) {
    return
  }

  // 1. Navigation requests: Network-First with Cache-Fallback (app shell)
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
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
          if (networkResponse && networkResponse.status === 200) {
            const responseClone = networkResponse.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put(req, responseClone))
          }
          return networkResponse
        })
      })
    )
    return
  }

  // 3. Other GET requests: Network-First with Cache fallback
  event.respondWith(
    fetch(req)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200) {
          const responseClone = networkResponse.clone()
          caches.open(CACHE_NAME).then((cache) => cache.put(req, responseClone))
        }
        return networkResponse
      })
      .catch(() => caches.match(req))
  )
})
