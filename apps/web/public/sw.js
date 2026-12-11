const CACHE_NAME = 'campussync-shell-v2'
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

// Push payloads are deliberately constrained to non-sensitive text and a
// same-origin application path. Provider configuration and actual delivery
// remain separate from this browser handler.
self.addEventListener('push', event => {
  let payload = {}
  try { payload = event.data ? event.data.json() : {} } catch { payload = {} }
  const title = typeof payload.title === 'string' ? payload.title.slice(0, 100) : 'CampusSync update'
  const body = typeof payload.body === 'string' ? payload.body.slice(0, 240) : 'There is an update in your CampusSync account.'
  const candidate = typeof payload.path === 'string' ? payload.path : '/'
  let path = '/'
  try {
    const url = new URL(candidate, self.location.origin)
    if (url.origin === self.location.origin && !url.pathname.startsWith('/api/')) path = url.pathname + url.search + url.hash
  } catch { /* Keep the safe application root. */ }
  event.waitUntil(self.registration.showNotification(title, {
    body,
    data: { path },
    icon: '/campussync-mark.svg',
    badge: '/campussync-mark.svg',
  }))
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const candidate = event.notification.data?.path
  let target = new URL('/', self.location.origin)
  if (typeof candidate === 'string') {
    try {
      const url = new URL(candidate, self.location.origin)
      if (url.origin === self.location.origin && !url.pathname.startsWith('/api/')) target = url
    } catch { /* Keep the safe application root. */ }
  }
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async clients => {
    const sameOrigin = clients.find(client => new URL(client.url).origin === self.location.origin)
    if (sameOrigin) {
      await sameOrigin.focus()
      if ('navigate' in sameOrigin) await sameOrigin.navigate(target.href)
      return
    }
    await self.clients.openWindow(target.href)
  }))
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
