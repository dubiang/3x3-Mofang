// The worker is a stable loader. A single cache entry selects the approved release.
const base = self.registration.scope
const prefix = 'fangcun:' + base + ':'
const pointer = base + '__active__'
const meta = () => caches.open(prefix + 'meta')
async function current() {
  const response = await (await meta()).match(pointer)
  return response && response.text()
}

self.addEventListener('install', event => event.waitUntil(self.skipWaiting()))
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))
self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET' || !request.url.startsWith(base)) return
  const url = new URL(request.url)
  url.search = ''
  const key = url.href === base ? base + 'index.html' : url.href
  if (key === base + 'release.json') return
  event.respondWith((async () => {
    try {
      const version = await current()
      if (version) {
        const hit = await caches.match(key, {cacheName: prefix + version})
        if (hit) return hit
      }
    } catch { /* Storage may be disabled. Keep online play available. */ }
    return fetch(request)
  })())
})

async function select(version) {
  await (await meta()).put(pointer, new Response(version))
}

async function check() {
  const response = await fetch(base + 'release.json', {cache:'no-store'})
  if (!response.ok) throw Error('Release unavailable')
  const {version, files} = await response.json()
  if (!/^[a-f0-9]{64}$/.test(version) || !files['index.html']) throw Error('Invalid release')
  const active = await current()
  const cache = await caches.open(prefix + version)
  // Never publish the pointer until every file passes its build-time SHA-256.
  await Promise.all(Object.entries(files).map(async ([path, integrity]) => {
    const url = new URL(path,base).href
    if (!url.startsWith(base) || !integrity.startsWith('sha256-')) throw Error('Invalid asset')
    if (await cache.match(url)) return
    const asset = await fetch(url,{cache:'no-store',integrity,redirect:'error'})
    if (!asset.ok) throw Error('Missing asset')
    await cache.put(url,asset)
  }))
  if (!active) await select(version)
  for (const name of await caches.keys()) {
    if (name.startsWith(prefix) && ![prefix+'meta',prefix+active,prefix+version].includes(name))
      await caches.delete(name)
  }
  return active && active !== version ? {update:version} : {ready:true}
}

// Serialize checks and clicks across tabs, including after a worker restart.
let jobs = Promise.resolve()
self.addEventListener('message', event => {
  if (!event.source?.url.startsWith(base) || !event.ports[0]) return
  const reply = data => event.ports[0].postMessage(data)
  jobs = jobs.then(async () => {
    if (event.data.type === 'check') return reply(await check())
    if (event.data.type === 'apply') {
      const version = event.data.version
      const result = await check()
      if (result.update === version && version) await select(version)
      else if (await current() !== version) return reply(result)
      reply({reload:true})
    }
  }).catch(async () => reply({failed:true, ready:!!(await current().catch(()=>null))}))
  event.waitUntil(jobs)
})
