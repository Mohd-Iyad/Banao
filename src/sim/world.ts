// One simulated table: the circuit, the board running a program, and time. Runs in the worker, in hidden checks and in tests.
// The board's clock leads. Whenever the program changes or reads a pin, the circuit is first moved to that exact clock cycle.
import type { Ask } from './board/answer'
import type { Talk as BusTalk } from './board/types'
import type { AnyChip, Program } from '../compiler/types'
import { buildNets, type Nets } from '../model/nets'
import { type Part, type Project, type Ref, partOf, ref, splitRef } from '../model/types'
import { PARTS } from '../parts'
import type { PartState } from '../parts/def'
import { boardOf, isBoard } from '../parts/boards'
import { codeOf } from '../model/code'
import { joinedPins, strangePins } from './joined'
import { type BoardModel, type BoardPin, hash } from '../parts/models/uno'
import type { OnBus, Trouble } from '../parts/models/types'
import { is32, isAvr, isEsp } from '../compiler/boards'
import { createGlow, type Glow } from './board/glow'
import { createEsp } from './board/esp'
import { createEsp32, type Esp32 } from './board/esp32'
import { createEsp8266 } from './board/esp8266'
import { type BoardSpec, SPECS } from './board/specs'
import { createUno } from './board/uno'
import { homeOf } from './board/peers'
import type { Board, BoardHost, Cannot, PinDrive, Pipe } from './board/types'
import { Circuit, makeModels } from './electric'
import { MessageServer, type Post, type Talk } from './mqtt'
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

export interface WorldOptions { /** Same seed, same noise */ seed?: number; /** "pot1.turn" -> 0.4 */ controls?: Record<string, number | boolean>; /** The time to start at, in place of the time of the computer */ clock?: number; /** Opens pages of the internet and hears what the board answers to visitors. Without it there is no internet. */ net?(what: 1 | 2, text: string): void; /** Hears what goes through the message server */ talk?(t: Talk): void; /** Hears what the board says to a page that keeps a line open */ socket?(says: SocketSays): void; /** What the phone beside an ESP32 shows */ phone?(view: PhoneView | null): void; /** Without it, an ESP32 is the stand-in chip */ chip?: AnyChip; /** The programs of the other boards, by the id of the board */ others?: Record<string, { program: Program; chip?: AnyChip }>; /** What stays after Stop, such as the files on a card, by the id of the part */ keep?: Map<string, unknown> }
/** How long an ESP waits for another board on the two-wire bus: 25 ms */
const PATIENCE = 25_000 * US
/** How far one board may run ahead of another, when a wire or a part joins their pins. What a board does reaches the others exactly this much later, so the shape of a signal stays. 10 microseconds. */
const AHEAD = 10 * US
/** The same while they talk over SPI: 1 millionth of a second */
const CLOSE = US
/** So long after the last bit on SPI the boards stay close */
const TALK = 1000 * US
/** One board on the table, and the program in it */
/** Pins that can measure, also while the Wi-Fi is on */
const MEASURES = { esp32: 'pin 32, 33, 34 or 35', esp32s3: 'one of the pins 1 to 10', esp32c3: 'one of the pins 0 to 4' }
class Unit {
  board: Board | null = null
  /** The same board, when it is a simulated ESP32 or ESP8266 and not the stand-in chip */
  real: Esp32 | null = null
  /** World time minus board time: the board's clock stands still without power */
  lag = 0; awake = true; wakeAt = 0
  lines: Lines | null; follow = 0; lookAt = 0
  bytes: number[] = []; heard = false; text = new TextDecoder()
  pins: Record<string, { drive: PinDrive; high: boolean; since: number; up: number }> = {}
  /** Levels that another board changed, and when this one sees them */
  later: { at: number; pin?: string; high?: boolean; do?: () => void }[] = []
  /** What the code asked of a pin that the pin cannot do */
  cannot = new Map<string, Cannot>()
  noPage = -Infinity
  /** The program talks to other boards, and there are none */
  sendsAlone = false
  /** A stand-in ESP whose program wants to answer on the two-wire bus */
  answersAlone = false
  /** An ESP32 that makes its answer only when the question is there, and if another board has asked */
  answersLate = false; asked = false
  /** When memory last ran out, and if the program ran over its own variables */
  fullAt = -Infinity; over = false; heap = 0
  messages: MessageServer
  /** The colour light on a newer ESP board */
  glow: Glow | null = null
  /** What the phone shows when this board is on the screen */
  view: PhoneView | null = null
  readonly spec: BoardSpec
  constructor(readonly part: Part, readonly model: BoardModel, program: Program | null, talk: (t: Talk) => void, post: Post, toBoard: (u: Unit, b: Uint8Array) => void) {
    this.spec = SPECS[part.type as BoardSpec['type']]; this.lines = program ? new Lines(program.lines) : null
    for (const id of this.spec.pins) this.pins[id] = { drive: { mode: 'input', high: false }, high: false, since: 0, up: 0 }
    this.messages = new MessageServer(b => toBoard(this, b), talk, post)
  }
  get clock() { return this.board!.cycle + this.lag }
  get dead() { return !this.model.powered || this.model.resetHeld || this.model.broken }
}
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
  private units: Unit[] = []
  /** The board whose lines are followed, one after the other */
  private focus: Unit | null
  /** The one that people visit, and that the phone sees: the board on the screen, or else the first with Wi-Fi */
  private get net(): Unit | null { const f = this.focus; return f && isEsp(f.spec.type) ? f : this.units.find(u => isEsp(u.spec.type)) ?? f }
  /** The board that waits for a page of the internet, and the ones that ask after it */
  private asking: Unit | null = null; private asked: { u: Unit; text: string }[] = []
  /** The board of each line that a page keeps open */
  private held = new Map<number, Unit>()
  /** The board that says something to the message server at this moment */
  private telling: Unit | null = null
  /** The board that changes the circuit at this moment, and when */
  private acting: Unit | null = null; private actAt = 0
  private apart = TICK
  /** How far one board may be before another. SPI needs quick answers, so they stay closer while bits go to a chosen board. */
  private get ahead() { return this.apart === AHEAD ? this.near : this.apart }
  private get near() { return this.now < this.talking ? CLOSE : AHEAD }
  private talking = 0
  /** The board that answers on SPI at this moment */
  private shifting: Unit | null = null; private shifted = false
  private strange = new Set<string>()
  /** The pins with a wire, and where each one is in the circuit */
  private ears: { u: Unit; p: BoardPin; n: number; strange: boolean }[] = []
  private events: Later[] = []; private origin = -1
  /** How far the circuit has got, in cycles */
  private at = 0
  private nextTick = TICK; private h = FIRST_STEP; private wait = Infinity
  private quick = false; private others = false
  private meter: { between: [Ref, Ref]; without: string | null } | null = null
  private controls: Record<string, number | boolean>; private clock: number
  private troubles = new Troubles(); private wiring: Fault[]; private linked: Set<string>
  private flow
  private newLine = false; private from = 0
  private frameAt = 0
  private scope: Scope | null = null; private logic: Logic | null = null; private points: (Ref | null)[] = []
  private tip: Tip | null = null; private tipAt: Ref | null = null
  private spikes = new Map<string, number>()

  constructor(readonly project: Project, program: Program | null, private options: WorldOptions = {}) {
    this.nets = buildNets(project, PARTS); this.controls = { ...options.controls }; this.clock = options.clock ?? localTime()
    this.wiring = inspect(project, PARTS, this.nets); this.linked = inCircuit(project, PARTS, this.nets); this.flow = wireFlow(project, PARTS)
    this.models = makeModels(project, PARTS)
    const talk = (t: Talk) => { if (this.t - this.toldAt > 0.1) { this.toldAt = this.t; this.told = 0 } if (++this.told <= 10) this.options.talk?.(t) }
    const post: Post = { boards: [], kept: new Map() }, first = boardOf(project), jobs = new Map<Unit, { program: Program; chip?: AnyChip; code: string }>()
    for (const part of project.parts.filter(x => isBoard(x.type) && this.models.has(x.id))) {
      const job = part === first ? program && { program, chip: options.chip } : options.others?.[part.id] ?? null, u = new Unit(part, this.models.get(part.id) as BoardModel, job?.program ?? null, talk, post, (to, b) => { const from = this.telling, hear = () => to.board?.netIn?.(4, b); if (from && from !== to) this.put(to, { at: from.clock + this.ahead, do: hear }); else hear() })
      u.model.seed = (options.seed ?? 1) + this.units.length; u.model.running = !!job; this.units.push(u); if (job) jobs.set(u, { ...job, code: codeOf(project, part.id) })
    }
    const ids = this.units.map(u => u.part.id); this.focus = this.units[0] ?? null; if (joinedPins(project, this.nets, ids)) this.apart = AHEAD
    this.strange = strangePins(project, this.nets, ids)
    this.connect()
    if (!this.settle()) return
    for (const [u, job] of jobs) this.plug(u, job)
  }

  /** Puts the program into a board, and lets it start */
  private plug(u: Unit, { program, chip, code }: { program: Program; chip?: AnyChip; code: string }) {
    const { options } = this, nth = (x: Unit) => this.units.filter(y => isEsp(y.spec.type)).indexOf(x)
    const host: BoardHost = {
      onPin: (p, d, c) => this.onPin(u, p, d, c), readVolts: (p, c) => this.readVolts(u, p, c), onSerial: b => { if (u.bytes.push(b) > 60_000) u.bytes.splice(0, 40_000); this.lookSoon(u) },
      onCannot: (pin, why) => { u.cannot.set(pin, why) }, bus: this.bus(u), onSound: (pins, rate, b) => this.sound(u, pins, rate, b), onNet: options.net && ((what, b) => { const text = new TextDecoder().decode(b); if (what === 1) this.ask(u, text); else options.net!(what, text) }),
      nth: nth(u), onReach: (to, port, me) => { const x = this.units.find(x => x !== u && x.real && homeOf(nth(x)) === to); return x ? this.join(u, x, port, me, homeOf(nth(u))) : null },
      onAir: (frame, c) => { let heard = false; for (const x of this.units) if (x !== u && x.awake && x.board?.air) { heard ||= !!x.board.hears?.(frame.subarray(4, 10)); this.put(x, { at: c + u.lag + this.ahead, do: () => x.board!.air!(frame) }) } return heard },
      onMessage: b => { this.telling = u; u.messages.hear(new TextDecoder().decode(b)); this.telling = null }, onPhone: options.phone && (v => { u.view = v; if (u === this.net) options.phone!(v) }), onSocket: options.socket, onFull: () => { u.fullAt = this.t; u.over = true },
    }
    const { app } = program, clock = (this.clock + new Date().getTimezoneOffset() * 60_000) / 1000, hear = (line: number) => u.lines?.put(line), { type } = u.spec
    const real = u.real = !app || !chip ? null : 'net' in chip ? createEsp8266(chip, app, host, clock, hear) : createEsp32(chip, app, host, clock, hear, type as 'esp32')
    const plain = code.replace(/\/\*[^]*?\*\/|\/\/.*/g, ''), wants = (what: RegExp) => isEsp(type) && what.test(plain)
    u.answersAlone = !real && wants(/\bWire1?\s*\.\s*on(Receive|Request)\s*\(/); u.answersLate = !!real && is32(type) && wants(/\bWire1?\s*\.\s*onRequest\s*\(/) && !wants(/\bslaveWrite\s*\(/)
    if (real) { u.lines = new Lines([]); u.sendsAlone = wants(/\besp_now_send\s*\(/) }
    const b = u.board = real ? real : isEsp(type) ? createEsp(type, host) : createUno(host, isAvr(type) ? type : 'uno')
    this.idleLevels(); for (const id of u.spec.pins) b.setLevel(id, u.model.pin(id).level)
    this.show(); u.heap = program.memory?.heap ?? 0; b.load(program.bytes, program.memory?.end)
    if (u.dead) { u.awake = false; u.wakeAt = Infinity }
  }

  /** Simulated seconds */
  get t() { return this.now / HZ }
  get cycle() { return this.now }
  get line() { return this.focus?.lines?.now ?? null }
  private halt() { for (const u of this.units) u.board?.stop() }

  private connect(charges?: number[]) {
    const { meter } = this, p = meter?.without ? { ...this.project, wires: this.project.wires.filter(w => w.id !== meter.without) } : this.project
    const self = this
    this.circuit = new Circuit(p, PARTS, p === this.project ? this.nets : buildNets(p, PARTS), {
      get us() { return self.at / US }, clock: this.clock, keep: this.options.keep, after: (us, what) => this.after(us, what),
      control: (part, id) => +(this.controls[`${part}.${id}`] ?? defaultOf(partOf(this.project, part)!, id)),
      trouble: (part, t) => { if (this.linked.has(part) && !(t.kind === 'floating' && t.pin && this.units.length > 1 && this.givenOn(ref(part, t.pin)))) this.troubles.add(partOf(this.project, part)!, t, this.t) },
    }, this.models, { meter: meter?.between })
    this.ears = this.units.flatMap(u => u.model.wired.map(p => { const r = ref(u.part.id, p.id); return { u, p, n: this.circuit.nodeOf(this.circuit.nets.of(r))!, strange: this.strange.has(r) } }))
    if (charges) this.circuit.setCharges(charges)
    this.others = this.circuit.placed.some(x => x.model.react && !isBoard(x.part.type))
    this.look(); this.show(); this.logic?.relink(this.lineOf()); if (this.tipAt) this.tip?.relink(this.lineAt(this.tipAt))
  }
  /** Another board gives its answers on SPI here */
  private givenOn(r: Ref) { return this.nets.groups[this.nets.of(r)].some(x => { const [id, pin] = splitRef(x), u = this.units.find(u => u.part.id === id); return !!u?.board?.gives && u.board.gives === pin }) }
  /** Pins that listen to the circuit, or parts that react to it, need the circuit to be solved at once */
  private look() { this.quick = this.others || this.units.some(u => u.model.wired.some(p => p.drive.mode !== 'output')) }

  // ---- Events ----

  private after(us: number, what: () => void) {
    const at = Math.round((this.origin >= 0 ? this.origin : this.at) + us * US); let i = this.events.length
    while (i > 0 && this.events[i - 1].at > at) i--
    this.events.splice(i, 0, { at, do: what })
    if (i === 0) this.halt()
  }

  // ---- The circuit ----

  private settle(): boolean {
    if (!this.circuit.settle()) { this.stuck = true; this.halt(); return false }
    this.h = FIRST_STEP; this.watch(0); this.levels(); if (this.shifted) { this.shifted = false; return this.settle() } return true
  }

  /** Move the circuit to this moment */
  private reach(cycle: number): boolean {
    const c = this.circuit
    if (this.stuck || (c.dirty && !this.settle())) return false
    while (this.at < cycle) {
      const left = (cycle - this.at) / HZ
      if (!c.dynamic || c.steady) { c.idle(left); this.at = cycle; this.watch(left); return true }
      const top = Math.min(this.scope ? Math.max(1e-6, Math.min(LONGEST_STEP, this.scope.step)) : LONGEST_STEP, c.pace()), dt = left < this.h * 1.3 && left <= top ? left : Math.min(this.h, top)
      if (!c.step(dt)) { this.stuck = true; this.halt(); return false }
      this.at = dt === left ? cycle : this.at + dt * HZ
      this.h = Math.min(this.h * 2, LONGEST_STEP); this.watch(dt)
      if (c.dirty) { if (!this.settle()) return false } else this.levels(dt)
    }
    return true
  }

  /** Tell the board what its input pins see. After a time step `dt` helps to guess when a slow voltage will cross. -1 only looks at the noise again. */
  private levels(dt = 0) {
    const c = this.circuit; if (dt >= 0) this.wait = Infinity
    for (const { u, p, n, strange } of this.ears) {
      if (p.drive.mode === 'output') continue
      const loose = p.drive.mode === 'input' && p.id !== u.spec.heard && c.floating(n) || strange, v = loose ? u.model.noise(p.id, this.at / US) : c.v[n]
      const edge = p.level ? u.spec.low : u.spec.high, high = p.level ? v >= edge : v > edge
      if (high !== p.level) { p.level = high; this.hand(u, p.id, high) }
      else if (dt > 0) { const rate = (v - c.was(n)) / dt, s = (edge - v) / rate; if (s > 0) this.wait = Math.min(this.wait, Math.max(s, 4e-6)) }
    }
  }
  /** What another board did arrives a moment later, always the same moment */
  private hand(u: Unit, pin: string, high: boolean) {
    if (u.board?.shift) {
      this.shifting = u; const byte = u.board.shift(pin, high); this.shifting = null; if (u.board.chosen) this.talking = this.at + TALK
      if (byte) this.put(u, { at: this.acting && this.acting !== u ? this.actAt + this.near : u.clock, do: byte })
    }
    const other = this.acting && this.acting !== u, last = u.later.findLast(x => x.pin === pin); if (!other && !last) return this.tell(u, pin, high)
    const at = Math.max(other ? this.actAt + this.ahead : 0, last?.at ?? 0); this.put(u, { at, pin, high })
  }
  private put(u: Unit, x: Unit['later'][number]) { let i = u.later.length; while (i > 0 && u.later[i - 1].at > x.at) i--; u.later.splice(i, 0, x) }
  private tell(u: Unit, pin: string, high: boolean) { u.board?.setLevel(pin, high); const x = u.pins[pin]; if (x.drive.mode !== 'output') this.mark(x, high) }
  private mark(x: { high: boolean; since: number; up: number }, high: boolean) { const c = Math.max(this.at, x.since); if (x.high) x.up += c - x.since; x.since = c; x.high = high }
  /** Pins with nothing on them pick up noise too */
  private idleLevels() {
    for (const u of this.units) for (const id of u.spec.pins) { const p = u.model.pin(id); if (!p.out && p.drive.mode !== 'output') { const v = id === u.spec.heard || p.drive.mode === 'pullup' ? u.spec.volts : p.drive.mode === 'pulldown' ? 0 : u.model.noise(id, this.now / US), high = p.level ? v >= u.spec.low : v > u.spec.high; if (high !== p.level || this.now === 0) { p.level = high; this.tell(u, id, high) } } }
  }

  // ---- What the board asks for ----

  private onPin(u: Unit, pin: string, d: PinDrive, cycle: number) {
    if (u.spec.rgb && pin === u.spec.light) (u.glow ??= createGlow(u.board?.hz ?? 16e6)).pin(d.mode === 'output' && d.high, cycle)
    // The answer on SPI goes out at the moment of the other board's clock, not in this board's own time
    if (this.shifting === u) { const x = u.pins[pin]; x.drive = d; if (x.high) x.up += Math.max(0, this.at - x.since); x.since = Math.max(x.since, this.at); x.high = d.mode === 'input' ? u.model.pin(pin).level : d.high; u.model.drive(pin, d); this.shifted = true; return }
    const uno = u.model, x = u.pins[pin], c = cycle + u.lag, wired = !!uno.pin(pin).out
    this.acting = u; this.actAt = c
    const seen = this.scope || this.logic || this.tip; if (wired || seen) this.reach(c)
    const was = x.drive; x.drive = d
    if (x.high) x.up += Math.max(0, c - x.since); x.since = Math.max(x.since, c); x.high = d.mode === 'input' ? uno.pin(pin).level : d.high
    uno.drive(pin, d); this.lookSoon(u)
    if (!wired) { if (d.mode === 'pullup' || d.mode === 'pulldown') { const high = d.mode === 'pullup'; uno.pin(pin).level = high; this.tell(u, pin, high) } if (seen) this.watch(0); this.acting = null; return }
    if (was.mode !== d.mode) this.look()
    if (this.quick || seen) this.settle()
    this.acting = null
  }

  private readVolts(u: Unit, pin: string, cycle: number): number {
    const c = cycle + u.lag, uno = u.model, p = uno.pin(pin); this.lookSoon(u)
    if (!p.out) return p.drive.mode === 'pullup' ? u.spec.volts : p.drive.mode === 'pulldown' ? 0 : p.drive.mode === 'output' ? p.drive.volts ?? (p.drive.high ? u.spec.volts : 0) : uno.noise(pin, c / US)
    this.acting = u; this.actAt = c; const ok = this.reach(c); this.acting = null; if (!ok) return 0
    const n = this.circuit.nodeOf(this.circuit.nets.of(ref(u.part.id, pin)))!
    if (p.drive.mode === 'input' && this.circuit.floating(n) || this.strange.has(ref(u.part.id, pin))) return uno.noise(pin, c / US)
    // The chip compares with its own supply, whatever that really is
    const { volts } = u.spec; return this.circuit.v[n] / Math.max(1, uno.rail > volts * 1.1 ? volts : this.circuit.v[this.railNode(u)]) * volts
  }
  private railNode(u: Unit) { return this.circuit.nodeOf(this.circuit.nets.of(ref(u.part.id, u.spec.rail)))! }

  // ---- Time ----

  private get spec() { return this.units[0]?.spec ?? SPECS.uno }

  /** Go on until this cycle. In exact mode it can stop earlier, at the start of a new line, if `untilLine` is set. */
  run(until: number, untilLine = false): void {
    this.newLine = false; this.from = this.now
    while (this.now < until && !this.stuck && !(untilLine && this.newLine)) {
      let next = Math.min(until, this.nextTick, this.events[0]?.at ?? Infinity)
      const c = this.circuit
      if (c.dirty && !this.settle()) break
      if (this.quick && c.dynamic && !c.steady) next = Math.min(next, this.now + Math.max(1, Math.ceil(Math.min(this.h, this.wait, c.pace()) * HZ)))
      let u: Unit | null = null, other = Infinity
      for (const x of this.units) if (x.board) {
        if (x.dead !== !x.awake) this.sleepOrWake(x)
        if (!x.awake) { next = Math.min(next, Math.max(this.now + 1, x.wakeAt)); continue }
        const { clock } = x; if (!u) u = x; else if (clock < u.clock) { other = u.clock; u = x } else other = clock
      }
      const go = u ? Math.min(this.turn(u, other, next, untilLine && u === this.focus), other) : next
      this.now = Math.max(this.now, go)
      if (!this.reach(this.now)) break
      while (this.events.length && this.events[0].at <= this.now) {
        const e = this.events.shift()!; this.origin = e.at; e.do(); this.origin = -1
        if (c.dirty && !this.settle()) return
      }
      if (this.now >= this.nextTick) this.tick()
    }
  }

  /** The board that is furthest behind goes on */
  private turn(u: Unit, other: number, next: number, untilLine: boolean): number {
    if (other === Infinity && !u.later.length) return this.runBoard(u, next, untilLine)
    const { clock } = u; while (u.later.length && u.later[0].at <= clock) { const x = u.later.shift()!; if (x.do) x.do(); else this.tell(u, x.pin!, x.high!) }
    return this.runBoard(u, Math.min(next, other + this.ahead, u.later[0]?.at ?? Infinity), untilLine)
  }
  private runBoard(u: Unit, next: number, untilLine: boolean): number {
    const b = u.board!, { lag, lines } = u, exact = this.exact && u === this.focus, end = next - lag
    if (u.real) {
      const line = untilLine ? u.real.toLine(end) : (b.runUntil(end), exact ? u.real.line() : 0)
      lines!.put(line); if (untilLine && line && b.cycle + lag > this.from) this.newLine = true
      return b.cycle + lag
    }
    if (!exact && u.follow === 0) { b.runUntil(end); return b.cycle + lag }
    const first = this.events[0]
    while (b.cycle < end && (exact || u.follow > 0) && this.events[0] === first && !this.stuck) {
      if (lines!.see(b.pc) && untilLine && b.cycle + lag > this.from) { this.newLine = true; break }
      if (u.follow > 0) u.follow--
      b.runUntil(b.cycle + 1)
      if (this.quick && this.circuit.dirty) break
    }
    return b.cycle + lag
  }
  /** Follow the next instructions to see which line is running, but not too often */
  private lookSoon(u: Unit) {
    const now = u.board ? u.board.cycle + u.lag : 0
    if (this.exact && u === this.focus || u.follow || now < u.lookAt) return
    u.lookAt = now + LOOK_EVERY; if (u.real) { u.lines!.put(u.real.line()); return }
    u.follow = LOOK_FOR; u.board!.stop()
  }

  private sleepOrWake(u: Unit) {
    const b = u.board!
    if (u.dead) { u.awake = false; u.wakeAt = Infinity; b.reset(); for (const x of u.later.splice(0)) x.do?.(); return }
    if (u.wakeAt === Infinity) u.wakeAt = this.now + WAKE
    if (this.now >= u.wakeAt) { u.lag = this.now - b.cycle; u.awake = true; this.levels() }
  }

  private tick() {
    this.nextTick += TICK
    const c = this.circuit; c.endTick()
    for (const x of c.placed) x.model.tick?.(1 / 200)
    this.idleLevels(); this.swapped(); this.spike(); for (const u of this.units) { this.cannots(u); if (u.real) { if (u.awake) u.lines!.put(u.real.line()) } else if (u.lines && !(this.exact && u === this.focus)) { u.follow = LOOK_FOR; if (u.board && u.awake) u.lines.put(u.lines.lineAt(u.board.pc) || u.board.caller(u.lines.lineAt)) } }
    if (this.units.some(u => u.model.wired.some(p => p.drive.mode === 'input'))) for (let i = 1; i < 5; i++) this.after(i * 1000, () => this.levels(-1))
    if (c.dirty) this.settle()
  }

  private cannots(u: Unit) {
    if (u.answersAlone && this.units.length > 1) this.troubles.add(u.part, { kind: 'alone', level: 'warn', symptom: 'This board does not hear the other one on I2C.', explain: 'It runs on the stand-in chip, which can ask on I2C but cannot answer. The simulated ESP32 and ESP8266 can do both: switch them on under Export, on the page Build it for real. Or let this board ask with Wire.begin(), and let the other one answer with Wire.begin(8).' }, this.t)
    if (u.answersLate && u.asked) this.troubles.add(u.part, { kind: 'alone', level: 'warn', symptom: 'The other board gets an old answer.', explain: 'An ESP32 cannot let the other board wait on I2C. It sends what was ready before the question, and onRequest() only makes the next answer ready. Make the first one ready in setup() with Wire.slaveWrite(), and a new one when a value changes. A real ESP32 does the same.' }, this.t)
    if (u.sendsAlone && this.t > 1 && !this.units.some(x => x !== u && x.board?.air)) this.troubles.add(u.part, { kind: 'alone', level: 'warn', symptom: 'Nobody hears what this board sends.', explain: 'ESP-NOW goes from one board to another, and there is only one board here. Your program runs, but it says that the message arrived even though nobody was there. Try this one with two real boards.' }, this.t)
    if (this.t - u.noPage < 3) this.troubles.add(u.part, { kind: 'no-page', level: 'warn', symptom: 'The web page did not open.', explain: 'Check the address and the internet connection. Some sites do not let other pages read them. Then open Instruments, Blocked page, and paste the text of the page there.' }, this.t)
    if (u.heap && !u.over && (u.board?.room(u.heap) ?? Infinity) < SPARE) u.fullAt = this.t
    if (this.t - u.fullAt < 5) this.troubles.add(u.part, { kind: 'memory', level: 'warn', ...(u.over ? { symptom: 'The program ran out of memory.', explain: 'The board now does strange things, or starts again and again. Look for a function that calls itself without end, or for a very large list. A real board does the same.' }
      : { symptom: 'The memory of the board is almost full.', explain: 'Soon the program loses text or does strange things, as on a real board. Look for a String that grows each time, such as text += "x" in loop, and make it empty again: text = "".' }) }, this.t)
    for (const [pin, why] of u.cannot) this.troubles.add(u.part, {
      kind: 'wrong-pin', level: 'warn', pin, ...(why === 'output' ? { symptom: `Pin ${pin} cannot switch anything.`, explain: `Pin ${pin} of this board can only listen. Move the wire to another pin, like 4 or 5, and change the number in the code.` }
        : why === 'analog' ? { symptom: `Pin ${pin} cannot measure.`, explain: `analogRead does not work on pin ${pin}. Use ${MEASURES[u.spec.type as 'esp32'] ?? 'A0'} instead.` }
          : { symptom: `Pin ${pin} cannot measure now.`, explain: `Wi-Fi uses the same part of the chip, so analogRead gives 0 on this pin. Use pin 32, 33, 34 or 35 instead.` }),
    }, this.t)
  }

  /** The screens and sensors whose two bus wires reach the pins that the board talks on */
  private bus(u: Unit): BoardHost['bus'] {
    let now: OnBus | null = null, far: Unit | null = null
    const wires = (x: Unit) => x.board && 'wire' in x.board ? x.board.wire as [string, string] : x.spec.wire ?? ['A4', 'A5']
    const find = (address: number) => { const mine = wires(u); return this.units.find(x => x !== u && x.awake && x.board?.answers?.listens(address) && wires(x).every((pin, i) => !!pin && !!mine[i] && this.nets.joined(ref(x.part.id, pin), ref(u.part.id, mine[i])) && !this.strange.has(ref(x.part.id, pin)))) ?? null }
    const other = (address: number): BusTalk | null => {
      const v = find(address)
      if (!v) return null
      const ask = (a: Ask, at = 0) => { if (v.awake) this.put(v, { at: u.clock + Math.max(this.ahead, at), do: () => v.board!.answers!.hear(a) }); else if (a.do === 'give') a.reply(0xff); else if (a.do !== 'end') a.reply(false) }
      const back = <T>(reply: (x: T) => void) => (x: T) => { this.put(u, { at: Math.max(u.clock, v.clock + this.ahead), do: () => reply(x) }); u.board!.stop() }
      return { call: (address, write, at, reply) => ask({ do: 'call', address, write, reply: back(reply) }, at), write: (value, at, reply) => ask({ do: 'byte', value, reply: back(reply) }, at), read: (more, bit, reply) => { v.asked = true; ask({ do: 'give', more, bit, reply: back(reply) }) }, end: again => ask({ do: 'end', again }) }
    }
    // The simulated ESP asks and wants the answer at once, so the other board runs on until its program has given it
    const atOnce = <T>(no: T, ask: (reply: (x: T) => void) => Ask): T => {
      const b = far!.board!, was = [this.acting, this.actAt] as const, last = b.cycle + PATIENCE; let got: { x: T } | null = null
      b.answers!.hear(ask(x => { got = { x } })); while (!got && b.cycle < last) b.runUntil(b.cycle + 10 * US);
      [this.acting, this.actAt] = was; return got ? (got as { x: T }).x : no
    }
    const end = (again = false) => { far?.board?.answers?.hear({ do: 'end', again }); far = null }
    return {
      other, end: () => end(),
      open: (address, write) => {
        end(!!far && find(address) === far); if (u.real && (far = find(address))) { if (atOnce<boolean>(false, reply => ({ do: 'call', address, write, reply }))) return true; far = null }
        const wire = wires(u), on = (id: string, pin: string, to: string) => !!to && this.nets.joined(ref(id, pin), ref(u.part.id, to))
        this.reach(u.board!.cycle + u.lag)
        now = this.circuit.placed.find(({ part, model: m }) => m.bus && m.bus.address() === address && m.bus.ready() && on(part.id, m.bus.sda, wire[0]) && on(part.id, m.bus.scl, wire[1]))?.model.bus ?? null
        now?.open?.(); return !!now && (write || !!now.read)
      },
      write: b => { if (far) atOnce<boolean>(false, reply => ({ do: 'byte', value: b, reply })); else now?.write(b) },
      read: () => far ? (far.asked = true, atOnce(0xff, reply => ({ do: 'give', more: true, bit: 0, reply }))) : now?.read?.() ?? 0xff,
    }
  }

  private sounds: NonNullable<Frame['sounds']> = []
  /** Sound that the board sends over I2S: for each speaker with its data wire on that pin */
  private sound(u: Unit, [data, bit, word]: string[], rate: number, samples: Int16Array) {
    for (const { part, model: m } of this.circuit.placed) {
      const s = m.sound, on = (pin: string, to: string) => !!to && this.nets.joined(ref(part.id, pin), ref(u.part.id, to))
      if (s && on(s.data, data) && s.hear(rate, samples, on(s.bit, bit), on(s.word, word))) this.sounds.push({ id: part.id, rate, samples: samples.slice(-MOST_SOUND) }); if (this.sounds.length > MOST_PIECES) this.sounds.shift()
    }
  }

  /** TRIG and ECHO on each other's pins: the board sends to ECHO and listens to TRIG */
  private swapped() {
    for (const x of this.project.parts) if (x.type === 'hcsr04') for (const u of this.units) {
      const mode = (pin: string) => this.nets.groups[this.nets.of(ref(x.id, pin))].map(splitRef).filter(([id, q]) => id === u.part.id && u.pins[q]).map(([, q]) => u.pins[q].drive.mode)[0]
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
    this.reach(this.now); this.controls[`${part}.${id}`] = value; if (id.startsWith('touch')) this.units.find(u => u.part.id === part)?.board?.touch?.(+id.slice(5), !!value); this.models.get(part)?.control?.(id); this.circuit.dirty = true
  }
  controlOf(name: string): number | boolean | undefined {
    if (name in this.controls) return this.controls[name]
    const i = name.indexOf('.'), part = partOf(this.project, name.slice(0, i)); return part && defaultOf(part, name.slice(i + 1))
  }
  /** `board`: its id. Left out for the first one. */
  serial(text: string, board?: string) { const u = board ? this.units.find(u => u.part.id === board) : this.units[0]; if (u) u.heard = true; u?.board?.serialIn(new TextEncoder().encode(text)) }
  /** Something that a person does on the phone */
  phone(what: PhoneDo) { this.net?.board?.phone?.(what) }
  /** The page that the board asked for: the number of the answer, how long it is, and its words */
  page(code: number, body: Uint8Array) {
    const u = this.asking ?? this.net, next = this.asked.shift(); this.asking = null; if (code < 0 && u) u.noPage = this.t
    u?.board?.netIn?.(1, Uint8Array.from([code & 255, code >> 8 & 255, body.length & 255, body.length >> 8, ...body])); if (next) this.ask(next.u, next.text)
  }
  /** The page opens one at a time. A new wish of the same board takes the place of its old one. */
  private ask(u: Unit, text: string) {
    if (this.asking && this.asking !== u) { this.asked = [...this.asked.filter(x => x.u !== u), { u, text }]; return }
    this.asking = u; this.options.net!(1, text)
  }
  /** A connection from one board to another. Everything arrives a moment later, like on the pins. */
  private join(u: Unit, x: Unit, port: number, me: Pipe, who: string): Pipe {
    let far: Pipe | null = null
    const via = (from: Unit, to: Unit, end: () => Pipe | null): Pipe => { const send = (what: (p: Pipe) => void) => this.put(to, { at: from.clock + this.ahead, do: () => { const p = end(); if (p) what(p) } }); return { open: () => send(p => p.open()), hear: b => send(p => p.hear(b)), end: () => send(p => p.end()) } }
    this.put(x, { at: u.clock + this.ahead, do: () => { far = x.board!.called!(port, via(x, u, () => me), who) } }); return via(u, x, () => far)
  }
  /** Somebody opens a page of the board */
  visit(text: string, type?: string) { if (type && this.net?.board?.visitWith) return this.net?.board.visitWith(text, type); const b = new TextEncoder().encode(text); this.net?.board?.netIn?.(2, Uint8Array.from([b.length & 255, b.length >> 8, ...b])) }
  /** A page of the board opens a WebSocket or a stream of events, says something, or closes it */
  socket(what: SocketDo, id: number, text?: string | Uint8Array, port?: number) { if ((what === 'open' || what === 'stream') && this.net) this.held.set(id, this.net); const u = this.held.get(id) ?? this.net; if (what === 'close') this.held.delete(id); if (u?.board?.socket) u.board.socket(what, id, text, port); else if (what !== 'close') this.options.socket?.({ id, is: 'close' }) }
  /** A sketch can send thousands of messages a second. The page only shows some. */
  private toldAt = 0; private told = 0
  /** Somebody else sends a message */
  message(topic: string, text: string) { for (const u of this.units) u.messages.send(topic, text) }
  /** The reset button of every board */
  reset() { for (const u of this.units) u.board?.reset() }
  /** The board whose code is on the screen: its lines are followed one by one */
  lookAt(board: string) { const was = this.net; this.focus = this.units.find(u => u.part.id === board) ?? this.focus; if (was !== this.net) this.options.phone?.(this.net?.view ?? null) }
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
    const at = this.nets.groups[this.nets.of(r)] ?? [], board = this.units.find(u => at.some(x => splitRef(x)[0] === u.part.id))?.part ?? this.units[0]?.part, own = (this.nets.groups[this.nets.of(r)] ?? []).map(x => partOf(this.project, splitRef(x)[0])).filter(x => x && !isBoard(x.type) && PARTS[x.type]?.pins.some(q => q.id === 'VCC') && PARTS[x.type].pins.some(q => q.id === 'GND') && PARTS[x.type].props.every(q => q.id !== 'ohms')).map(x => this.voltsAt(ref(x!.id, 'VCC')) - this.voltsAt(ref(x!.id, 'GND')))
    const top = Math.max(0, ...own); if (top > 1) return top
    const rail = board ? this.voltsAt(ref(board.id, SPECS[board.type as BoardSpec['type']].rail)) : 0; if (rail > 1) return rail
    return Math.max(0, ...this.project.parts.filter(x => x.type === 'battery9v' || x.type === 'supply').map(x => this.voltsAt(ref(x.id, '+')) - this.voltsAt(ref(x.id, '-'))))
  }
  /** How to read each point quickly, time after time */
  private lineOf(): (Line | null)[] {
    return this.points.map(r => r ? this.lineAt(r) : null)
  }
  private lineAt(r: Ref): Line {
    const { circuit: c } = this, n = c.nodeOf(c.nets.of(r)), pin = this.lonePin(this.nets.of(r)); return { read: n !== undefined ? () => c.v[n] : () => this.voltsAt(r), loose: () => n !== undefined ? c.floating(n) : !pin || pin.drive.mode === 'input' }
  }
  /** Tell the board which of its pins matter to somebody */
  private show() {
    for (const u of this.units) if (u.board) {
      const at = (r: Ref | null | undefined) => r ? (this.nets.groups[this.nets.of(r)] ?? []).map(splitRef).filter(([id]) => id === u.part.id).map(([, q]) => q) : []
      u.board.show(new Set([this.scope?.set.a, this.scope?.set.b, this.tipAt, ...this.points].flatMap(at)), new Set(u.model.wired.map(p => p.id)))
    }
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
    const pin = this.lonePin(this.nets.of(r)); return pin ? pin.drive.volts ?? (pin.drive.mode !== 'input' && pin.high ? pin.u.model.rail : 0) : 0
  }
  /** The board pin on a net that has no other parts */
  private lonePin(group: number) { for (const r of this.nets.groups[group] ?? []) { const [id, q] = splitRef(r), u = this.units.find(u => u.part.id === id); if (u?.pins[q]) return { u, id: q, drive: u.pins[q].drive, high: u.pins[q].high } } return null }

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
    const { circuit: c, now } = this, span = Math.max(1, now - this.frameAt), all = new Map<string, Record<string, PinState>>(), parts: Record<string, PartState> = {}, amps: Record<string, number> = {}
    c.endFrame()
    for (const u of this.units) {
      const pins: Record<string, PinState> = {}; all.set(u.part.id, pins)
      for (const id of u.spec.pins) { const x = u.pins[id]; if (x.high) x.up += Math.max(0, now - x.since); x.since = Math.max(x.since, now); pins[id] = { mode: x.drive.mode, high: x.high, duty: Math.min(1, x.up / span) }; x.up = 0 }
      const l = pins[u.spec.light]; if (u.glow) { u.model.lights.L = u.glow.level; u.model.lights.rgb = u.glow.colour } else u.model.lights.L = l.mode === 'output' ? u.spec.lit ? l.duty : 1 - l.duty : 0; u.model.lights.TX = u.bytes.length ? 1 : 0; u.model.lights.RX = u.heard ? 1 : 0
    }
    for (const x of c.placed) { parts[x.part.id] = x.model.read(); const m = x.model.main?.(); if (m) amps[x.part.id] = m.frameAmps }
    const into = new Map<Ref, number>()
    for (const x of c.paths) {
      if (x.part === 'meter') { amps.meter = x.frameAmps; if (this.meter) { into.set(this.meter.between[0], (into.get(this.meter.between[0]) ?? 0) + x.frameAmps); into.set(this.meter.between[1], (into.get(this.meter.between[1]) ?? 0) - x.frameAmps) } continue }
      if (x.pinA) { const r = ref(x.part, x.pinA); into.set(r, (into.get(r) ?? 0) + x.frameAmps) }
      if (x.pinB) { const r = ref(x.part, x.pinB); into.set(r, (into.get(r) ?? 0) - x.frameAmps) }
    }
    const loose = new Map<number, number>()
    for (const u of this.units) for (const p of u.model.wired) if (p.drive.mode === 'input' && p.id !== u.spec.heard) {
      const n = c.nodeOf(c.nets.of(ref(u.part.id, p.id)))!
      if (c.floating(n)) { let s = 0; for (let i = 0; i < 16; i++) s += u.model.noise(p.id, (now - span * (i + hash(i, now)) / 16) / US); loose.set(this.nets.of(ref(u.part.id, p.id)), s / 16) }
    }
    const volts = this.stuck ? [] : this.nets.groups.map((g, i) => {
      const noise = loose.get(i); if (noise !== undefined) return noise
      const n = c.nodeOf(c.nets.of(g[0])); if (n !== undefined) return c.frameMean[n]
      const pin = this.lonePin(i); if (!pin) return 0; const now = all.get(pin.u.part.id)![pin.id]; return pin.drive.volts ?? (now.mode !== 'input' ? now.duty * pin.u.model.rail : 0)
    })
    const said = this.units.map(u => { const serial = u.text.decode(Uint8Array.from(u.bytes), { stream: true }); u.bytes = []; u.heard = false; return { line: u.lines?.now ?? null, trail: u.lines?.trail() ?? [], pins: all.get(u.part.id)!, serial } })
    this.frameAt = now
    const f: Frame = { t: this.t, speed: 1, ...said[0] ?? { line: null, trail: [], pins: {}, serial: '' }, parts, volts, wires: this.stuck ? {} : this.flow(into), amps: this.stuck ? {} : amps, faults: this.faults() }
    if (said.length > 1) f.boards = Object.fromEntries(this.units.map((u, i) => [u.part.id, said[i]]))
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
