// The ESP8266 itself: a simulated chip (esp8266-emulator, src/app/credits.ts) that runs the program the Arduino IDE would put on a real board.
// Two WebAssembly files: the chip, and its practice Wi-Fi. This file joins them, and joins the pins to the circuit.
import { lineAt } from '../../compiler/elf'
import type { Chip8266Files, Program } from '../../compiler/types'
import type { Esp32 } from './esp32'
import type { Ask } from './answer'
import { createPeers } from './peers'
import { ESP8266_GPIO, espPin } from './specs'
import type { BoardHost, PinDrive } from './types'

/** The circuit counts in the clock of an Uno. This chip counts in ticks of 160 MHz. */
const HZ = 16_000_000, FAST = 10, PINS = 17
const DRIVES: PinDrive[] = [{ mode: 'output', high: false }, { mode: 'output', high: true }, { mode: 'input', high: false }, { mode: 'pullup', high: true }]
const OUTPUT = 1, A0 = 17
/** Of the functions in CALLS_8266 (elf.ts) */
const SETUP = 0, PIN_MODE = 2, MEASURE = 3
/** Longest start of the chip, in ticks: 3 seconds */
const LONGEST_START = 480e6
/** In a crash report: the memory was full */
const FULL = /last failed alloc call|Stack overflow|Stack smashing/i
/** The chip asks for a few places that it does not have, and goes on without them */
const HARMLESS = /romfunc/

interface Chip extends WebAssembly.Exports {
  memory: WebAssembly.Memory; _initialize(): void; alloc(n: number): number; release(at: number, n: number): void; levels_at(): number; watch(low: number, high: number): void; stop(): void
  create(at: number, n: number): number; places_at(at: number, calls: number, lines: number, ranges: number): void; boot(): void; reset(): void; run_until(tick: number): number; cycles(): number; pc(core: number): number
  sketch_pc(): number; step_line(on: number): void; is_stepping(): number; line_at(): number; wire(): number; twi_listens(address: number): number; twi_hear(what: number, value: number): number; serial_in(port: number, at: number, n: number): void; packet_in(at: number, n: number, own: number): void; air(at: number, n: number): void; answers(at: number): number; nth(n: number): void
}
interface Net extends WebAssembly.Exports { memory: WebAssembly.Memory; alloc(n: number): number; release(at: number, n: number): void; create(seconds: number, nth: number): number; packet(n: number, at: number, length: number, us: number, own: number): void; poll(n: number, us: number): void; reset(n: number): void }

/** `clock`: seconds since 1970, for programs that ask the internet for the time */
export function createEsp8266(files: Chip8266Files, { bytes: app, map }: NonNullable<Program['app']>, host: BoardHost, clock: number, onLine?: (line: number) => void): Esp32 {
  const ids = Object.keys(ESP8266_GPIO), names = new Map(ids.map(id => [ESP8266_GPIO[id], id])), levels = new Map<number, number>(), drives = new Map<number, number>(), { lines } = map, peers = createPeers(host)
  let w!: Chip, net!: Net, air = 0, on = false, from = 0, hidden = false, booting = true, line = '', base = 0, watched = 0
  const cycle = (tick: number) => Math.max(0, Math.floor((tick - base) / FAST)), now = () => cycle(w.cycles())
  const bytes = (m: { memory: WebAssembly.Memory }, at: number, n: number) => new Uint8Array(m.memory.buffer, at, n), words = (m: { memory: WebAssembly.Memory }, at: number, n: number) => new TextDecoder().decode(bytes(m, at, n))
  const give = <T>(b: Uint8Array, use: (at: number, n: number) => T): T => { const at = w.alloc(b.length); bytes(w, at, b.length).set(b); try { return use(at, b.length) } finally { w.release(at, b.length) } }
  const tcp = {
    host_tcp_open: peers.open, host_tcp_state: peers.state,
    host_tcp_read(id: number, at: number, n: number) { const b = peers.read(id, n); if (!b) return -1; bytes(net, at, b.length).set(b); return b.length },
    host_tcp_write(id: number, at: number, n: number) { peers.write(id, bytes(net, at, n).slice()); return n },
    host_tcp_end: peers.end, host_tcp_close: peers.close, host_name: (at: number, n: number) => peers.find(words(net, at, n)), host_visit: peers.visit, host_from: peers.from,
    host_packet_in(at: number, n: number, own: number) { give(bytes(net, at, n).slice(), (to, n) => w.packet_in(to, n, own)) },
  }
  const env = {
    host_log(at: number, n: number) { const t = words(w, at, n); if (t.startsWith('memory:')) host.onFull?.(); else if (!HARMLESS.test(t)) console.warn('ESP8266:', t) },
    host_reset() { booting = true; line = ''; peers.reset(); refuse(); if (net) net.reset(air) },
    host_call(which: number, a: number, b: number, from: number) {
      if (from) onLine?.(lineAt(lines, from))
      // A part made above setup() may use its pins there already. The core itself only makes them inputs.
      if (which === SETUP) booting = false
      if (hidden && (which === SETUP || which === PIN_MODE && b === OUTPUT)) { hidden = booting = false; w.stop() }
      const id = names.get(a); if (id === undefined) return
      if (which === PIN_MODE && b === OUTPUT && !espPin('esp8266', a).output) host.onCannot?.(id, 'output')
      else if (which === MEASURE && a !== A0) host.onCannot?.(id, 'analog')
    },
    host_pin(pin: number, drive: number, tick: number) { const id = names.get(pin); if (id === undefined) return; if (hidden) drives.set(pin, drive); else host.onPin(id, DRIVES[drive], cycle(tick)) },
    host_volts: () => host.readVolts('A0', now()),
    host_serial(byte: number, tick: number) {
      if (booting) return
      if (byte === 10) { if (FULL.test(line)) host.onFull?.(); line = '' } else if (line.length < 200) line += String.fromCharCode(byte)
      host.onSerial(byte, cycle(tick))
    },
    host_i2c_open: (_: number, address: number, read: number) => +(host.bus?.open(address, !read) ?? false),
    host_i2c_write(byte: number) { host.bus?.write(byte); return 1 },
    host_i2c_read: () => host.bus?.read() ?? 255, host_i2c_stop() { host.bus?.end?.() }, host_i2c_done() { hearAll() },
    host_packet(at: number, n: number, tick: number, own: number) { const b = bytes(w, at, n).slice(), to = net.alloc(n); bytes(net, to, n).set(b); net.packet(air, to, n, tick / 160, own); net.release(to, n) },
    host_air(at: number, n: number, tick: number) { return +(host.onAir?.(bytes(w, at, n).slice(), cycle(tick)) ?? false) },
    host_packets(tick: number) { net.poll(air, tick / 160) },
  }
  /** What another board says on the two-wire bus, one thing after the other. The chip says when its program is ready for the next. */
  const asks: Ask[] = []
  const refuse = () => { for (const a of asks.splice(0)) if (a.do === 'give') a.reply(0xff); else if (a.do !== 'end') a.reply(false) }
  function hearAll() {
    while (asks.length) {
      const a = asks[0], yes = a.do !== 'call' || w.twi_listens(a.address) > 0, r = !yes ? 0 : w.twi_hear(a.do === 'call' ? +!a.write : a.do === 'byte' ? 2 : a.do === 'give' ? 3 : 4, a.do === 'byte' ? a.value : 0)
      if (r < 0) return; asks.shift(); if (a.do === 'give') a.reply(r); else if (a.do !== 'end') a.reply(yes && r > 0)
    }
  }
  function put(pin: number, level: number) { const at = w.levels_at(), l = bytes(w, at, PINS + 1); l[pin] = level; l[PINS] = 1 }
  /** A real chip needs a while before setup(). That time does not count, so a program begins at once, as on the other boards. */
  function start(how: () => void) {
    const from = w.cycles(); hidden = true; drives.clear(); how(); while (hidden && w.cycles() < from + LONGEST_START) w.run_until(from + LONGEST_START)
    hidden = booting = false; base += w.cycles() - from; for (const id of ids) host.onPin(id, DRIVES[drives.get(ESP8266_GPIO[id]) ?? 2], now())
  }

  return {
    hz: HZ, pins: ids,
    get cycle() { return on ? now() : 0 },
    get pc() { return w.pc(0) },
    get wire(): [string, string] { const both = w.wire(); return [names.get(both >> 8) ?? '', names.get(both & 255) ?? ''] },
    line() { const at = on && w.sketch_pc(); return at ? lineAt(lines, at) : 0 },
    toLine(end) {
      const was = from, c = Math.ceil(end)
      while (now() < c) {
        w.step_line(1); w.run_until(c * FAST + base); if (w.is_stepping()) { w.step_line(0); break }
        const at = w.line_at(), line = lineAt(lines, at); if (line !== lineAt(lines, was) || at === was) { from = at; return line }
      }
      return 0
    },
    load() {
      net = new WebAssembly.Instance(files.net, { env: tcp }).exports as Net; air = net.create(clock, host.nth ?? 0)
      w = new WebAssembly.Instance(files.chip, { env, wasi_snapshot_preview1: { proc_exit() { throw new Error('the simulated ESP8266 stopped') }, fd_write: () => 0, fd_close: () => 0, fd_seek: () => 0 } }).exports as Chip; w._initialize(); w.nth(host.nth ?? 0)
      if (!give(app, (at, n) => w.create(at, n))) throw new Error('no room for the simulated ESP8266')
      const starts = lines.filter(([, line]) => line).map(([at]) => at), ranges = lines.filter(([, line], i) => !line !== !(lines[i - 1]?.[1] ?? 0)).map(([at]) => at)
      give(new Uint8Array(Uint32Array.from([...map.calls, ...starts, ...ranges]).buffer), at => w.places_at(at, map.calls.length, starts.length, ranges.length))
      on = true; booting = true; base = 0; for (const [pin, level] of levels) put(pin, level); w.watch(watched, 0); start(() => w.boot())
    },
    reset() { start(() => w.reset()) },
    runUntil(c) { w.run_until(Math.ceil(c) * FAST + base) },
    stop() { w?.stop() },
    setLevel(id, high) { const pin = ESP8266_GPIO[id]; if (!(pin < PINS)) return; levels.set(pin, +high); if (on) put(pin, +high) },
    serialIn(b) { give(b, (at, n) => w.serial_in(0, at, n)) },
    answers: { listens: address => on && w.twi_listens(address) > 0, hear(a) { if (a.do === 'end' && a.again) return; asks.push(a); hearAll() }, drop: refuse },
    hears: address => on && give(address, at => w.answers(at)) === 1, air(frame) { if (on) give(frame, (at, n) => w.air(at, n)) },
    netIn: peers.netIn, socket: peers.socket, visitWith: peers.visitWith, called: peers.called,
    room: () => null, caller: () => 0,
    show(looked, wired) { watched = 0; for (const id of [...looked, ...wired]) { const pin = ESP8266_GPIO[id]; if (pin < PINS) watched |= 1 << pin } if (on) w.watch(watched, 0) },
  }
}
