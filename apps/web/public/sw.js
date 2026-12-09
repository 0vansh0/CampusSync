const CACHE_NAME = 'campussync-shell-v1'
const SHELL_FILES = ['/offline.html', '/campussync-mark.svg', '/manifest.webmanifest']

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(SHELL_FILES)))
})

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('campussync-shell-') && key !== CACHE_NAME).map(key => caches.delete(key)),
  )).then(() => self.clients.claim()))
})

self.addEventListener('message', event => {
  if (event.data === 'APPLY_CAMPUSSYNC_UPDATE') void self.skipWaiting()
})

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => (await caches.match('/offline.html')) ?? Response.error()))
    return
  }

  // Vite emits content-hashed production assets. Keep those and the tiny
  // approved mark available; never cache API responses or user data here.
  if (url.pathname.startsWith('/assets/') || url.pathname === '/campussync-mark.svg' || url.pathname === '/manifest.webmanifest') {
    event.respondWith(caches.match(request).then(cached => cached ?? fetch(request).then(response => {
      if (response.ok && response.type === 'basic') {
        const copy = response.clone()
        void caches.open(CACHE_NAME).then(cache => cache.put(request, copy))
      }
      return response
    })))
  }
})
