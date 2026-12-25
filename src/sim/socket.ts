// What a page of the board keeps open: a WebSocket, or a stream of events (EventSource). This is the page's side, in the language of RFC 6455 and of text/event-stream.

export type SocketDo = 'open' | 'stream' | 'text' | 'close'
export interface SocketSays { id: number; is: 'open' | 'text' | 'close'; /** Of an event in a stream */ name?: string; data?: string | Uint8Array }

const TEXT = 1, BYTES = 2, CLOSE = 8, PING = 9, PONG = 10, LAST = 128, MASKED = 128
/** Longest message that a board can send */
const MOST = 200_000
/** The page has nothing to hide from the simulated board, but the rules ask for a mask */
const MASK = [7, 77, 177, 27]
const enc = new TextEncoder(), dec = new TextDecoder()
const join = (a: Uint8Array, b: Uint8Array) => { const all = new Uint8Array(a.length + b.length); all.set(a); all.set(b, a.length); return all }

export const frame = (kind: number, body: Uint8Array) => {
  const n = body.length, size = n < 126 ? [n] : n < 65_536 ? [126, n >> 8, n & 255] : [127, 0, 0, 0, 0, n >>> 24, n >> 16 & 255, n >> 8 & 255, n & 255]
  return Uint8Array.from([LAST | kind, MASKED | size[0], ...size.slice(1), ...MASK, ...body.map((x, i) => x ^ MASK[i & 3])])
}
/** The first words to the board */
export const greeting = (stream: boolean, host: string, port: number, path: string) => enc.encode(`GET ${path || '/'} HTTP/1.1\r\nHost: ${host}${port === 80 ? '' : `:${port}`}\r\n${stream
  ? 'Accept: text/event-stream\r\nCache-Control: no-cache\r\nConnection: keep-alive' : `Connection: Upgrade\r\nUpgrade: websocket\r\nOrigin: http://${host}\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: QmFuYW8gd2ViIHBhZ2UhIQ==`}\r\n\r\n`)

export function createLine(id: number, stream: boolean, say: (b: Uint8Array) => void, tell: (s: SocketSays) => void) {
  let heard: Uint8Array = new Uint8Array(), open = false, over = false, chunked = false, words = '', kind = 0, parts: Uint8Array = new Uint8Array()
  const end = () => { if (!over) { over = true; tell({ id, is: 'close' }) } }
  function frames() {
    while (!over && heard.length > 1) {
      const code = heard[0] & 15, short = heard[1] & 127, from = short < 126 ? 2 : short === 126 ? 4 : 10; if (heard.length < from) return
      const n = short < 126 ? short : heard.subarray(2, from).reduce((a, x) => a * 256 + x, 0); if (n > MOST) return end()
      if (heard.length < from + n) return
      const body = heard.slice(from, from + n), last = heard[0] & LAST; heard = heard.slice(from + n)
      if (code === CLOSE) { say(frame(CLOSE, body)); return end() }
      if (code === PING) { say(frame(PONG, body)); continue }
      if (code === PONG) continue
      if (code) { kind = code; parts = body } else parts = join(parts, body)
      if (parts.length > MOST) return end()
      if (last) tell({ id, is: 'text', data: kind === BYTES ? parts : dec.decode(parts) })
    }
  }
  function events() {
    let b = heard, last = false; heard = new Uint8Array()
    if (chunked) {
      const all = new TextDecoder('latin1').decode(b); let at = 0, out: Uint8Array = new Uint8Array()
      for (;;) { const cut = all.indexOf('\r\n', at), n = parseInt(all.slice(at, cut), 16); if (cut < 0 || cut + 4 + n > b.length) break; if (!n) { last = true; break } out = join(out, b.subarray(cut + 2, cut + 2 + n)); at = cut + 4 + n }
      heard = b.slice(at); b = out
    }
    words = (words + dec.decode(b, { stream: true })).slice(-MOST)
    for (let cut: RegExpExecArray | null; (cut = /\r\n\r\n|\n\n|\r\r/.exec(words));) {
      const lines = words.slice(0, cut.index).split(/\r\n?|\n/).map(l => /^([^:]*):? ?(.*)$/.exec(l)!), of = (n: string) => lines.filter(l => l[1] === n).map(l => l[2]), data = of('data'); words = words.slice(cut.index + cut[0].length)
      if (data.length) tell({ id, is: 'text', name: of('event').at(-1) || 'message', data: data.join('\n') })
    }
    if (last) end()
  }
  return {
    hear(b: Uint8Array) {
      if (over) return; heard = join(heard, b)
      if (!open) {
        const all = new TextDecoder('latin1').decode(heard), cut = all.indexOf('\r\n\r\n'); if (cut < 0) return
        if (!(stream ? /^HTTP\/1\.\d 200/ : /^HTTP\/1\.\d 101/).test(all)) return end()
        open = true; chunked = /^transfer-encoding:\s*chunked/im.test(all.slice(0, cut)); heard = heard.slice(cut + 4); tell({ id, is: 'open' })
      }
      if (stream) events(); else frames()
    },
    send(data: string | Uint8Array) { if (open && !over && !stream) say(typeof data === 'string' ? frame(TEXT, enc.encode(data)) : frame(BYTES, data)) },
    shut() { if (open && !over && !stream) say(frame(CLOSE, Uint8Array.from([3, 232]))); end() },
    end,
    get over() { return over },
  }
}
export type Line = ReturnType<typeof createLine>
