// Working without internet. The files are kept by public/sw.js; this asks it to fetch and check them.
import { compiler, saved } from '../app/store'

interface Listed { path: string; size: number; stored: boolean }
export interface Progress { doing: 'getting' | 'checking'; done: number; total: number }
export interface Missing { what: string; files: string[]; why: string }
export type Prepared = { ok: true; files: number; bytes: number; kept: boolean } | { ok: false; why?: string; missing: Missing[] }

const wait = (ms: number) => new Promise<null>(done => setTimeout(done, ms, null))
function ask<T>(worker: ServiceWorker, message: object): Promise<T | null> {
  const { port1, port2 } = new MessageChannel()
  const answer = new Promise<T>(done => { port1.onmessage = e => done(e.data as T) })
  worker.postMessage(message, [port2])
  return Promise.race([answer, wait(120_000)]).finally(() => port1.close())
}

const GROUPS: [RegExp, string][] = [[/^compiler\//, 'The compiler, which turns code into a program'], [/^programs\//, 'The ready-made lesson programs'], [/^models\/|\.glb$/, 'The 3D parts'], [/^assets\/|^index\.html$/, 'Banao itself']]
export function grouped(bad: { path: string; why: string }[]): Missing[] {
  const out = new Map<string, Missing>()
  for (const { path, why } of bad) {
    const what = GROUPS.find(([r]) => r.test(path))?.[1] ?? 'Pictures and other small files', key = what + why, g = out.get(key) ?? { what, why, files: [] }
    g.files.push(path); out.set(key, g)
  }
  return [...out.values()]
}

/** Does `work` for every file, a few at the same time */
async function each(files: Listed[], work: (f: Listed) => Promise<void>) {
  const left = [...files]
  await Promise.all(Array.from({ length: 3 }, async () => { for (let f; (f = left.shift());) await work(f) }))
}

/** Downloads everything, then reads back what is really stored */
export async function prepare(tell: (p: Progress) => void): Promise<Prepared> {
  const none = (why: string): Prepared => ({ ok: false, why, missing: [] })
  if (!import.meta.env.PROD) return none('This is a copy for building Banao. Files are only kept on the finished site.')
  if (!('serviceWorker' in navigator)) return none(isSecureContext ? 'This browser cannot keep files. Use a normal window, not a private one, in Chrome, Edge or Firefox.' : 'Files can only be kept when the address starts with https. Ask for that address.')
  let kept = false
  try { kept = await navigator.storage.persisted() || await navigator.storage.persist() } catch { /* older browser: files are kept, but not promised */ }
  let reg: ServiceWorkerRegistration | null = null
  try { await register(); reg = await Promise.race([navigator.serviceWorker.ready, wait(90_000)]) } catch { /* said below */ }
  if (reg) await newest(reg)
  if (reg?.waiting) return none('There is a newer Banao. Close every Banao tab, open it again, and press the button once more.')
  const worker = reg?.active, files = worker && await ask<Listed[]>(worker, { ask: 'list' })
  if (!worker || !files) return none('The files could not be downloaded. Check the internet connection.')

  const total = files.reduce((n, f) => n + f.size, 0), why = new Map<string, string>()
  let got = files.filter(f => f.stored).reduce((n, f) => n + f.size, 0), seen = 0
  tell({ doing: 'getting', done: got, total })
  await each(files.filter(f => !f.stored), async f => {
    const r = await ask<{ why: string | null }>(worker, { ask: 'get', path: f.path })
    if (!r || r.why) why.set(f.path, r?.why ?? 'It took too long.')
    tell({ doing: 'getting', done: got += f.size, total })
  })
  const bad: { path: string; why: string }[] = []
  await each(files, async f => {
    if (!(await ask<{ ok: boolean }>(worker, { ask: 'check', path: f.path }))?.ok) bad.push({ path: f.path, why: why.get(f.path) ?? 'The browser did not keep it.' })
    tell({ doing: 'checking', done: seen += f.size, total })
  })
  return bad.length ? { ok: false, missing: grouped(bad) } : { ok: true, files: files.length, bytes: total, kept }
}

/** Looks for a newer build and waits until it is downloaded */
async function newest(reg: ServiceWorkerRegistration) {
  try { await reg.update() } catch { return } // no internet: what is here may still be complete
  const w = reg.installing; if (!w) return
  await Promise.race([wait(120_000), new Promise<void>(done => { const look = () => { if (w.state !== 'installing') done() }; w.addEventListener('statechange', look); look() })])
}
const register = () => navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })

/** A new build was downloaded earlier. Use it now, while nobody has started yet. */
async function switchBuild(reg: ServiceWorkerRegistration) {
  if (!reg.waiting || !navigator.serviceWorker.controller) return
  const start = performance.now()
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (performance.now() - start < 3000 && saved.value === 'new') location.reload() }, { once: true })
  reg.waiting.postMessage({ ask: 'take over' })
}

/** This page may come from a newer build than the worker that runs. When that build's own worker is ready, it can start. */
function followPage(reg: ServiceWorkerRegistration) {
  const build = document.querySelector<HTMLMetaElement>('meta[name=banao-build]')?.content, tell = () => reg.waiting?.postMessage({ ask: 'same build', build })
  const watch = () => reg.installing?.addEventListener('statechange', tell)
  reg.addEventListener('updatefound', watch); watch(); tell()
}

let started = false
/** Call once when the page starts. Only does something on the finished site. */
export async function startOffline() {
  if (started || !import.meta.env.PROD || !('serviceWorker' in navigator)) return
  started = true
  try {
    const before = await navigator.serviceWorker.getRegistration(); if (before) { followPage(before); await switchBuild(before) }
    if (document.readyState !== 'complete') await new Promise(done => addEventListener('load', done, { once: true }))
    await register()
    const worker = (await navigator.serviceWorker.ready).active; if (!worker) return
    // Let the page's own download of the compiler finish first: then these come from the browser's cache
    for (let i = 0; i < 60 && (compiler.value.phase === 'idle' || compiler.value.phase === 'loading'); i++) await wait(1000)
    for (const f of await ask<Listed[]>(worker, { ask: 'list' }) ?? []) if (!f.stored) await ask(worker, { ask: 'get', path: f.path })
  } catch { /* without this Banao still works, with internet */ }
}
