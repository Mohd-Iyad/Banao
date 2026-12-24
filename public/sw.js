// Lets Banao work without internet. tools/offline-files.ts fills in BUILD, FILES and LATER when the site is built.
// Every stored file is kept under its path and a fingerprint of its contents, so this worker can only ever use files of its own build.
const BUILD = 'dev'
/** [path, size, fingerprint, fingerprint when a server has already unpacked a .gz file] */
const FILES = []
/** 3D models of parts that no lesson uses */
const LATER = []

const STORE = 'banao-files', NOTES = 'banao-notes', NEWER = './newer-build', FALLBACK_AFTER = 2500
const known = new Map(FILES.map(f => [f[0], f])), at = new URL('./', self.location).href
/** Names with a fingerprint in them never change. The compiler, the programs and the models that no lesson uses are fetched after the page works. */
const lasting = path => path.startsWith('assets/'), later = path => /^(compiler|programs)\//.test(path) || LATER.includes(path)
const keyOf = f => `${at}${f[0]}?banao=${f[2]}`
const buildOf = html => /<meta name="banao-build" content="(\w+)">/.exec(html)?.[1]

const print = async bytes => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)).slice(0, 8), b => b.toString(16).padStart(2, '0')).join('')
/** Is this really the file of this build? A half-updated server or a Wi-Fi sign-in page can answer with something else. */
async function right(f, bytes) {
  if (f[0] === 'index.html') return buildOf(new TextDecoder().decode(bytes)) === BUILD
  const p = await print(bytes); return p === f[2] || p === f[3]
}
/** Stores a file if it is the right one. Returns why not, or null. */
async function keep(f, response) {
  if (!response.ok) return response.status === 404 ? 'It is not on the server.' : `The server answered with error ${response.status}.`
  const bytes = await response.arrayBuffer()
  if (!await right(f, bytes)) return 'The site was updated just now. Reload the page.'
  const headers = { 'content-length': String(bytes.byteLength) }; for (const h of ['content-type', 'content-encoding']) if (response.headers.get(h)) headers[h] = response.headers.get(h)
  try { await (await caches.open(STORE)).put(keyOf(f), new Response(bytes, { headers })) } catch { return 'There is no room left on this computer.' }
  return null
}
const stored = f => caches.open(STORE).then(c => c.match(keyOf(f)))
async function get(f) {
  if (await stored(f)) return null
  try { return await keep(f, await fetch(at + (f[0] === 'index.html' ? '' : f[0]), { cache: lasting(f[0]) ? 'default' : 'no-cache' })) } catch { return 'The internet connection stopped.' }
}
async function check(f) { const r = await stored(f); return !!r && right(f, await r.arrayBuffer()) }

// A newer build that this worker has already let someone open, see page()
let newer
async function newerBuild() { if (newer === undefined) newer = await (await caches.open(NOTES)).match(NEWER).then(r => r ? r.text() : ''); return newer }
async function setNewer(build) { newer = build; const c = await caches.open(NOTES); if (build) await c.put(NEWER, new Response(build)); else await c.delete(NEWER) }

self.addEventListener('install', e => e.waitUntil((async () => {
  const todo = FILES.filter(f => !later(f[0])); let failed = ''
  await Promise.all(Array.from({ length: 4 }, async () => { for (let f; !failed && (f = todo.pop());) { const why = await get(f); if (why) failed = `${f[0]}: ${why}` } }))
  if (failed) throw new Error(failed) // the browser tries again next time; what arrived is kept
  // Never wait for old tabs to close: with two of them open a browser once stayed on an old version for good.
  // The old tabs go on with what they have, see `leftover`.
  await self.skipWaiting()
})()))
self.addEventListener('activate', e => e.waitUntil((async () => {
  const c = await caches.open(STORE), mine = new Set(FILES.map(keyOf)), open = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).length > 0
  // An open tab may be from the build before. It still needs the pieces that it has not used yet, and the server no longer has them.
  for (const r of await c.keys()) if (!mine.has(r.url) && !(open && lasting(r.url.slice(at.length)))) await c.delete(r)
  await setNewer(''); await self.clients.claim()
})()))

/** index.html: the network first, the stored one if that is slow, broken or something else than Banao */
async function page(e) {
  const mine = () => known.has('index.html') ? stored(known.get('index.html')) : undefined
  const back = async () => { const r = await mine(); if (r && await newerBuild()) await setNewer(''); return r }
  const online = fetch(at, { cache: 'no-cache' }).then(async r => { const text = r.ok ? await r.text() : ''; return { text, build: buildOf(text), headers: r.headers } })
  const quick = await Promise.race([online.catch(() => null), new Promise(done => setTimeout(done, FALLBACK_AFTER, null))])
  if (!quick?.build) e.waitUntil(self.registration.update().catch(() => {})) // the next opening should not be old as well
  if (!quick?.build) return await back() ?? fetch(e.request)
  if (quick.build !== BUILD) {
    await setNewer(quick.build)
    e.waitUntil(self.registration.update().catch(() => {}))
  } else if (await newerBuild()) await setNewer('')
  return new Response(quick.text, { headers: { 'content-type': 'text/html; charset=utf-8' } })
}
async function file(e, f) {
  // The page is from a newer build. Files whose names do not change must be the new ones too.
  if (!lasting(f[0]) && await newerBuild()) return fetch(e.request)
  const r = await stored(f); if (r) return r
  const answer = await fetch(e.request); if (answer.ok && !answer.redirected) e.waitUntil(keep(f, answer.clone()))
  return answer
}
/** A piece of the page from an earlier build, for a tab that was open before this worker came */
const leftover = async e => await (await caches.open(STORE)).match(e.request.url.split('?')[0], { ignoreSearch: true }) ?? fetch(e.request)
self.addEventListener('fetch', e => {
  const { method, url, mode, headers } = e.request
  if (method !== 'GET' || !url.startsWith(at) || headers.has('range')) return
  const path = decodeURIComponent(new URL(url).pathname.slice(new URL(at).pathname.length))
  if (mode === 'navigate' && (path === '' || path === 'index.html')) e.respondWith(page(e))
  else if (known.has(path) && !new URL(url).search) e.respondWith(file(e, known.get(path)))
  else if (lasting(path)) e.respondWith(leftover(e))
})

// The page asks for one file at a time, so that it can show real progress
self.addEventListener('message', e => {
  const { ask, path, build } = e.data ?? {}, f = known.get(path), answer = x => e.ports[0]?.postMessage(x)
  if (ask === 'list') e.waitUntil(Promise.all(FILES.map(async f => ({ path: f[0], size: f[1], stored: !!await stored(f) }))).then(answer))
  else if (ask === 'get' && f) e.waitUntil(get(f).then(why => answer({ why })))
  else if (ask === 'check' && f) e.waitUntil(check(f).then(async ok => { if (!ok) await (await caches.open(STORE)).delete(keyOf(f)); answer({ ok }) }))
  // The page is already from this build, so switching changes nothing under it
  else if (ask === 'same build' && build === BUILD) e.waitUntil(self.skipWaiting())
  // A new build is ready and this is the only tab, just opened: switch now
  else if (ask === 'take over') e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(c => { if (c.length <= 1) return self.skipWaiting() }))
})
