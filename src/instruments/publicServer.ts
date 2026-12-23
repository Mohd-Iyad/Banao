// Joins a public message server, only after somebody chose it. MQTT 3.1.1 over a WebSocket, just the parts that short messages need.
import { effect, signal } from '@preact/signals'
import { run, talks } from '../app/store'
import { sim } from '../sim/client'

/** Free servers that let web pages in, by the name that goes into setServer */
export const SERVERS: Record<string, string> = { 'broker.hivemq.com': 'wss://broker.hivemq.com:8884/mqtt', 'test.mosquitto.org': 'wss://test.mosquitto.org:8081/mqtt', 'broker.emqx.io': 'wss://broker.emqx.io:8084/mqtt' }
const words = (s: string) => { const b = new TextEncoder().encode(s).slice(0, 4000); return [b.length >> 8, b.length & 255, ...b] }
const packet = (type: number, body: number[]) => { const size: number[] = []; let n = body.length; do { size.push(n % 128 | (n > 127 ? 128 : 0)); n = n >> 7 } while (n); return Uint8Array.from([type, ...size, ...body]) }
export const hello = (id: string) => packet(0x10, [...words('MQTT'), 4, 2, 0, 60, ...words(id)])
export const listen = (topic: string) => packet(0x82, [0, 1, ...words(topic), 0])
export const quiet = (topic: string) => packet(0xa2, [0, 2, ...words(topic)])
export const say = (topic: string, text: string) => packet(0x30, [...words(topic), ...new TextEncoder().encode(text)])

/** Cuts what comes in into packets. Gives the rest back, for when more has come. */
export function read(b: Uint8Array): { found: { type: number; body: Uint8Array }[]; rest: Uint8Array } {
  const found: { type: number; body: Uint8Array }[] = []; let p = 0
  for (;;) {
    let at = p + 1, n = 0, by = 1; while (at < b.length && b[at] & 128) { n += (b[at++] & 127) * by; by *= 128 }
    if (at >= b.length) break; n += b[at++] * by; if (at + n > b.length) break
    found.push({ type: b[p], body: b.subarray(at, at + n) }); p = at + n
  }
  return { found, rest: b.slice(p) }
}
export const message = ({ type, body }: { type: number; body: Uint8Array }) => { const n = body[0] << 8 | body[1], d = new TextDecoder(); return { topic: d.decode(body.subarray(2, 2 + n)), text: d.decode(body.subarray(2 + n + (type & 6 ? 2 : 0))) } }

/** Off again each time Banao opens */
export const isPublic = signal(false)
export const link = signal<'off' | 'joining' | 'on' | 'unknown' | 'failed'>('off')
const wanted = new Set<string>(); let ws: WebSocket | null = null, server = '', seen = 0, beat = 0
/** A server sends our own messages back to us, but the board has already had them */
let mine: { key: string; at: number }[] = [], lately: number[] = []
const MOST_A_SECOND = 5
const close = (now: typeof link.value = 'off') => { clearInterval(beat); const w = ws; ws = null; w?.close(); link.value = now }
const put = (b: Uint8Array) => { if (link.peek() === 'on') ws?.send(b as Uint8Array<ArrayBuffer>) }

function join() {
  close(); const url = SERVERS[server.toLowerCase()]; if (!url) { link.value = 'unknown'; return }
  link.value = 'joining'; let left = new Uint8Array(); const w = ws = new WebSocket(url, 'mqtt'); w.binaryType = 'arraybuffer'
  w.onopen = () => w.send(hello(`web-${Math.random().toString(36).slice(2, 12)}`) as Uint8Array<ArrayBuffer>)
  w.onclose = w.onerror = () => { if (ws === w) close('failed') }
  w.onmessage = e => {
    if (ws !== w) return
    const all = new Uint8Array(left.length + (e.data as ArrayBuffer).byteLength); all.set(left); all.set(new Uint8Array(e.data as ArrayBuffer), left.length)
    const { found, rest } = read(all); left = rest as Uint8Array<ArrayBuffer>
    for (const p of found) {
      if (p.type >> 4 === 2) { if (p.body[1]) return close('failed'); link.value = 'on'; wanted.forEach(t => put(listen(t))); beat = window.setInterval(() => put(Uint8Array.of(0xc0, 0)), 30_000) }
      if (p.type >> 4 !== 3) continue
      const { topic, text } = message(p), key = `${topic}\n${text}`, now = Date.now(); mine = mine.filter(m => now - m.at < 5000)
      const own = mine.findIndex(m => m.key === key); if (own >= 0) mine.splice(own, 1); else if (text.length < 4000) sim.message(topic, text, 'other')
    }
  }
}
effect(() => { if (run.value !== 'running') { wanted.clear(); server = ''; if (link.peek() !== 'off') close() } })
effect(() => { if (!isPublic.value) close(); else if (server) join() })
effect(() => {
  for (const t of talks.value) {
    if (t.n <= seen) continue; seen = t.n
    if (t.do === 'join') { wanted.clear(); server = t.text; if (isPublic.peek()) join() }
    else if (t.do === 'leave') { server = ''; wanted.clear(); if (isPublic.peek()) close() }
    else if (t.do === 'listen') { wanted.add(t.topic); put(listen(t.topic)) }
    else if (t.do === 'quiet') { wanted.delete(t.topic); put(quiet(t.topic)) }
    else if (t.by !== 'other' && link.peek() === 'on') {
      const now = Date.now(); lately = lately.filter(x => now - x < 1000); if (lately.length >= MOST_A_SECOND) continue
      lately.push(now); mine.push({ key: `${t.topic}\n${t.text}`, at: now }); put(say(t.topic, t.text))
    }
  }
})
