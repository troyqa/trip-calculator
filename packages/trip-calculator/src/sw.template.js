/* Service worker: оболонка додатка з кешу, дані спершу з мережі. */
const SHELL_CACHE = 'shell-__VERSION__'
const DATA_CACHE = 'data-v1'
const SHELL = __SHELL__

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL_CACHE && k !== DATA_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

async function networkFirst(request, cacheName, key) {
  const cache = await caches.open(cacheName)
  try {
    // GitHub Pages дозволяє браузеру 10 хвилин не перевіряти файл, а нам потрібна свіжа версія.
    const response = await fetch(request.url, { cache: 'no-cache' })
    if (response.ok) await cache.put(key ?? request, response.clone())
    return response
  } catch (error) {
    const hit = await cache.match(key ?? request, { ignoreVary: true })
    if (hit) return hit
    throw error
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== location.origin) return
  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, SHELL_CACHE, './'))
  } else if (url.pathname.includes('/data/')) {
    event.respondWith(networkFirst(request, DATA_CACHE))
  } else {
    event.respondWith(caches.match(request, { ignoreVary: true }).then((hit) => hit ?? fetch(request)))
  }
})
