// The ESP32 itself: a simulated chip (esp32sim, src/app/credits.ts) that runs the program the Arduino IDE would put on a real board.
// It is a WebAssembly file. This file joins its pins, its two-wire bus and its Wi-Fi to the circuit and the page.
import { ESP_NAME, type EspBoard } from '../../compiler/boards'
import { lineAt } from '../../compiler/elf'
import type { ChipFiles, Program } from '../../compiler/types'
import { createPhone } from '../phone'
import { createPeers } from './peers'
import { espPin, SPECS } from './specs'
import { putFiles, readable } from './python'
import type { Ask } from './answer'
import type { Board, BoardHost, PinDrive } from './types'

/** The circuit counts in the clock of an Uno, 15 times slower than the 240 MHz of most of these chips. `pins`: how many the chip has. */
const HZ = 16_000_000
export type Type32 = Exclude<EspBoard, 'esp8266'>
const CHIPS: Record<Type32, { fast: number; pins: number }> = { esp32: { fast: 15, pins: 40 }, esp32s3: { fast: 15, pins: 49 }, esp32c3: { fast: 10, pins: 22 } }
/** An instruction takes this many cycles, about as on a real board with its slow flash. The two halves of the chip take turns after ROUND instructions. */
const CPI = 3, ROUND = 128
/** Between two rounds of loop() the chip rests for 25 microseconds. Nobody sees it, and a loop that only looks at a button leaves time for the page. */
const REST_US = 25
const DRIVES: PinDrive[] = [{ mode: 'output', high: false }, { mode: 'output', high: true }, { mode: 'input', high: false }, { mode: 'pullup', high: true }, { mode: 'pulldown', high: false }]
/** From here on a number is a voltage in millivolts */
const VOLTS = 4096
/** When another board leads the two-wire bus, the program gets 30 microseconds for each byte */
const ANSWER = 480
/** The number behind this name in the programs of an ESP32 */
const OUTPUT = 3
/** Longest start of the chip, in seconds */
const LONGEST_START = 3
/** The first words of a real board, before the program starts */
const LAST_BOOT_LINE = /^entry 0x\w+/
/** The page hears about the phone 20 times a second at most */
const PHONE_EVERY = HZ / 20
const LOST = /stack overflow|Stack canary|Stack smashing/i

interface Exports {
  memory: WebAssembly.Memory; __indirect_function_table: WebAssembly.Table
  alloc(n: number): number; release(at: number, n: number): void; levels(): number; watch(low: number, high: number): void; stop(): void
  create(jit: number, seconds: number, cpi: number, round: number, nth: number): number; /** Only the first ESP32 has the ones with a question mark: Bluetooth, touch pins, ESP-NOW and answering on the two-wire bus */ air?(c: number, at: number, n: number): void; answers?(c: number, at: number): number; delete(c: number): void; load(c: number, kind: number, at: number, n: number): number; load_at(c: number, to: number, at: number, n: number): number
  boot(c: number): void; reset(c: number): void; run_until(c: number, cycle: number): number; cycles(c: number): number; pc(c: number, core: number): number
  serial_in(c: number, port: number, at: number, n: number): void; touch?(c: number, pin: number, on: number): void; wire(c: number, bus: number): number; i2c_listens?(c: number, address: number): number; i2c_hear?(c: number, bus: number, what: number, value: number): number
  bluetooth?(c: number, at: number, n: number): number; ble?(c: number, at: number, n: number): number; spp?(kind: number, at: number, n: number): void
  places(c: number, loop: number, rest: number, at: number, calls: number, lines: number, ranges: number): void; sketch_pc(c: number): number; step_line(c: number, on: number): void; python(on: number): void; stepping(c: number): number; line(c: number): number
}
/** Parts of the program that run often become WebAssembly themselves */
function fastBlocks(w: () => Exports) {
  const free: number[] = []
  return {
    host_jit_compile(at: number, n: number) {
      const { memory, __indirect_function_table: table } = w()
      try {
        const { run } = new WebAssembly.Instance(new WebAssembly.Module(new Uint8Array(memory.buffer, at, n).slice()), { env: { memory, table } }).exports, slot = free.pop() ?? table.grow(1)
        table.set(slot, run); return slot
      } catch { return 0 } // it then goes on step by step
    },
    host_jit_release(slot: number) { w().__indirect_function_table.set(slot, null); free.push(slot) },
  }
}

export interface Esp32 extends Board {
  readonly wire: [sda: string, scl: string]
  /** The student's line that runs, or that called what runs. 0: something else. */
  line(): number
  /** Run until this cycle, or until another line begins. Gives that line, or 0. */
  toLine(cycle: number): number
}
/** `clock`: seconds since 1970, for programs that ask the internet for the time */
export function createEsp32(files: ChipFiles, { bytes: app, map, python }: NonNullable<Program['app']>, host: BoardHost, clock: number, onLine?: (line: number) => void, type: Type32 = 'esp32'): Esp32 {
  const { fast: FAST, pins: PINS } = CHIPS[type], startCycles = LONGEST_START * HZ * FAST
  const ids = SPECS[type].pins, known = new Set(ids.map(Number)), levels = new Map<number, number>()
  const { lines } = map
  let w!: Exports, chip = 0, from = 0, bus = 0, booting = true, line = '', hidden = false, radio = false, /** What Python says while its files go in, before the program starts */ said: string | null = null, /** The words that end this, and whether they were there */ awaited = '', heard = false, base = 0, watched: [number, number] = [0, 0], wires = new Set<number>()
  const bytes = (at: number, n: number) => new Uint8Array(w.memory.buffer, at, n), words = (at: number, n: number) => new TextDecoder().decode(bytes(at, n)), drives = new Map<number, number>(), cycle = (c: number) => Math.max(0, Math.floor((c - base) / FAST)), now = () => cycle(w.cycles(chip))
  const peers = createPeers(host), phone = createPhone(), enc = new TextEncoder(); let toldAt = -Infinity
  /** What another board on the two-wire bus waits for, and when it gets it. `called`: the controller that it speaks to. */
  let due: { at: number; a: Ask; do: () => void }[] = [], called = 0
  const refuse = () => { for (const { a } of due.splice(0)) if (a.do === 'give') a.reply(0xff); else if (a.do !== 'end') a.reply(false) }
  /** The chip may not be asked anything while it runs, so what the phone says goes in afterwards */
  function handOver() {
    for (let order; order = phone.out.shift();) give(enc.encode(order), (at, n) => w.ble!(chip, at, n))
    if (host.onPhone && now() - toldAt >= PHONE_EVERY && phone.fresh()) { toldAt = now(); host.onPhone(phone.view) }
  }
  const give = <T>(b: Uint8Array, use: (at: number, n: number) => T): T => { const at = w.alloc(b.length); bytes(at, b.length).set(b); try { return use(at, b.length) } finally { w.release(at, b.length) } }
  const plain = readable(byte => host.onSerial(byte, now()))
  const serial = (byte: number, c: number) => {
    if (said !== null) { said += String.fromCharCode(byte); if (awaited && said.endsWith(awaited)) { heard = true; w.stop() } return }
    if (python && !booting) { plain(byte); return }
    if (byte === 10) { if (booting) booting = !LAST_BOOT_LINE.test(line); else { if (LOST.test(line)) host.onFull?.(); host.onSerial(byte, c) } line = ''; return }
    if (line.length < 200) line += String.fromCharCode(byte); if (!booting) host.onSerial(byte, c)
  }
  const env = {
    ...fastBlocks(() => w),
    host_log(at: number, n: number) { console.warn(`${ESP_NAME[type]}:`, words(at, n)) },
    host_reset() { booting = true; radio = false; line = ''; peers.reset(); phone.reset(); refuse() },
    host_air(at: number, n: number, c: number) { return +(host.onAir?.(bytes(at, n).slice(), cycle(c)) ?? false) },
    host_ble(at: number, n: number) { phone.hear(words(at, n)) },
    host_spp(kind: number, at: number, n: number) { phone.serial(kind, bytes(at, n)) },
    /** The order is that of CALLS in src/compiler/elf.ts */
    host_call(which: number, a: number, b: number, from: number) {
      if (from) onLine?.(lineAt(lines, from))
      if (hidden && (which === 0 || which === 2)) { hidden = false; w.stop() }
      if (which === 2) { if (b === OUTPUT && known.has(a) && !espPin(type, a).output) host.onCannot?.(String(a), 'output') }
      else if (which === 3) { if (known.has(a)) { const can = espPin(type, a); if (!can.analog) host.onCannot?.(String(a), 'analog'); else if (can.radio && radio) host.onCannot?.(String(a), 'radio') } }
      else if (which === 4) radio = true
      else if (which === 5 && from) host.onFull?.()
    },
    host_pin(pin: number, drive: number, c: number) { if (!known.has(pin)) return; if (hidden) drives.set(pin, drive); else host.onPin(String(pin), driveOf(drive), cycle(c)) },
    host_volts: (pin: number) => known.has(pin) ? host.readVolts(String(pin), now()) : 0,
    host_serial: (byte: number, c: number) => serial(byte, cycle(c)),
    host_i2c_open(which: number, address: number, read: number) { bus = which; return +(host.bus?.open(address, !read) ?? false) },
    host_i2c_write(byte: number) { host.bus?.write(byte); return 1 },
    host_i2c_read: () => host.bus?.read() ?? 255,
    host_i2c_stop() { host.bus?.end?.() },
    host_sound(pins: number, rate: number, at: number, count: number) { host.onSound?.([0, 8, 16].map(s => pins >> s & 255).map(p => known.has(p) ? String(p) : ''), rate, new Int16Array(w.memory.buffer, at, count).slice()) },
    host_tcp_open: peers.open, host_tcp_state: peers.state,
    host_tcp_read(id: number, at: number, n: number) { const b = peers.read(id, n); if (!b) return -1; bytes(at, b.length).set(b); return b.length },
    host_tcp_write(id: number, at: number, n: number) { peers.write(id, bytes(at, n).slice()); return n },
    host_tcp_end: peers.end, host_tcp_close: peers.close, host_name: (at: number, n: number) => peers.find(words(at, n)), host_visit: peers.visit, host_from: peers.from,
  }
  const driveOf = (n: number): PinDrive => n < VOLTS ? DRIVES[n] : { mode: 'output', high: n - VOLTS > 1650, volts: (n - VOLTS) / 1000 }
  /** 1 at the end: a program that waits looks again at once. 2: only a loose pin changed, which picks up noise all the time. */
  function put(pin: number, level: number) { const at = bytes(w.levels(), PINS + 1); if (at[pin] === level) return; at[pin] = level; if (at[PINS] !== 1) at[PINS] = wires.has(pin) ? 1 : 2 }
  /** A real chip needs a while before setup(). That time does not count, so a program begins at once, as on the other boards. A library that uses pins before setup() begins then. */
  function start() {
    if (python) return startPython(python)
    const from = w.cycles(chip); hidden = true; drives.clear(); while (hidden && w.cycles(chip) < from + startCycles && !w.run_until(chip, from + startCycles));
    hidden = false; base += w.cycles(chip) - from; for (const id of ids) host.onPin(id, driveOf(drives.get(+id) ?? 2), now())
  }

  /** MicroPython needs a while too, and then it gets its files, as Thonny gives them to a real board. That time does not count. */
  function startPython(files: NonNullable<typeof python>) {
    const from = w.cycles(chip); hidden = true; drives.clear(); said = ''
    const run = (ms: number) => { const end = w.cycles(chip) + ms * (HZ / 1000) * FAST; while (!heard && w.cycles(chip) < end) w.run_until(chip, end) }
    putFiles(files, {
      send(text, ms) { give(enc.encode(text), (at, n) => w.serial_in(chip, 0, at, n)); heard = false; awaited = ''; if (ms) run(ms) },
      until(words, ms) { awaited = words; heard = said!.endsWith(words); run(ms); const all = said!; said = ''; if (!heard) throw new Error(`MicroPython did not say ${JSON.stringify(words)}: ${all.slice(-200)}`); return all },
    })
    said = null; booting = false; hidden = false; base += w.cycles(chip) - from; for (const id of ids) host.onPin(id, driveOf(drives.get(+id) ?? 2), now())
  }

  return {
    hz: HZ, pins: ids,
    get cycle() { return chip ? now() : 0 },
    get pc() { return w.pc(chip, type === 'esp32c3' ? 0 : 1) },
    get wire(): [string, string] { const both = w.wire(chip, bus); return [String(both >> 8), String(both & 255)] },
    line() { const at = chip && w.sketch_pc(chip); return at ? lineAt(lines, at) : 0 },
    toLine(end) {
      const was = from, last = Math.ceil(end)
      while (now() < last) {
        while (due.length && due[0].at <= now()) due.shift()!.do()
        const c = Math.min(last, due[0]?.at ?? last)
        w.step_line(chip, 1); w.run_until(chip, c * FAST + base); if (w.stepping(chip)) { w.step_line(chip, 0); break }
        const at = w.line(chip), line = lineAt(lines, at); if (line !== lineAt(lines, was) || at === was) { from = at; return line }
      }
      return 0
    },
    load() {
      w = new WebAssembly.Instance(files.module, { env }).exports as unknown as Exports; chip = w.create(1, clock, CPI, ROUND, host.nth ?? 0); booting = true; line = ''
      for (const [kind, b] of [files.rom, files.boot, files.table, app].entries()) if (!give(b, (at, n) => w.load(chip, kind, at, n))) throw new Error(`the simulated ${ESP_NAME[type]} did not take part ${kind}`)
      give(files.first, (at, n) => w.load_at(chip, 0xe000, at, n))
      for (const [pin, level] of levels) put(pin, level); w.watch(...watched); if (map.ble && w.bluetooth) give(new Uint8Array(Uint32Array.from(map.ble).buffer), (at, n) => w.bluetooth!(chip, at, n / 4)); w.boot(chip)
      const calls = [...map.calls, ...map.waits ?? []], starts = lines.filter(([, line]) => line).map(([at]) => at), ranges = lines.filter(([, line], i) => !line !== !(lines[i - 1]?.[1] ?? 0)).map(([at]) => at)
      give(new Uint8Array(Uint32Array.from([...calls, ...starts, ...ranges]).buffer), at => w.places(chip, map.loop, REST_US * HZ / 1e6 * FAST, at, calls.length, starts.length, ranges.length)); w.python(+!!python)
      start()
    },
    // A real board with Python starts main.py by itself, after a while
    reset() { w.reset(chip); if (!python) start() },
    runUntil(c) {
      const to = (at: number) => { w.run_until(chip, Math.ceil(at) * FAST + base) }
      while (due.length && due[0].at < c) { to(due[0].at); if (now() < due[0].at) return handOver(); due.shift()!.do() }
      to(c); handOver()
    },
    answers: {
      listens(address) { const n = chip && w.i2c_listens?.(chip, address) || 0; if (n) bus = called = n - 1; return n > 0 },
      hear(a) {
        const which = called, tell = (what: number, value = 0) => w.i2c_hear!(chip, which, what, value), soon = (then: () => void) => { due.push({ at: Math.max(now(), due.at(-1)?.at ?? 0) + ANSWER, a, do: then }) }
        if (a.do === 'call') { const yes = w.i2c_listens!(chip, a.address) > 0; if (yes) tell(+!a.write); soon(() => a.reply(yes)) }
        else if (a.do === 'byte') { tell(2, a.value); soon(() => a.reply(true)) }
        else if (a.do === 'give') soon(() => a.reply(tell(3)))
        else if (!a.again) tell(4)
      },
      drop: refuse,
    },
    hears: address => chip > 0 && !!w.answers && give(address, at => w.answers!(chip, at)) === 1,
    air(frame) { if (chip && w.air) give(frame, (at, n) => w.air!(chip, at, n)) },
    touch(pin, on) { if (chip) w.touch?.(chip, pin, +on) },
    phone(what) { const said = phone.act(what); if (said && w.spp) give(said[1], (at, n) => w.spp!(said[0], at, n)); handOver() },
    stop() { w?.stop() },
    setLevel(id, high) { levels.set(+id, +high); if (chip) put(+id, +high) },
    serialIn(b) { if (python) b = b.map(x => x === 10 ? 13 : x); give(b, (at, n) => w.serial_in(chip, 0, at, n)) },
    netIn: peers.netIn, socket: peers.socket, visitWith: peers.visitWith, called: peers.called,
    room: () => null, caller: () => 0,
    show(looked, wired) { wires = new Set([...wired].map(Number)); const all = [...looked, ...wired].map(Number), of = (from: number) => all.filter(p => p >= from && p < from + 32).reduce((m, p) => (m | 1 << p - from) >>> 0, 0); watched = [of(0), of(32)]; if (chip) w.watch(...watched) },
  }
}
