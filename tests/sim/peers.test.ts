// What the simulated ESP32 says over its Wi-Fi, in the plain language of the web and of MQTT
import { expect, test } from 'vitest'
import type { SocketSays } from '../../src/sim/socket'
import { createPeers, readWeb } from '../../src/sim/board/peers'
import type { BoardHost } from '../../src/sim/board/types'

const b = (t: string) => new TextEncoder().encode(t), t = (x: Uint8Array | null) => x && new TextDecoder().decode(x)
function make() { const net: string[] = [], talk: string[] = []; return { net, talk, p: createPeers({ onNet: (n: number, x: Uint8Array) => net.push(`${n} ${t(x)}`), onMessage: (x: Uint8Array) => talk.push(t(x)!) } as unknown as BoardHost) } }
const all = (p: ReturnType<typeof createPeers>, id: number) => { let s = ''; for (let x = p.read(id, 1000); x?.length; x = p.read(id, 1000)) s += t(x); return s }

test('a page that the board asks for arrives in pieces, and the answer goes back', () => {
  const { net, p } = make(), id = p.open(p.find('example.com'), 443); expect(p.state(id)).toBe(1)
  p.write(id, b('POST /a?b=1 HTTP/1.1\r\nHost: example.com\r\nX-One: 1\r\nContent-Length: 5\r\n\r\nhe')); expect(net).toEqual([]); p.write(id, b('llo'))
  expect(net).toEqual(['1 POST\nhttps://example.com/a?b=1\nX-One: 1\n\nhello']); expect(p.read(id, 100)).toBeNull()
  p.netIn(1, Uint8Array.from([200, 0, 0, 0, ...b('hi')])); expect(all(p, id)).toMatch(/^HTTP\/1\.1 200 OK\r\nContent-Length: 2\r\n[^]*\r\n\r\nhi$/)
})
test('a page that does not open ends without an answer', () => {
  const { p } = make(), id = p.open(p.find('x.org'), 80); p.write(id, b('GET / HTTP/1.1\r\n\r\n')); p.netIn(1, Uint8Array.from([0xff, 0xff, 0, 0])); expect(p.read(id, 10)).toHaveLength(0)
})
test('a visitor asks, and hears the answer of the board', () => {
  const { net, p } = make(); expect(p.visit()).toBe(0); p.netIn(2, b('\0\0' + '7\nPOST\n/go\na=5')); const v = p.visit(), id = v & 0xffff; expect(v >>> 16).toBe(80)
  expect(all(p, id)).toMatch(/^POST \/go HTTP\/1\.1\r\n[^]*Content-Length: 3\r\n\r\na=5$/)
  p.write(id, b('HTTP/1.1 303 See Other\r\nContent-Type: text/html; charset=utf-8\r\nLocation: /\r\nTransfer-Encoding: chunked\r\n\r\n2\r\nok\r\n0\r\n\r\n')); expect(net).toHaveLength(1); expect(net[0]).toMatch(/^2 7\n303\ntext\/html\n[^]*Location: \/\n[^]*\nok$/)
})

const said = (x: SocketSays) => x.data instanceof Uint8Array ? [...x.data] : x.name ? `${x.name}: ${x.data}` : x.data ?? x.is
function talk() { const heard: unknown[] = [], p = createPeers({ onSocket: (s: SocketSays) => heard.push(said(s)) } as unknown as BoardHost); return { heard, p } }
/** What the page said, without its mask */
const open = (f: Uint8Array) => { const n = f[1] & 127, from = n === 126 ? 4 : 2, m = f.subarray(from, from + 4); return { kind: f[0] & 15, masked: f[1] >> 7, text: t(f.slice(from + 4).map((x, i) => x ^ m[i & 3])) } }
test('a page opens a web socket, and both sides talk', () => {
  const { heard, p } = talk(); p.socket('open', 5, '/ws', 81); const v = p.visit(), id = v & 0xffff; expect(v >>> 16).toBe(81)
  expect(all(p, id)).toMatch(/^GET \/ws HTTP\/1\.1\r\nHost: 192\.168\.1\.50:81\r\n[^]*Upgrade: websocket\r\n[^]*Sec-WebSocket-Version: 13\r\n[^]*\r\n\r\n$/)
  p.socket('text', 5, 'too soon'); expect(p.read(id, 99)).toBeNull()
  p.write(id, b('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\n\r')); p.write(id, Uint8Array.from([10, 0x81, 2, 104])); expect(heard).toEqual(['open']); p.write(id, b('i')); expect(heard).toEqual(['open', 'hi'])
  p.write(id, Uint8Array.from([0x01, 1, 97, 0x80, 1, 98, 0x82, 2, 1, 255])); expect(heard.slice(2)).toEqual(['ab', [1, 255]])
  p.socket('text', 5, 'on'); expect(open(p.read(id, 999)!)).toEqual({ kind: 1, masked: 1, text: 'on' }); p.socket('text', 5, 'x'.repeat(300)); expect(open(p.read(id, 999)!).text).toHaveLength(300)
  p.write(id, Uint8Array.from([0x89, 1, 55])); expect(open(p.read(id, 99)!)).toEqual({ kind: 10, masked: 1, text: '7' })
  p.socket('close', 5); expect(open(p.read(id, 99)!).kind).toBe(8); expect(p.read(id, 99)).toHaveLength(0); expect(heard.at(-1)).toBe('close'); p.close(id); expect(heard.filter(x => x === 'close')).toHaveLength(1)
})
test('a web socket that the board does not want, and one when the board starts again', () => {
  const { heard, p } = talk(); p.socket('open', 1, '/no'); p.write(p.visit() & 0xffff, b('HTTP/1.1 404 Not Found\r\n\r\n')); expect(heard).toEqual(['close'])
  p.socket('open', 2, '/'); p.reset(); expect(heard).toEqual(['close', 'close'])
})
test('a stream of events, whole or in chunks', () => {
  const { heard, p } = talk(), go = (id: number, headers: string) => { p.socket('stream', id, '/events'); const v = p.visit() & 0xffff; expect(all(p, v)).toContain('Accept: text/event-stream'); p.write(v, b(`HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\n${headers}\r\n`)); return v }
  const a = go(1, ''); p.write(a, b('retry: 100\nid: 1\nevent: temp\nda')); p.write(a, b('ta: 21.5\n\ndata: one\ndata: two\n\n')); expect(heard).toEqual(['open', 'temp: 21.5', 'message: one\ntwo'])
  const c = go(2, 'Transfer-Encoding: chunked\r\n'); p.write(c, b('7\r\ndata: x\r\n2\r')); p.write(c, b('\n\n\n\r\n0\r\n\r\n')); expect(heard.slice(3)).toEqual(['open', 'message: x', 'close'])
})
test('a visitor on the own Wi-Fi of the board asks for its address there', () => { const { p } = make(); p.netIn(2, b('\0\0' + '7\nGET\n/\n')); expect(all(p, p.visit(1) & 0xffff)).toContain('Host: 192.168.4.1\r\n') })
test('a visitor can send JSON', () => { const { p } = make(); p.visitWith('8\nPOST\n/j\n{"on":true}', 'application/json'); expect(all(p, p.visit() & 0xffff)).toMatch(/Content-Type: application\/json\r\nContent-Length: 11\r\n\r\n\{"on":true\}$/) })
test('messages: join, listen, send, and one from somebody else', () => {
  const { talk, p } = make(), id = p.open(p.find('broker.org'), 1883)
  p.write(id, Uint8Array.from([0x10, 2, 0, 0])); expect([...p.read(id, 9)!]).toEqual([0x20, 2, 0, 0])
  p.write(id, Uint8Array.from([0x82, 6, 0, 9, 0, 1, 97, 0])); expect([...p.read(id, 9)!]).toEqual([0x90, 3, 0, 9, 0])
  p.write(id, Uint8Array.from([0x31, 5, 0, 1, 97, 104, 105])); expect(talk).toEqual(['C\nbroker.org', 'S\na', 'P\n1\na\nhi'])
  p.netIn(4, Uint8Array.from([1, 0, 97, 2, 0, 104, 105])); expect([...p.read(id, 99)!]).toEqual([0x30, 5, 0, 1, 97, 104, 105]); p.close(id); expect(talk.at(-1)).toBe('D')
})
test('half a header is not a request yet', () => { expect(readWeb(b('GET / HTTP/1.1\r\nHo'))).toBeNull(); expect(readWeb(b('GET / HTTP/1.1\r\n\r\n'))).toMatchObject({ whole: true }) })
