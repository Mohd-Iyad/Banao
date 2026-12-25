// Runs avr-gcc away from the page, so the page never freezes.
import { build, type Toolchain } from './build.ts'
import { FILES, type FromWorker, type ToWorker } from './files.ts'

const send = (m: FromWorker) => postMessage(m)
const got: Record<string, number> = {}, kept = new Map<string, ArrayBuffer>(), network = self.fetch.bind(self)
let base = '', tools: Toolchain | null = null, told = 0

const count = (name: string, bytes: number, finished = false) => {
  got[name] = finished ? FILES[name] : Math.min(FILES[name], (got[name] ?? 0) + bytes)
  const now = performance.now(); if (finished || now - told > 60) { told = now; send({ loaded: Object.values(got).reduce((a, b) => a + b, 0) }) }
}
/** The compiler's own downloads go through here, to count bytes and to keep the libraries ready */
self.fetch = async (input, init) => {
  const url = input instanceof Request ? input.url : String(input), name = url.startsWith(base) ? url.slice(base.length) : ''
  if (kept.has(name)) return new Response(kept.get(name))
  if (name.startsWith('libs/') && !(name in FILES)) return new Response('', { status: 404 })
  const r = await network(input, init); if (!(name in FILES) || !r.ok || !r.body) return r
  const counted = r.body.pipeThrough(new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({ transform(chunk, c) { count(name, chunk.length); c.enqueue(chunk) }, flush() { count(name, 0, true) } }))
  return new Response(counted, { headers: { 'Content-Type': name.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream' } })
}

async function load(from: string) {
  base = from
  const t = await import(/* @vite-ignore */ `${base}compiler.js`) as Toolchain
  const libraries = Object.keys(FILES).filter(f => f.endsWith('.uno.bin.gz')).map(async f => { const r = await fetch(base + f); if (!r.ok) throw new Error(`${f}: ${r.status}`); kept.set(f, await r.arrayBuffer()) })
  await Promise.all([t.preload(), ...libraries]); tools = t
}

self.onmessage = async (e: MessageEvent<ToWorker>) => {
  const m = e.data
  if ('load' in m) { try { await load(m.load); send({ ready: true }) } catch (x) { send({ failed: String(x) }) } return }
  try { send({ id: m.id, step: 'check' }); send({ id: m.id, result: await build(tools!, m.code, m.board, step => { if (step !== 'check') send({ id: m.id, step }) }, m.libs) }) } catch (x) { send({ id: m.id, crashed: String(x) }) }
}
