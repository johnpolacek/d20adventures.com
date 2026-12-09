// Keeps the stage's art on disk between visits, so a guest's second game loads its sets, figures and sounds from
// here instead of the network. Registered in production only (components/layout/service-worker.tsx).
//
// Art keeps its address when it is repainted, so a file is served from the cache at once and fetched again behind
// it: the next visit gets the new one. The bucket sends an ETag, so an unchanged file costs a 304.
// Next's own /_next/static files are named by their contents, so they are served from the cache with no refetch.
// Pages, Clerk, Convex, API routes and hero art (repainted mid-game) are never touched.

const CACHE = "d20-stage-v1"
const MAX_ENTRIES = 800
const ASSET_HOST = "https://d1dkwd3w4hheqw.cloudfront.net"
const ART = /^\/(stage|stage-lab|asset-library|images\/app\/backgrounds)\//
const IMMUTABLE = /^\/_next\/static\//

self.addEventListener("install", () => self.skipWaiting())

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys()
      await Promise.all(names.filter((n) => n.startsWith("d20-") && n !== CACHE).map((n) => caches.delete(n)))
      await self.clients.claim()
    })(),
  )
})

self.addEventListener("fetch", (event) => {
  const request = event.request
  if (request.method !== "GET" || request.headers.has("range")) return
  const url = new URL(request.url)
  const ours = url.origin === self.location.origin
  if (ours && IMMUTABLE.test(url.pathname)) return event.respondWith(cacheFirst(request))
  if ((ours || url.origin === ASSET_HOST) && ART.test(url.pathname)) return event.respondWith(staleWhileRevalidate(event, request))
})

// Only whole, readable answers are kept: no errors, partial content, or opaque cross-origin replies.
const keepable = (response) => response.status === 200 && (response.type === "basic" || response.type === "cors")

async function store(request, response) {
  const cache = await caches.open(CACHE)
  await cache.put(request, response)
  trim(cache)
}

async function cacheFirst(request) {
  const hit = await caches.match(request)
  if (hit) return hit
  const response = await fetch(request)
  if (keepable(response)) await store(request, response.clone())
  return response
}

async function staleWhileRevalidate(event, request) {
  const hit = await caches.match(request)
  const fresh = fetch(request).then(async (response) => {
    if (keepable(response)) await store(request, response.clone())
    return response
  })
  if (hit) {
    event.waitUntil(fresh.catch(() => undefined))
    return hit
  }
  return fresh
}

// The Cache API keeps keys in the order they were added, so the oldest go first. One trim runs at a time.
let trimming = false
async function trim(cache) {
  if (trimming) return
  trimming = true
  try {
    const keys = await cache.keys()
    for (const key of keys.slice(0, Math.max(0, keys.length - MAX_ENTRIES))) await cache.delete(key)
  } finally {
    trimming = false
  }
}
