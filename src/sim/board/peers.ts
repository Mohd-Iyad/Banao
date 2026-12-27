// Whom the simulated ESP32 talks to over its Wi-Fi. Nothing leaves the page from here: this file reads the plain web and message (MQTT) language
// of the board, and hands it on in the short form that src/sim/net.ts and src/sim/mqtt.ts know.
import { type Line, type SocketDo, createLine, greeting } from '../socket'
import type { BoardHost, Pipe } from './types'

/** Where the board is on the practice Wi-Fi, and on a Wi-Fi that it makes itself */
export const homeOf = (nth = 0) => `192.168.1.${50 + nth}`, HOME = homeOf(), OWN_HOME = '192.168.4.1'
const MESSAGES = 1883, WEB = 80, SAFE_WEB = 443, MOST_VISITS = 8
/** Things that every browser or library adds by itself */
const OWN = /^(host|user-agent|connection|accept-encoding|content-length)$/i
interface Peer { kind: 'page' | 'messages' | 'visit' | 'line' | 'board'; to: string; port: number; heard: Uint8Array; say: Uint8Array[]; done: boolean; /** Number of the visit */ who?: string; /** What a visitor says first, which has the address of the board in it */ first?(host: string): Uint8Array[]; line?: Line; /** Another board, and if it took the connection */ pipe?: Pipe | null; open?: boolean }

const enc = new TextEncoder(), text = (b: Uint8Array) => new TextDecoder().decode(b), join = (a: Uint8Array, b: Uint8Array) => { const all = new Uint8Array(a.length + b.length); all.set(a); all.set(b, a.length); return all }
const NONE = new Uint8Array()
interface Web { first: string; headers: [string, string][]; body: Uint8Array; whole: boolean }
/** A request or an answer, as far as it has arrived. Null while its first lines are not complete. */
export function readWeb(b: Uint8Array): Web | null {
  const all = new TextDecoder('latin1').decode(b), cut = all.indexOf('\r\n\r\n'); if (cut < 0) return null
  const [first, ...lines] = text(b.subarray(0, cut)).split('\r\n'), headers = lines.map((l): [string, string] => { const i = l.indexOf(':'); return [l.slice(0, i).trim(), l.slice(i + 1).trim()] }), of = (n: string) => headers.find(([x]) => x.toLowerCase() === n)?.[1]
  let body = b.subarray(cut + 4)
  if (/chunked/i.test(of('transfer-encoding') ?? '')) {
    let out: Uint8Array = NONE
    for (let at = cut + 4; ;) { const end = all.indexOf('\r\n', at), n = parseInt(all.slice(at, end), 16); if (end < 0 || end + 2 + n > b.length) return { first, headers, body: out, whole: false }; if (!n) return { first, headers, body: out, whole: true }; out = join(out, b.subarray(end + 2, end + 2 + n)); at = end + 4 + n }
  }
  const n = of('content-length'); if (n !== undefined) body = body.subarray(0, +n)
  return { first, headers, body, whole: n !== undefined ? body.length >= +n : !/^HTTP/.test(first) }
}

const packet = (kind: number, ...body: (number[] | Uint8Array)[]) => {
  const all = body.flatMap(b => [...b]), size: number[] = []; let n = all.length
  do { size.push(n % 128 | (n > 127 ? 128 : 0)); n = Math.floor(n / 128) } while (n)
  return Uint8Array.from([kind, ...size, ...all])
}
const word = (b: Uint8Array) => [b.length >> 8, b.length & 255, ...b]

export function createPeers(host: BoardHost) {
  const all = new Map<number, Peer>(), names = new Map<string, number>(), visits: number[] = [], lines = new Map<number, number>(); let last = 0
  const add = (p: Omit<Peer, 'heard' | 'say' | 'done'>) => { last = last % 65_535 + 1; all.set(last, { ...p, heard: NONE, say: [], done: false }); return last }
  /** The page that the board waits for: only the newest, like the page itself does */
  let waiting: Peer | null = null

  function page(p: Peer) {
    const q = readWeb(p.heard); if (!q?.whole) return
    p.heard = NONE; const [method, path] = q.first.split(' '), safe = p.port === SAFE_WEB, port = p.port === WEB || safe ? '' : `:${p.port}`
    if (waiting) waiting.done = true; waiting = p
    host.onNet?.(1, enc.encode(`${method}\n${safe ? 'https' : 'http'}://${p.to}${port}${path}\n${q.headers.filter(([n]) => !OWN.test(n)).map(([n, v]) => `${n}: ${v}\n`).join('')}\n${text(q.body)}`))
  }
  function answered(p: Peer) {
    const a = readWeb(p.heard); if (!a || p.who === undefined || !(a.whole || p.done)) return
    const type = a.headers.find(([n]) => /^content-type$/i.test(n))?.[1].split(';')[0] || 'text/plain'
    host.onNet?.(2, enc.encode(`${p.who}\n${a.first.split(' ')[1]}\n${type}\n${a.headers.filter(([n]) => !OWN.test(n) && !/^content-type$/i.test(n)).map(([n, v]) => `${n}: ${v}\n`).join('')}\n${text(a.body)}`)); p.who = undefined
  }
  function messages(p: Peer) {
    for (;;) {
      const b = p.heard; let size = 0, at = 1; for (let by = 1; ; by *= 128) { if (at >= b.length) return; size += (b[at] & 127) * by; if (!(b[at++] & 128)) break }
      if (at + size > b.length) return
      const kind = b[0] >> 4, body = b.subarray(at, at + size); p.heard = b.slice(at + size)
      const tell = (...lines: string[]) => host.onMessage?.(enc.encode(lines.join('\n'))), part = (from: number) => { const n = body[from] << 8 | body[from + 1]; return { is: text(body.subarray(from + 2, from + 2 + n)), next: from + 2 + n } }
      if (kind === 1) { p.say.push(packet(0x20, [0, 0])); tell('C', p.to) }
      else if (kind === 3) { const { is, next } = part(0), sure = b[0] >> 1 & 3, from = sure ? next + 2 : next; if (sure) p.say.push(packet(0x40, body.subarray(next, from))); tell('P', b[0] & 1 ? '1' : '0', is, text(body.subarray(from))) }
      else if (kind === 8) { const topics: string[] = []; for (let i = 2; i < body.length;) { const t = part(i); topics.push(t.is); i = t.next + 1 } p.say.push(packet(0x90, body.subarray(0, 2), topics.map(() => 0))); for (const t of topics) tell('S', t) }
      else if (kind === 10) { p.say.push(packet(0xb0, body.subarray(0, 2))); for (let i = 2; i < body.length;) { const t = part(i); tell('U', t.is); i = t.next } }
      else if (kind === 12) p.say.push(packet(0xd0))
      else if (kind === 14) { tell('D'); p.done = true }
    }
  }

  /** Somebody opens a page of the board: the number of the visit, how, the path and what they send, on lines of their own */
  function visitWith(words: string, type = 'application/x-www-form-urlencoded') {
    const [who, method, path, ...rest] = words.split('\n'), body = enc.encode(rest.join('\n')), post = method === 'GET' ? '' : `Content-Type: ${type}\r\nContent-Length: ${body.length}\r\n`
    if (visits.length < MOST_VISITS) visits.push(add({ kind: 'visit', to: '', port: WEB, who, first: host => [enc.encode(`${method} ${path || '/'} HTTP/1.1\r\nHost: ${host}\r\nConnection: close\r\n${post}\r\n`), ...(post && body.length ? [body] : [])] }))
  }
  /** This end of a connection to another board */
  const ear = (p: Peer): Pipe => ({ open() { p.open = true }, hear(b) { p.say.push(b) }, end() { p.done = true } })
  return {
    visitWith,
    called(port: number, from: Pipe, who: string): Pipe | null {
      if (visits.length >= MOST_VISITS) { from.end(); return null }
      const id = add({ kind: 'board', to: who, port, pipe: from }); visits.push(id); return ear(all.get(id)!)
    },
    /** The address of the board behind this visit. 0: a person. */
    from(id: number) { const p = all.get(id); return p?.kind === 'board' ? p.to.split('.').reduce((a, x) => a * 256 + +x, 0) : 0 },
    reset() { for (const p of all.values()) { p.line?.end(); p.pipe?.end() } lines.clear(); all.clear(); visits.length = 0; waiting = null },
    /** An address for a name. The addresses are ours: 198.18.x.x belongs to nobody. */
    find(name: string) { let ip = names.get(name); if (!ip) names.set(name, ip = 0xc6120001 + names.size); return ip >>> 0 },
    open(ip: number, port: number) { const a = ip >>> 0, to = [...names].find(([, x]) => x >>> 0 === a)?.[0] ?? [24, 16, 8, 0].map(s => a >>> s & 255).join('.'); 
      const id = add({ kind: port === MESSAGES ? 'messages' : 'page', to, port }), p = all.get(id)!, pipe = host.onReach?.(to, port, ear(p)); if (pipe) { p.kind = 'board'; p.pipe = pipe }
      return id
    },
    state(id: number) { const p = all.get(id); if (p?.kind === 'board') return p.open ? 1 : p.done ? 2 : 0; return p && (p.kind === 'messages' ? host.onMessage : host.onNet) ? 1 : 2 },
    /** Null: nothing yet. Empty: it has ended. */
    read(id: number, most: number): Uint8Array | null {
      const p = all.get(id); if (!p) return NONE; if (p.pipe && !p.open) { p.open = true; p.pipe.open() } const b = p.say[0]; if (!b) return p.done ? NONE : null
      if (b.length <= most) p.say.shift(); else p.say[0] = b.subarray(most); return b.subarray(0, most)
    },
    write(id: number, b: Uint8Array) { const p = all.get(id); if (!p) return; if (p.pipe) return p.pipe.hear(b); p.heard = join(p.heard, b); if (p.kind === 'page') page(p); else if (p.kind === 'messages') messages(p); else if (p.line) { p.heard = NONE; p.line.hear(b) } else answered(p) },
    /** The board has said everything */
    end(id: number) { const p = all.get(id); if (p?.pipe) p.pipe.end(); else if (p) { p.done = true; if (p.kind === 'visit') answered(p); p.line?.end() } },
    close(id: number) { const p = all.get(id); if (!p) return; if (p.kind === 'messages' && !p.done) host.onMessage?.(enc.encode('D')); if (waiting === p) waiting = null; p.line?.end(); p.pipe?.end(); all.delete(id) },
    /** `own`: over the board's own Wi-Fi */
    visit(own = 0) {
      // Another board comes over the practice Wi-Fi
      const i = visits.findIndex(x => !own || all.get(x)?.kind !== 'board'), id = i < 0 ? 0 : visits.splice(i, 1)[0], p = id && all.get(id); if (!p) return 0
      if (p.first) p.say.unshift(...p.first(own ? OWN_HOME : homeOf(host.nth))); return (p.port << 16 | id) >>> 0
    },
    /** A page of the board keeps a line open: a WebSocket or a stream of events. `text`: the path, or what the page says. */
    socket(what: SocketDo, who: number, text: string | Uint8Array = '', port = WEB) {
      if (what === 'open' || what === 'stream') {
        const stream = what === 'stream', id = add({ kind: 'line', to: '', port, first: host => [greeting(stream, host, port, String(text))] }), p = all.get(id)!
        p.line = createLine(who, stream, b => { p.say.push(b) }, says => { if (says.is === 'close') { p.done = true; lines.delete(who) } host.onSocket?.(says) })
        lines.set(who, id); if (visits.length >= MOST_VISITS) p.line.end(); else visits.push(id)
      } else { const line = all.get(lines.get(who) ?? 0)?.line; if (what === 'close') line?.shut(); else line?.send(text) }
    },
    /** The same three things as for the stand-in chip */
    netIn(what: 1 | 2 | 4, b: Uint8Array) {
      if (what === 1) {
        const code = b[0] | b[1] << 8, p = waiting; waiting = null; if (!p) return
        if (code < 1000) { const body = b.slice(4); p.say.push(enc.encode(`HTTP/1.1 ${code} OK\r\nContent-Length: ${body.length}\r\nConnection: close\r\n\r\n`)); if (body.length) p.say.push(body) } p.done = true
      } else if (what === 2) {
        visitWith(text(b.subarray(2)))
      } else { const n = b[0] | b[1] << 8, m = packet(0x30, word(b.subarray(2, 2 + n)), b.subarray(4 + n)); for (const p of all.values()) if (p.kind === 'messages') p.say.push(m) }
    },
  }
}
