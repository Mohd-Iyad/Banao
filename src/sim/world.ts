// One simulated table: the circuit, the board running a program, and time. Runs in the worker, in hidden checks and in tests.
// The board's clock leads. Whenever the program changes or reads a pin, the circuit is first moved to that exact clock cycle.
import type { AnyChip, Program } from '../compiler/types'
import { buildNets, type Nets } from '../model/nets'
import { type Part, type Project, type Ref, partOf, ref, splitRef } from '../model/types'
import { PARTS } from '../parts'
import type { PartState } from '../parts/def'
import { boardOf } from '../parts/boards'
import { type BoardModel, hash } from '../parts/models/uno'
import type { OnBus, Trouble } from '../parts/models/types'
import { isAvr, isEsp } from '../compiler/boards'
import { createEsp } from './board/esp'
import { createEsp32, type Esp32 } from './board/esp32'
import { createEsp8266 } from './board/esp8266'
import { type BoardSpec, SPECS } from './board/specs'
import { createUno } from './board/uno'
import type { Board, BoardHost, Cannot, PinDrive } from './board/types'
import { Circuit, makeModels } from './electric'
import { MessageServer, type Talk } from './mqtt'
import type { PhoneDo, PhoneView } from './phone'
import { Troubles, cannotSolve, neverRests, inCircuit, inspect } from './faults'
import { wireFlow } from './flow'
import { Lines } from './lines'
import { type Line, Logic } from './logic'
import type { Fault, Frame, LogicSettings, PinState, ScopeSettings } from './protocol'
import { Scope } from './scope'
import type { SocketDo, SocketSays } from './socket'
import { Tip } from './tip'

export const HZ = 16_000_000
const TICK = HZ / 200, US = HZ / 1e6
/** Time steps after a change, in seconds */
/** The C library stops giving memory when 128 bytes are left */
const SPARE = 160
/** Samples of sound that wait for the page at most, and pieces of them */
const MOST_SOUND = 48_000, MOST_PIECES = 400
const FIRST_STEP = 2e-5, LONGEST_STEP = 1e-3
/** After losing power the chip waits this long before it starts */
const WAKE = 65 * 1000 * US
/** At full speed the running line is looked for after the program does something: at most this often, for this many instructions */
const LOOK_EVERY = HZ / 1000, LOOK_FOR = 160

export interface WorldOptions { /** Same seed, same noise */ seed?: number; /** "pot1.turn" -> 0.4 */ controls?: Record<string, number | boolean>; /** The time to start at, in place of the time of the computer */ clock?: number; /** Opens pages of the internet and hears what the board answers to visitors. Without it there is no internet. */ net?(what: 1 | 2, text: string): void; /** Hears what goes through the message server */ talk?(t: Talk): void; /** Hears what the board says to a page that keeps a line open */ socket?(says: SocketSays): void; /** What the phone beside an ESP32 shows */ phone?(view: PhoneView): void; /** Without it, an ESP32 is the stand-in chip */ chip?: AnyChip; /** What stays after Stop, such as the files on a card, by the id of the part */ keep?: Map<string, unknown> }
interface Later { at: number; do: () => void }

export class World {
  readonly nets: Nets
  /** The circuit could not be solved. Time stands still. */
  stuck = false
  /** Follow every instruction, so the lines passed are exact (slow) */
  exact = false
  private now = 0
  private circuit!: Circuit
  private models
  private uno: BoardModel | null = null; private unoPart: Part | null = null; private spec: BoardSpec
  private board: Board | null = null
  /** The same board, when it is a simulated ESP32 or ESP8266 and not the stand-in chip */
  private real: Esp32 | null = null
  /** World time minus board time: the board's clock stands still without power */
  private lag = 0; private awake = true; private wakeAt = 0
  private events: Later[] = []; private origin = -1
  /** How far the circuit has got, in cycles */
  private at = 0
  private nextTick = TICK; private h = FIRST_STEP; private wait = Infinity
  private quick = false; private others = false
  private meter: { between: [Ref, Ref]; without: string | null } | null = null
  private controls: Record<string, number | boolean>; private clock: number
  private troubles = new Troubles(); private wiring: Fault[]; private linked: Set<string>
  private flow
  private lines: Lines | null; private follow = 0; private lookAt = 0; private newLine = false; private from = 0
  private bytes: number[] = []; private heard = false; private text = new TextDecoder()
  private pins: Record<string, { drive: PinDrive; high: boolean; since: number; up: number }> = {}
  private frameAt = 0
  private scope: Scope | null = null; private logic: Logic | null = null; private points: (Ref | null)[] = []
  private tip: Tip | null = null; private tipAt: Ref | null = null
  private spikes = new Map<string, number>()

  constructor(readonly project: Project, program: Program | null, private options: WorldOptions = {}) {
    this.nets = buildNets(project, PARTS); this.controls = { ...options.controls }; this.clock = options.clock ?? localTime()
    this.wiring = inspect(project, PARTS, this.nets); this.linked = inCircuit(project, PARTS, this.nets); this.flow = wireFlow(project, PARTS)
    this.models = makeModels(project, PARTS)
    this.unoPart = boardOf(project) ?? null; this.spec = SPECS[(this.unoPart?.type ?? 'uno') as BoardSpec['type']]
    this.uno = this.unoPart && this.models.get(this.unoPart.id) as BoardModel
    this.lines = program ? new Lines(program.lines) : null
    for (const id of this.spec.pins) this.pins[id] = { drive: { mode: 'input', high: false }, high: false, since: 0, up: 0 }
    if (this.uno) { this.uno.seed = options.seed ?? 1; this.uno.running = !!program }
    this.connect()
    if (!this.settle()) return
    if (this.uno && program) {
      const host: BoardHost = {
        onPin: (p, d, c) => this.onPin(p, d, c), readVolts: (p, c) => this.readVolts(p, c), onSerial: b => { if (this.bytes.push(b) > 60_000) this.bytes.splice(0, 40_000); this.lookSoon() },
        onCannot: (pin, why) => { this.cannot.set(pin, why) }, bus: this.bus(), onSound: (pins, rate, b) => this.sound(pins, rate, b), onNet: options.net && ((what, b) => options.net!(what, new TextDecoder().decode(b))),
        onMessage: b => this.messages.hear(new TextDecoder().decode(b)), onPhone: options.phone, onSocket: options.socket, onFull: () => { this.fullAt = this.t; this.over = true },
      }
      const { app } = program, { chip } = options, clock = (this.clock + new Date().getTimezoneOffset() * 60_000) / 1000, hear = (line: number) => this.lines?.put(line)
      const real = this.real = !app || !chip ? null : 'net' in chip ? createEsp8266(chip, app, host, clock, hear) : createEsp32(chip, app, host, clock, hear)
      if (real) { this.lines = new Lines([]); this.sendsAlone = /\besp_now_send\s*\(/.test(project.code.map(f => f.text).join('\n').replace(/\/\*[^]*?\*\/|\/\/.*/g, '')) }
      this.board = real ? real : isEsp(this.spec.type) ? createEsp(this.spec.type, host) : createUno(host, isAvr(this.spec.type) ? this.spec.type : 'uno')
      this.idleLevels(); for (const id of this.spec.pins) this.board.setLevel(id, this.uno.pin(id).level)
      this.show(); this.heap = program.memory?.heap ?? 0; this.board.load(program.bytes, program.memory?.end)
      if (this.dead) { this.awake = false; this.wakeAt = Infinity }
    }
  }

  /** Simulated seconds */
  get t() { return this.now / HZ }
  get cycle() { return this.now }
  get line() { return this.lines?.now ?? null }

  private connect(charges?: number[]) {
    const { meter } = this, p = meter?.without ? { ...this.project, wires: this.project.wires.filter(w => w.id !== meter.without) } : this.project
    const self = this
    this.circuit = new Circuit(p, PARTS, p === this.project ? this.nets : buildNets(p, PARTS), {
      get us() { return self.at / US }, clock: this.clock, keep: this.options.keep, after: (us, what) => this.after(us, what),
      control: (part, id) => +(this.controls[`${part}.${id}`] ?? defaultOf(partOf(this.project, part)!, id)),
      trouble: (part, t) => { if (this.linked.has(part)) this.troubles.add(partOf(this.project, part)!, t, this.t) },
    }, this.models, { meter: meter?.between })
    if (charges) this.circuit.setCharges(charges)
    this.others = this.circuit.placed.some(x => x.model.react && x.model !== this.uno)
    this.look(); this.show(); this.logic?.relink(this.lineOf()); if (this.tipAt) this.tip?.relink(this.lineAt(this.tipAt))
  }
  /** Pins that listen to the circuit, or parts that react to it, need the circuit to be solved at once */
  private look() { this.quick = this.others || !!this.uno?.wired.some(p => p.drive.mode !== 'output') }

  // ---- Events ----

  private after(us: number, what: () => void) {
    const at = Math.round((this.origin >= 0 ? this.origin : this.at) + us * US); let i = this.events.length
    while (i > 0 && this.events[i - 1].at > at) i--
    this.events.splice(i, 0, { at, do: what })
    if (i === 0) this.board?.stop()
  }

  // ---- The circuit ----

  private settle(): boolean {
    if (!this.circuit.settle()) { this.stuck = true; this.board?.stop(); return false }
    this.h = FIRST_STEP; this.watch(0); this.levels(); return true
  }

  /** Move the circuit to this moment */
  private reach(cycle: number): boolean {
    const c = this.circuit
    if (this.stuck || (c.dirty && !this.settle())) return false
    while (this.at < cycle) {
      const left = (cycle - this.at) / HZ
      if (!c.dynamic || c.steady) { c.idle(left); this.at = cycle; this.watch(left); return true }
      const top = Math.min(this.scope ? Math.max(1e-6, Math.min(LONGEST_STEP, this.scope.step)) : LONGEST_STEP, c.pace()), dt = left < this.h * 1.3 && left <= top ? left : Math.min(this.h, top)
      if (!c.step(dt)) { this.stuck = true; this.board?.stop(); return false }
      this.at = dt === left ? cycle : this.at + dt * HZ
      this.h = Math.min(this.h * 2, LONGEST_STEP); this.watch(dt)
      if (c.dirty) { if (!this.settle()) return false } else this.levels(dt)
    }
    return true
  }

  /** Tell the board what its input pins see. After a time step `dt` helps to guess when a slow voltage will cross. -1 only looks at the noise again. */
  private levels(dt = 0) {
    const { uno, circuit: c } = this; if (dt >= 0) this.wait = Infinity; if (!uno) return
    for (const p of uno.wired) {
      if (p.drive.mode === 'output') continue
      const n = c.nodeOf(c.nets.of(ref(this.unoPart!.id, p.id)))!, loose = p.drive.mode === 'input' && p.id !== this.spec.heard && c.floating(n), v = loose ? uno.noise(p.id, this.at / US) : c.v[n]
      const edge = p.level ? this.spec.low : this.spec.high, high = p.level ? v >= edge : v > edge
      if (high !== p.level) { p.level = high; this.tell(p.id, high) }
      else if (dt > 0) { const rate = (v - c.was(n)) / dt, s = (edge - v) / rate; if (s > 0) this.wait = Math.min(this.wait, Math.max(s, 4e-6)) }
    }
  }
  private tell(pin: string, high: boolean) { this.board?.setLevel(pin, high); const x = this.pins[pin]; if (x.drive.mode !== 'output') this.mark(x, high) }
  private mark(x: { high: boolean; since: number; up: number }, high: boolean) { const c = Math.max(this.at, x.since); if (x.high) x.up += c - x.since; x.since = c; x.high = high }
  /** Pins with nothing on them pick up noise too */
  private idleLevels() {
    const { uno, spec } = this; if (!uno) return
    for (const id of spec.pins) { const p = uno.pin(id); if (!p.out && p.drive.mode !== 'output') { const v = id === spec.heard || p.drive.mode === 'pullup' ? spec.volts : p.drive.mode === 'pulldown' ? 0 : uno.noise(id, this.now / US), high = p.level ? v >= spec.low : v > spec.high; if (high !== p.level || this.now === 0) { p.level = high; this.tell(id, high) } } }
  }

  // ---- What the board asks for ----

  private onPin(pin: string, d: PinDrive, cycle: number) {
    const uno = this.uno!, x = this.pins[pin], c = cycle + this.lag, wired = !!uno.pin(pin).out
    const seen = this.scope || this.logic || this.tip; if (wired || seen) this.reach(c)
    const was = x.drive; x.drive = d
    if (x.high) x.up += Math.max(0, c - x.since); x.since = Math.max(x.since, c); x.high = d.mode === 'input' ? uno.pin(pin).level : d.high
    uno.drive(pin, d); this.lookSoon()
    if (!wired) { if (d.mode === 'pullup' || d.mode === 'pulldown') { const high = d.mode === 'pullup'; uno.pin(pin).level = high; this.tell(pin, high) } if (seen) this.watch(0); return }
    if (was.mode !== d.mode) this.look()
    if (this.quick || seen) this.settle()
  }

  private readVolts(pin: string, cycle: number): number {
    const c = cycle + this.lag, uno = this.uno!, p = uno.pin(pin); this.lookSoon()
    if (!p.out) return p.drive.mode === 'pullup' ? this.spec.volts : p.drive.mode === 'pulldown' ? 0 : p.drive.mode === 'output' ? p.drive.volts ?? (p.drive.high ? this.spec.volts : 0) : uno.noise(pin, c / US)
    if (!this.reach(c)) return 0
    const n = this.circuit.nodeOf(this.circuit.nets.of(ref(this.unoPart!.id, pin)))!
    if (p.drive.mode === 'input' && this.circuit.floating(n)) return uno.noise(pin, c / US)
    // The chip compares with its own supply, whatever that really is
    const { volts } = this.spec; return this.circuit.v[n] / Math.max(1, uno.rail > volts * 1.1 ? volts : this.circuit.v[this.railNode]) * volts
  }
  private get railNode() { return this.circuit.nodeOf(this.circuit.nets.of(ref(this.unoPart!.id, this.spec.rail)))! }

  // ---- Time ----

  private get dead() { return !!this.uno && (!this.uno.powered || this.uno.resetHeld || this.uno.broken) }

  /** Go on until this cycle. In exact mode it can stop earlier, at the start of a new line, if `untilLine` is set. */
  run(until: number, untilLine = false): void {
    this.newLine = false; this.from = this.now
    while (this.now < until && !this.stuck && !(untilLine && this.newLine)) {
      let next = Math.min(until, this.nextTick, this.events[0]?.at ?? Infinity)
      const c = this.circuit
      if (c.dirty && !this.settle()) break
      if (this.quick && c.dynamic && !c.steady) next = Math.min(next, this.now + Math.max(1, Math.ceil(Math.min(this.h, this.wait, c.pace()) * HZ)))
      if (this.board && this.dead !== !this.awake) this.sleepOrWake()
      if (this.board && !this.awake) next = Math.min(next, Math.max(this.now + 1, this.wakeAt))
      const go = this.board && this.awake ? this.runBoard(next, untilLine) : next
      this.now = Math.max(this.now, go)
      if (!this.reach(this.now)) break
      while (this.events.length && this.events[0].at <= this.now) {
        const e = this.events.shift()!; this.origin = e.at; e.do(); this.origin = -1
        if (c.dirty && !this.settle()) return
      }
      if (this.now >= this.nextTick) this.tick()
    }
  }

  private runBoard(next: number, untilLine: boolean): number {
    const b = this.board!, { lag, lines } = this, end = next - lag
    if (this.real) {
      const line = untilLine ? this.real.toLine(end) : (b.runUntil(end), this.exact ? this.real.line() : 0)
      lines!.put(line); if (untilLine && line && b.cycle + lag > this.from) this.newLine = true
      return b.cycle + lag
    }
    if (!this.exact && this.follow === 0) { b.runUntil(end); return b.cycle + lag }
    const first = this.events[0]
    while (b.cycle < end && (this.exact || this.follow > 0) && this.events[0] === first && !this.stuck) {
      if (lines!.see(b.pc) && untilLine && b.cycle + lag > this.from) { this.newLine = true; break }
      if (this.follow > 0) this.follow--
      b.runUntil(b.cycle + 1)
      if (this.quick && this.circuit.dirty) break
    }
    return b.cycle + lag
  }
  /** Follow the next instructions to see which line is running, but not too often */
  private lookSoon() {
    const now = this.board ? this.board.cycle + this.lag : 0
    if (this.exact || this.follow || now < this.lookAt) return
    this.lookAt = now + LOOK_EVERY; if (this.real) { this.lines!.put(this.real.line()); return }
    this.follow = LOOK_FOR; this.board!.stop()
  }

  private sleepOrWake() {
    const b = this.board!
    if (this.dead) { this.awake = false; this.wakeAt = Infinity; b.reset(); return }
    if (this.wakeAt === Infinity) this.wakeAt = this.now + WAKE
    if (this.now >= this.wakeAt) { this.lag = this.now - b.cycle; this.awake = true; this.levels() }
  }

  private tick() {
    this.nextTick += TICK
    const c = this.circuit; c.endTick()
    for (const x of c.placed) x.model.tick?.(1 / 200)
    this.idleLevels(); this.swapped(); this.cannots(); this.spike(); if (this.real) { if (this.awake) this.lines!.put(this.real.line()) } else if (this.lines && !this.exact) { this.follow = LOOK_FOR; if (this.board && this.awake) this.lines.put(this.lines.lineAt(this.board.pc) || this.board.caller(this.lines.lineAt)) }
    if (this.uno?.wired.some(p => p.drive.mode === 'input')) for (let i = 1; i < 5; i++) this.after(i * 1000, () => this.levels(-1))
    if (c.dirty) this.settle()
  }

  /** What the code asked of a pin that the pin cannot do */
  private cannot = new Map<string, Cannot>()
  private cannots() {
    if (this.sendsAlone && this.t > 1) this.troubles.add(this.unoPart!, { kind: 'alone', level: 'warn', symptom: 'Nobody hears what this board sends.', explain: 'ESP-NOW goes from one board to another, and there is only one board here. Your program runs, but it says that the message arrived even though nobody was there. Try this one with two real boards.' }, this.t)
    if (this.t - this.noPage < 3) this.troubles.add(this.unoPart!, { kind: 'no-page', level: 'warn', symptom: 'The web page did not open.', explain: 'Check the address and the internet connection. Some sites do not let other pages read them. Then open Instruments, Blocked page, and paste the text of the page there.' }, this.t)
    if (this.heap && !this.over && (this.board?.room(this.heap) ?? Infinity) < SPARE) this.fullAt = this.t
    if (this.t - this.fullAt < 5) this.troubles.add(this.unoPart!, { kind: 'memory', level: 'warn', ...(this.over ? { symptom: 'The program ran out of memory.', explain: 'The board now does strange things, or starts again and again. Look for a function that calls itself without end, or for a very large list. A real board does the same.' }
      : { symptom: 'The memory of the board is almost full.', explain: 'Soon the program loses text or does strange things, as on a real board. Look for a String that grows each time, such as text += "x" in loop, and make it empty again: text = "".' }) }, this.t)
    for (const [pin, why] of this.cannot) this.troubles.add(this.unoPart!, {
      kind: 'wrong-pin', level: 'warn', pin, ...(why === 'output' ? { symptom: `Pin ${pin} cannot switch anything.`, explain: `Pin ${pin} of this board can only listen. Move the wire to another pin, like 4 or 5, and change the number in the code.` }
        : why === 'analog' ? { symptom: `Pin ${pin} cannot measure.`, explain: `analogRead does not work on pin ${pin}. Use ${this.spec.type === 'esp8266' ? 'A0' : 'pin 32, 33, 34 or 35'} instead.` }
          : { symptom: `Pin ${pin} cannot measure now.`, explain: `Wi-Fi uses the same part of the chip, so analogRead gives 0 on this pin. Use pin 32, 33, 34 or 35 instead.` }),
    }, this.t)
  }

  /** The screens and sensors whose two bus wires reach the pins that the board talks on */
  private bus(): BoardHost['bus'] {
    let now: OnBus | null = null
    return {
      open: (address, write) => {
        const wire = this.board && 'wire' in this.board ? this.board.wire as [string, string] : this.spec.wire ?? ['A4', 'A5'], on = (id: string, pin: string, to: string) => !!to && this.nets.joined(ref(id, pin), ref(this.unoPart!.id, to))
        this.reach(this.board!.cycle + this.lag)
        now = this.circuit.placed.find(({ part, model: m }) => m.bus && m.bus.address() === address && m.bus.ready() && on(part.id, m.bus.sda, wire[0]) && on(part.id, m.bus.scl, wire[1]))?.model.bus ?? null
        now?.open?.(); return !!now && (write || !!now.read)
      },
      write: b => now?.write(b), read: () => now?.read?.() ?? 0xff,
    }
  }

  private sounds: NonNullable<Frame['sounds']> = []
  /** Sound that the board sends over I2S: for each speaker with its data wire on that pin */
  private sound([data, bit, word]: string[], rate: number, samples: Int16Array) {
    for (const { part, model: m } of this.circuit.placed) {
      const s = m.sound, on = (pin: string, to: string) => !!to && this.nets.joined(ref(part.id, pin), ref(this.unoPart!.id, to))
      if (s && on(s.data, data) && s.hear(rate, samples, on(s.bit, bit), on(s.word, word))) this.sounds.push({ id: part.id, rate, samples: samples.slice(-MOST_SOUND) }); if (this.sounds.length > MOST_PIECES) this.sounds.shift()
    }
  }

  /** TRIG and ECHO on each other's pins: the board sends to ECHO and listens to TRIG */
  private swapped() {
    for (const x of this.project.parts) if (x.type === 'hcsr04') {
      const mode = (pin: string) => this.nets.groups[this.nets.of(ref(x.id, pin))].map(splitRef).filter(([id, q]) => id === this.unoPart?.id && this.pins[q]).map(([, q]) => this.pins[q].drive.mode)[0]
      if (mode('ECHO') === 'output' && mode('TRIG') === 'input') this.troubles.add(x, { kind: 'pins-swapped', level: 'warn', pin: 'TRIG', symptom: 'The distance sensor never sees anything.', explain: 'TRIG and ECHO are swapped. The code sends on the pin that ECHO is on, and listens on the pin that TRIG is on. Swap the two wires.' }, this.t)
    }
  }
  /** Put the measured voltage into the flyback warning */
  private spike() {
    if (!this.circuit.dynamic) return
    this.wiring = this.wiring.map(f => {
      if (f.kind !== 'no-flyback') return f
      const id = f.at.part!, top = Math.max(...['+', '-'].map(q => this.circuit.peak[this.circuit.nodeOf(this.circuit.nets.of(ref(id, q))) ?? 0])), old = this.spikes.get(id) ?? 0
      if (top < 15 || top < old * 1.1) return f
      this.spikes.set(id, top)
      return { ...f, level: 'part' as const, explain: `When a motor switches off, its coil makes a big voltage spike. Here it reached ${Math.round(top)} V. Put a diode across the motor, with its stripe on the + side.` }
    })
  }

  // ---- What people do ----

  control(part: string, id: string, value: number | boolean) {
    this.reach(this.now); this.controls[`${part}.${id}`] = value; if (part === this.unoPart?.id && id.startsWith('touch')) this.board?.touch?.(+id.slice(5), !!value); this.models.get(part)?.control?.(id); this.circuit.dirty = true
  }
  controlOf(name: string): number | boolean | undefined {
    if (name in this.controls) return this.controls[name]
    const i = name.indexOf('.'), part = partOf(this.project, name.slice(0, i)); return part && defaultOf(part, name.slice(i + 1))
  }
  serial(text: string) { this.heard = true; this.board?.serialIn(new TextEncoder().encode(text)) }
  /** Something that a person does on the phone */
  phone(what: PhoneDo) { this.board?.phone?.(what) }
  /** The page that the board asked for: the number of the answer, how long it is, and its words */
  page(code: number, body: Uint8Array) {
    if (code < 0 && this.unoPart) this.noPage = this.t
    this.board?.netIn?.(1, Uint8Array.from([code & 255, code >> 8 & 255, body.length & 255, body.length >> 8, ...body]))
  }
  /** Somebody opens a page of the board */
  visit(text: string, type?: string) { if (type && this.board?.visitWith) return this.board.visitWith(text, type); const b = new TextEncoder().encode(text); this.board?.netIn?.(2, Uint8Array.from([b.length & 255, b.length >> 8, ...b])) }
  /** A page of the board opens a WebSocket or a stream of events, says something, or closes it */
  socket(what: SocketDo, id: number, text?: string | Uint8Array, port?: number) { if (this.board?.socket) this.board.socket(what, id, text, port); else if (what !== 'close') this.options.socket?.({ id, is: 'close' }) }
  private noPage = -Infinity
  /** The program talks to other boards, and there are none */
  private sendsAlone = false
  /** When memory last ran out, and if the program ran over its own variables */
  private fullAt = -Infinity; private over = false; private heap = 0
  /** A sketch can send thousands of messages a second. The page only shows some. */
  private toldAt = 0; private told = 0
  private messages = new MessageServer(b => this.board?.netIn?.(4, b), t => { if (this.t - this.toldAt > 0.1) { this.toldAt = this.t; this.told = 0 } if (++this.told <= 10) this.options.talk?.(t) })
  /** Somebody else sends a message */
  message(topic: string, text: string) { this.messages.send(topic, text) }
  /** The reset button on the board */
  reset() { this.board?.reset() }
  replacePart(id: string) { this.models.get(id)?.repair?.(); this.troubles.forget(id); this.circuit.dirty = true }
  /** Put an ammeter between two pins. If one wire joins them, the meter takes the place of that wire. */
  ammeter(between: [Ref, Ref] | null) {
    if (between?.some(r => this.nets.of(r) < 0)) between = null
    this.reach(this.now)
    const wire = between && this.project.wires.find(w => (w.from === between[0] && w.to === between[1]) || (w.from === between[1] && w.to === between[0]))
    this.meter = between && { between, without: wire?.id ?? null }
    const q = this.circuit.charges(); this.connect(q); this.at = this.now
  }
  watchWith(s: ScopeSettings | null) { this.reach(this.now); this.scope = s?.on && (s.a || s.b) ? new Scope(s) : null; this.show(); if (this.scope) this.watch(0) }
  recordWith(s: LogicSettings | null) {
    this.reach(this.now); this.points = s?.on ? s.points.map(r => r && this.nets.of(r) >= 0 ? r : null) : []; const any = this.points.some(Boolean); this.show()
    if (any && this.circuit.dirty) this.settle()
    this.logic = any ? new Logic(this.lineOf(), this.spec.low, this.spec.high, this.at / HZ) : null
  }
  /** Put the logic probe on a point, or take it away */
  probeAt(r: Ref | null) {
    this.reach(this.now); this.tipAt = r && this.nets.of(r) >= 0 ? r : null; this.show()
    if (this.tipAt && this.circuit.dirty) this.settle()
    this.tip = this.tipAt ? new Tip(this.lineAt(this.tipAt), () => this.supplyAt(this.tipAt!), this.at / HZ) : null
  }
  /** The volts that HIGH means at a point: the power of a chip or module on it, or else of the board, or else of the strongest supply */
  private supplyAt(r: Ref): number {
    const board = this.unoPart, own = (this.nets.groups[this.nets.of(r)] ?? []).map(x => partOf(this.project, splitRef(x)[0])).filter(x => x && x !== board && PARTS[x.type]?.pins.some(q => q.id === 'VCC') && PARTS[x.type].pins.some(q => q.id === 'GND') && PARTS[x.type].props.every(q => q.id !== 'ohms')).map(x => this.voltsAt(ref(x!.id, 'VCC')) - this.voltsAt(ref(x!.id, 'GND')))
    const top = Math.max(0, ...own); if (top > 1) return top
    const rail = board ? this.voltsAt(ref(board.id, this.spec.rail)) : 0; if (rail > 1) return rail
    return Math.max(0, ...this.project.parts.filter(x => x.type === 'battery9v' || x.type === 'supply').map(x => this.voltsAt(ref(x.id, '+')) - this.voltsAt(ref(x.id, '-'))))
  }
  /** How to read each point quickly, time after time */
  private lineOf(): (Line | null)[] {
    return this.points.map(r => r ? this.lineAt(r) : null)
  }
  private lineAt(r: Ref): Line {
    const { circuit: c } = this, n = c.nodeOf(c.nets.of(r)), pin = this.lonePin(this.nets.of(r)); return { read: n !== undefined ? () => c.v[n] : () => this.voltsAt(r), loose: () => n !== undefined ? c.floating(n) : !pin || this.pins[pin].drive.mode === 'input' }
  }
  /** Tell the board which of its pins matter to somebody */
  private show() {
    if (!this.board) return
    const at = (r: Ref | null | undefined) => r ? (this.nets.groups[this.nets.of(r)] ?? []).map(splitRef).filter(([id]) => id === this.unoPart!.id).map(([, q]) => q) : []
    this.board.show(new Set([this.scope?.set.a, this.scope?.set.b, this.tipAt, ...this.points].flatMap(at)), new Set(this.uno!.wired.map(p => p.id)))
  }

  private watch(dt: number) {
    this.logic?.add(dt, this.at / HZ); this.tip?.add(this.at / HZ)
    const s = this.scope; if (!s) return
    const g = s.set.ground ? this.voltsAt(s.set.ground) : 0
    s.add(dt, s.set.a ? this.voltsAt(s.set.a) - g : 0, s.set.b ? this.voltsAt(s.set.b) - g : 0)
  }

  // ---- Reading ----

  /** Volts right now */
  voltsAt(r: Ref): number {
    const n = this.circuit.nodeOf(this.circuit.nets.of(r)); if (n !== undefined) return this.circuit.v[n]
    const pin = this.lonePin(this.nets.of(r)); return pin ? this.pins[pin].drive.volts ?? (this.pins[pin].drive.mode !== 'input' && this.pins[pin].high ? this.uno!.rail : 0) : 0
  }
  /** The board pin on a net that has no other parts */
  private lonePin(group: number): string | null { for (const r of this.nets.groups[group] ?? []) { const [id, q] = splitRef(r); if (id === this.unoPart?.id && this.pins[q]) return q } return null }

  faults(): Fault[] {
    if (this.stuck) return [...this.wiring.filter(f => f.kind === 'short'), cannotSolve()]
    const ring = this.circuit.restless, now = [...ring ? [neverRests(ring)] : [], ...this.troubles.list(this.t)], ids = new Set(this.wiring.map(f => f.id))
    // With the supply shorted, pins that do nothing are only a result of it
    const short = this.wiring.some(f => f.kind === 'short')
    return [...now.filter(f => !ids.has(f.id) && !(short && f.kind === 'floating')), ...this.wiring].sort((a, b) => +(b.kind === 'burned') - +(a.kind === 'burned') || +(b.level === 'part') - +(a.level === 'part'))
  }

  /** Everything the page shows, averaged since the last call */
  frame(): Frame {
    this.reach(this.now)
    const { circuit: c, now, uno } = this, span = Math.max(1, now - this.frameAt), pins: Record<string, PinState> = {}, parts: Record<string, PartState> = {}, amps: Record<string, number> = {}
    c.endFrame()
    if (uno) {
      for (const id of this.spec.pins) { const x = this.pins[id]; if (x.high) x.up += Math.max(0, now - x.since); x.since = Math.max(x.since, now); pins[id] = { mode: x.drive.mode, high: x.high, duty: Math.min(1, x.up / span) }; x.up = 0 }
      const l = pins[this.spec.light]; uno.lights.L = l.mode === 'output' ? this.spec.lit ? l.duty : 1 - l.duty : 0; uno.lights.TX = this.bytes.length ? 1 : 0; uno.lights.RX = this.heard ? 1 : 0
    }
    for (const x of c.placed) { parts[x.part.id] = x.model.read(); const m = x.model.main?.(); if (m) amps[x.part.id] = m.frameAmps }
    const into = new Map<Ref, number>()
    for (const x of c.paths) {
      if (x.part === 'meter') { amps.meter = x.frameAmps; if (this.meter) { into.set(this.meter.between[0], (into.get(this.meter.between[0]) ?? 0) + x.frameAmps); into.set(this.meter.between[1], (into.get(this.meter.between[1]) ?? 0) - x.frameAmps) } continue }
      if (x.pinA) { const r = ref(x.part, x.pinA); into.set(r, (into.get(r) ?? 0) + x.frameAmps) }
      if (x.pinB) { const r = ref(x.part, x.pinB); into.set(r, (into.get(r) ?? 0) - x.frameAmps) }
    }
    const loose = new Map<number, number>()
    if (uno) for (const p of uno.wired) if (p.drive.mode === 'input' && p.id !== this.spec.heard) {
      const n = c.nodeOf(c.nets.of(ref(this.unoPart!.id, p.id)))!
      if (c.floating(n)) { let s = 0; for (let i = 0; i < 16; i++) s += uno.noise(p.id, (now - span * (i + hash(i, now)) / 16) / US); loose.set(this.nets.of(ref(this.unoPart!.id, p.id)), s / 16) }
    }
    const volts = this.stuck ? [] : this.nets.groups.map((g, i) => {
      const noise = loose.get(i); if (noise !== undefined) return noise
      const n = c.nodeOf(c.nets.of(g[0])); if (n !== undefined) return c.frameMean[n]
      const pin = this.lonePin(i); return pin ? this.pins[pin].drive.volts ?? (pins[pin].mode !== 'input' ? pins[pin].duty * uno!.rail : 0) : 0
    })
    const serial = this.text.decode(Uint8Array.from(this.bytes), { stream: true })
    this.bytes = []; this.heard = false; this.frameAt = now
    const f: Frame = { t: this.t, speed: 1, line: this.line, trail: this.lines?.trail() ?? [], pins, parts, volts, wires: this.stuck ? {} : this.flow(into), amps: this.stuck ? {} : amps, serial, faults: this.faults() }
    if (this.scope) f.scope = this.scope.trace()
    if (this.tip && !this.stuck) f.probe = this.tip.take(this.at / HZ)
    if (this.logic) f.logic = this.logic.take(this.at / HZ)
    if (this.sounds.length) { f.sounds = this.sounds; this.sounds = [] }
    return f
  }
}

const localTime = () => { const d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()) }
const defaultOf = (part: Part, id: string): number | boolean => { const c = PARTS[part.type]?.controls.find(x => x.id === id); return c && c.kind !== 'press' ? c.default : false }

export const createWorld = (project: Project, program: Program | null, options?: WorldOptions) => new World(project, program, options)
