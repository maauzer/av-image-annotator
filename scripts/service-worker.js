const prefix = 'av-annotator:' + self.registration.scope + ':'
const cacheName = prefix + VERSION
const urls = new Set(ASSETS.map((asset) => new URL(asset, self.registration.scope).href))
const home = new URL('./index.html', self.registration.scope).href

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName)
      // Keep requests bounded on slow venue Wi-Fi.
      const all = [...urls]
      for (let i = 0; i < all.length; i += 8) {
        await Promise.all(
          all.slice(i, i + 8).map(async (url) => {
            const response = await fetch(url === home ? self.registration.scope : url, {
              cache: 'reload',
              redirect: 'error',
            })
            if (
              !response.ok ||
              (url !== home && response.headers.get('content-type')?.includes('text/html'))
            ) {
              throw new Error('Offline asset unavailable: ' + url)
            }
            await cache.put(url, response)
          }),
        )
      }
    })(),
  )
})
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key)
      }
      await self.clients.claim()
    })(),
  ),
)
self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = request.url === self.registration.scope ? home : request.url
  if (!urls.has(url)) return
  event.respondWith(
    caches.open(cacheName).then(async (cache) => (await cache.match(url)) ?? fetch(request)),
  )
})
