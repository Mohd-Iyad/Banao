// The circuit of one project: nets become engine nodes, part models add devices between them, and every reading is averaged over time.
import type { Kit, Model, Terminal, Trouble } from '../parts/models/types'
import { MODELS } from '../parts/models'
import type { Nets } from '../model/nets'
import { type Part, type Project, type Ref, ref, splitRef } from '../model/types'
import { isDigital, type PartDef } from '../parts/def'
import { boardOf, codePin, isBoard, powerPin, isBread } from '../parts/boards'
import type { Bjt, Capacitor, CircuitEngine, Diode, Inductor, Mosfet, Node, OpAmp, Resistor, Source } from './circuit/types'
import { createEngine } from './circuit/engine'

type Kind = 'resistor' | 'source' | 'diode' | 'capacitor' | 'inductor' | 'bjt' | 'mosfet' | 'opamp'
/** Too small a voltage to open a diode */
const APART = 1e6
export const PROBE_VOLTS = 0.2, PROBE_OHMS = 1000
/** Above this a resistor does not count as a connection */
const NOTHING = 5e6

/** One path for current between two terminals of a part. Sums are kept for the tick (5 ms) and for the frame. */
export class Path {
  amps = 0; last = 0
  charge = 0; energy = 0; frameCharge = 0
  meanAmps = 0; meanWatts = 0; frameAmps = 0
  constructor(readonly kind: Kind | 'base', readonly dev: unknown, readonly a: Node, readonly b: Node, readonly part: string, readonly pinA: string | null, readonly pinB: string | null, readonly get: () => number) {}
}

export interface Host {
  readonly us: number
  readonly clock: number
  readonly keep?: Map<string, unknown>
  after(us: number, what: () => void): void
  control(part: string, id: string): number
  trouble(part: string, t: Trouble): void
}
export interface Placed { part: Part; model: Model; kit: Kit }


/** Rounds in which parts may react to each other, before the gates of chips are counted */
const ROUNDS = 12
const isChip = (d: PartDef) => d.group === 'Chips' || isDigital(d)

export class Circuit {
  readonly engine: CircuitEngine = createEngine()
  readonly paths: Path[] = []
  readonly placed: Placed[] = []
  /** Volts now, summed over the tick and over the frame, and averages, by node */
  v = new Float64Array(1); private sum = new Float64Array(1); private frameSum = new Float64Array(1); private before = new Float64Array(1)
  mean = new Float64Array(1); frameMean = new Float64Array(1); peak = new Float64Array(1)
  private tickTime = 0; private frameTime = 0
  private nodes = new Map<number, Node>()
  private links: Path[][] = []
  private fresh = true
  /** Something changed and the circuit has to be solved again */
  dirty = true
  /** Nothing moves any more, so time can pass without steps */
  steady = false
  private reactors: { model: Model; part: Part; gates: number }[]; private gates: number; private last = ''
  /** A chip in a loop that never comes to rest, or null: then the volts are only one of several answers */
  restless: string | null = null
  private movers: Model[]; private pacers: Model[]
  private seen = new Int32Array(1); private mark = 0; private stack: Node[] = []

  /** `probe`: power off, with only an ohmmeter's own small voltage between these two pins */
  constructor(private project: Project, defs: Record<string, PartDef>, readonly nets: Nets, private host: Host, models: Map<string, Model>, private extra?: { probe?: [Ref, Ref]; meter?: [Ref, Ref] | null }) {
    const p = project, types = new Map(p.parts.map(x => [x.id, x.type])), ground = groundRef(p)
    if (ground) this.nodes.set(nets.of(ground), 0)
    // The boards come last: they only drive pins that something is connected to
    const order = [...p.parts.filter(x => !isBoard(x.type)), ...p.parts.filter(x => isBoard(x.type))]
    const shell = (part: Part) => { const kit = this.kit(part, defs[part.type], types, !!extra?.probe); const model = models.get(part.id)!; this.placed.push({ part, model, kit }); return () => model.build(kit) }
    for (const part of order) if (models.has(part.id)) shell(part)()
    // A board with a GND of its own: held near 0 V, so weakly that nothing can work through it
    if (!extra?.probe) for (const x of order) if (isBoard(x.type) && models.has(x.id)) { const n = this.at(ref(x.id, 'GND.1')); if (n) this.engine.resistor(n, 0, APART) }
    if (extra?.meter) { const [a, b] = extra.meter; this.add('resistor', this.engine.resistor(this.at(a), this.at(b), 0.05), this.at(a), this.at(b), 'meter', 'a', 'b', d => this.engine.amps(d)) }
    if (extra?.probe) {
      for (const x of this.paths) if (x.kind === 'source') (x.dev as Source).on = false
      const [a, b] = extra.probe; this.add('source', this.engine.source(this.at(a), this.at(b), PROBE_VOLTS, PROBE_OHMS), this.at(a), this.at(b), 'meter', 'a', 'b', d => d.amps)
    }
    const n = Math.max(1, this.count)
    this.v = new Float64Array(n); this.sum = new Float64Array(n); this.frameSum = new Float64Array(n); this.before = new Float64Array(n)
    this.mean = new Float64Array(n); this.frameMean = new Float64Array(n); this.peak = new Float64Array(n); this.seen = new Int32Array(n)
    this.links = Array.from({ length: n }, () => [])
    for (const x of this.paths) { this.links[x.a].push(x); this.links[x.b].push(x) }
    this.reactors = this.placed.filter(x => x.model.react).map(({ model, part }) => ({ model, part, gates: isChip(defs[part.type]) ? Math.ceil(defs[part.type].pins.length / 2) : 0 })); this.gates = this.reactors.reduce((n, x) => n + x.gates, 0); this.movers = this.placed.map(x => x.model).filter(m => m.step); this.pacers = this.placed.map(x => x.model).filter(m => m.pace)
  }

  private count = 1
  private newNode(): Node { const n = this.engine.node(); this.count = Math.max(this.count, n + 1); return n }
  /** The node of a net, made when the first device touches it */
  private at(r: Ref): Node { const g = this.nets.of(r); let n = this.nodes.get(g); if (n === undefined) this.nodes.set(g, n = this.newNode()); return n }
  nodeOf(group: number): Node | undefined { return this.nodes.get(group) }
  get dynamic() { return this.engine.dynamic || this.pacers.length > 0 && this.pace() < Infinity }
  /** Seconds that the next step may take, so that it ends where a signal generator needs it */
  pace(): number { let s = Infinity; for (const m of this.pacers) s = Math.min(s, m.pace!()); return s }

  private add<D>(kind: Kind | 'base', dev: D, a: Node, b: Node, part: string, pinA: string | null, pinB: string | null, get: (d: D) => number): Path & { dev: D } {
    const x = new Path(kind, dev, a, b, part, pinA, pinB, () => get(dev)); this.paths.push(x); return x as Path & { dev: D }
  }

  private kit(part: Part, def: PartDef, types: Map<string, string>, probe: boolean): Kit {
    const { nets, engine: e, host } = this, id = part.id, self = this
    const node = (t: Terminal) => typeof t === 'number' ? t : self.at(ref(id, t)), name = (t: Terminal) => typeof t === 'number' ? null : t
    const group = (pin: string) => nets.groups[nets.of(ref(id, pin))] ?? []
    const inside = (pin: string) => def.joined?.find(g => g.includes(pin)) ?? [pin]
    const outside = (pin: string) => group(pin).map(splitRef).filter(([o, q]) => !isBread(types.get(o)) && !(o === id && inside(pin).includes(q)))
    const rail = (g: Ref[]) => g.some(r => { const [o, q] = splitRef(r), t = types.get(o); return isBoard(t) ? !codePin(t, q) : t === 'battery9v' || t === 'supply' || t === 'siggen' && q === '-' })
    const around = (g: Ref[], from: string): string[] => rail(g) ? [] : g.map(splitRef).filter(([o]) => o !== from && o !== id && !isBread(types.get(o)))
      .flatMap(([o, q]) => [types.get(o)!, ...(types.get(o) === 'resistor' && from === id ? around(nets.groups[nets.of(ref(o, q === '1' ? '2' : '1'))], o) : [])])
    return {
      id,
      prop: k => part.props?.[k] ?? def.props.find(x => x.id === k)?.default ?? 0,
      control: k => host.control(id, k),
      // An ammeter counts as a connection: it may have taken the place of the pin's only wire
      used: pin => outside(pin).length > 0 || !!self.extra?.meter?.some(m => nets.joined(m, ref(id, pin))),
      joined: (a, b) => nets.joined(ref(id, a), ref(id, b)),
      present: (...kinds) => [...types.values()].some(t => kinds.includes(t)),
      power: volts => powerPin(boardOf(this.project)?.type, volts),
      floating: t => self.floating(node(t)),
      neighbours: pin => [...new Set(around(group(pin), id))],
      node: () => self.newNode(),
      volts: t => self.v[node(t)],
      meanVolts: t => self.mean[node(t)],
      resistor: (a, b, ohms) => self.add<Resistor>('resistor', e.resistor(node(a), node(b), ohms), node(a), node(b), id, name(a), name(b), d => e.amps(d)),
      source: (pos, neg, volts, ohms, limit) => self.add<Source>('source', e.source(node(pos), node(neg), volts, ohms, limit), node(pos), node(neg), id, name(pos), name(neg), d => -d.amps),
      diode: (a, k, o) => self.add<Diode>('diode', e.diode(node(a), node(k), o), node(a), node(k), id, name(a), name(k), d => d.amps),
      capacitor: (a, b, farads) => probe
        ? self.add<Capacitor>('capacitor', { a: 0, b: 0, farads, volts: 0, amps: 0 }, node(a), node(b), id, name(a), name(b), () => 0)
        : self.add<Capacitor>('capacitor', e.capacitor(node(a), node(b), farads), node(a), node(b), id, name(a), name(b), d => d.amps),
      inductor: (a, b, henries, ohms) => self.add<Inductor>('inductor', e.inductor(node(a), node(b), henries, ohms), node(a), node(b), id, name(a), name(b), d => d.amps + d.leak),
      bjt: (c, b, em, o) => {
        const dev = e.bjt(node(c), node(b), node(em), o)
        self.add<Bjt>('base', dev, node(b), node(em), id, name(b), name(em), d => d.ib)
        return self.add<Bjt>('bjt', dev, node(c), node(em), id, name(c), name(em), d => d.ic)
      },
      mosfet: (d, g, s, o) => { node(g); return self.add<Mosfet>('mosfet', e.mosfet(node(d), node(g), node(s), o), node(d), node(s), id, name(d), name(s), x => x.id) },
      opamp: (p, n, out, vp, vn, gain) => {
        const dev = e.opamp(node(p), node(n), node(out), node(vp), node(vn), gain)
        self.add<OpAmp>('opamp', dev, node(vp), node(out), id, name(vp), name(out), d => Math.max(0, d.amps))
        return self.add<OpAmp>('opamp', dev, node(out), node(vn), id, name(out), name(vn), d => Math.max(0, -d.amps))
      },
      touch: () => { self.dirty = true },
      get us() { return host.us },
      clock: host.clock,
      keep: <T>(name: string, make: () => T): T => { const k = `${id}.${name}`; if (host.keep?.has(k)) return host.keep.get(k) as T; const v = make(); host.keep?.set(k, v); return v },
      after: (us, what) => host.after(us, what),
      trouble: t => host.trouble(id, t),
    }
  }

  private pull() {
    const { engine, v, paths } = this
    for (let i = 1; i < v.length; i++) v[i] = engine.volts(i)
    for (const x of paths) x.amps = x.get()
  }

  /** Solve at this instant, letting the parts react to the answer. False if it cannot be solved. */
  settle(): boolean {
    let again = true, chips = false; this.engine.time = this.host.us * 1e-6; this.restless = null
    for (let round = 0; again; round++) {
      this.engine.touch()
      if (!this.engine.solve()) return false
      this.pull()
      // Some supplies never come to rest. The last answer must still fit what the parts were set to.
      if (round >= ROUNDS && !chips) break
      // A change may have to pass every gate of every chip. After that, the chips only chase each other.
      if (round >= ROUNDS + this.gates) { this.restless = this.last; break }
      again = chips = false
      for (const x of this.reactors) if (x.model.react!()) { again = true; if (x.gates) { chips = true; this.last = x.part.id } }
    }
    this.dirty = this.steady = false
    if (this.dynamic) for (let i = 1; i < this.v.length; i++) if (Math.abs(this.v[i]) > this.peak[i]) this.peak[i] = Math.abs(this.v[i])
    return true
  }

  /** Let time pass with nothing changing */
  idle(dt: number) {
    const { v, sum } = this
    for (let i = 1; i < v.length; i++) sum[i] += v[i] * dt
    for (const x of this.paths) { const q = x.amps * dt; x.charge += q; x.energy += q * (v[x.a] - v[x.b]) }
    this.tickTime += dt
    this.move(dt)
  }
  private move(dt: number) { for (const m of this.movers) if (m.step!(dt)) this.steady = false }

  /** One time step of a circuit with capacitors, coils or motors. False if it cannot be solved. */
  step(dt: number): boolean {
    const { v, before, sum, paths } = this
    before.set(v)
    for (const x of paths) x.last = x.amps
    this.engine.time = this.host.us * 1e-6
    if (!this.engine.step(dt)) return false
    this.pull()
    let most = 0
    for (let i = 1; i < v.length; i++) {
      const d = Math.abs(v[i] - before[i]), a = Math.abs(v[i]); if (d > most) most = d; if (a > this.peak[i]) this.peak[i] = a
      sum[i] += (v[i] + before[i]) / 2 * dt
    }
    for (const x of paths) {
      const q = x.kind === 'capacitor' ? (x.dev as Capacitor).farads * (v[x.a] - v[x.b] - before[x.a] + before[x.b]) : (x.amps + x.last) / 2 * dt
      const d = Math.abs(x.amps - x.last); if (d > most) most = d
      x.charge += q; x.energy += (x.amps * (v[x.a] - v[x.b]) + x.last * (before[x.a] - before[x.b])) / 2 * dt
    }
    this.tickTime += dt
    this.steady = dt > 2e-4 && most < 1e-7 && !(this.pacers.length && this.pace() < Infinity)
    this.move(dt)
    let changed = false
    for (const x of this.reactors) if (x.model.react!()) changed = true
    if (changed) this.dirty = true
    return true
  }
  /** Volts at the start of the last step */
  was(n: Node) { return this.before[n] }

  /** Close the tick: work out its averages and start new sums */
  endTick() {
    const t = this.tickTime
    this.frameTime += t
    for (let i = 1; i < this.v.length; i++) { this.mean[i] = t > 0 ? this.sum[i] / t : this.v[i]; this.frameSum[i] += this.sum[i]; this.sum[i] = 0 }
    for (const x of this.paths) {
      x.meanAmps = t > 0 ? x.charge / t : x.amps; x.meanWatts = t > 0 ? x.energy / t : 0
      x.frameCharge += x.charge; x.charge = x.energy = 0
    }
    this.tickTime = 0
  }
  /** Same for the frame. The tick goes on: what this frame already counted of it is taken off the next one. */
  endFrame() {
    const t = this.frameTime + this.tickTime
    for (let i = 1; i < this.v.length; i++) { this.frameMean[i] = t > 0 ? (this.frameSum[i] + this.sum[i]) / t : this.v[i]; this.frameSum[i] = -this.sum[i] }
    for (const x of this.paths) { x.frameAmps = t > 0 ? (x.frameCharge + x.charge) / t : x.amps; x.frameCharge = -x.charge }
    this.frameTime = -this.tickTime
  }

  /** True if nothing holds this node at a voltage: every way to ground is open */
  floating(from: Node): boolean {
    if (from === 0) return false
    const { seen, links, stack } = this, mark = ++this.mark
    stack.length = 0; stack.push(from); seen[from] = mark
    while (stack.length) {
      const n = stack.pop()!
      for (const x of links[n]) {
        const o = x.a === n ? x.b : x.a
        if (seen[o] === mark || !this.joins(x)) continue
        if (o === 0) return false
        seen[o] = mark; stack.push(o)
      }
    }
    return true
  }
  private joins(x: Path): boolean {
    const d = x.dev as { ohms: number; on: boolean; open: boolean }
    switch (x.kind) {
      case 'resistor': return d.ohms < NOTHING
      case 'source': return d.on && d.ohms < NOTHING
      case 'capacitor': case 'inductor': return true
      case 'diode': case 'base': return Math.abs(x.amps) > 1e-7
      case 'bjt': return Math.abs(x.amps) > 1e-7 || Math.abs((x.dev as Bjt).ib) > 1e-6
      case 'mosfet': { const m = x.dev as Mosfet, s = m.type === 'n' ? 1 : -1; return !m.open && (Math.abs(x.amps) > 1e-7 || s * (this.v[m.g] - this.v[m.s]) > m.vth) }
      case 'opamp': return this.v[(x.dev as OpAmp).vp] - this.v[(x.dev as OpAmp).vn] > 2
    }
  }

  /** Capacitor voltages and coil currents, in the order they were made, to carry over when the circuit is rebuilt */
  charges(): number[] { return this.paths.flatMap(x => x.kind === 'capacitor' ? [(x.dev as Capacitor).volts] : x.kind === 'inductor' ? [(x.dev as Inductor).amps] : []) }
  setCharges(q: number[]) { let i = 0; for (const x of this.paths) if (x.kind === 'capacitor') (x.dev as Capacitor).volts = q[i++] ?? 0; else if (x.kind === 'inductor') (x.dev as Inductor).amps = q[i++] ?? 0 }
}

/** What the voltages are measured from: the board's GND, or else the - of the first supply */
export function groundRef(p: Project): Ref | null {
  const board = boardOf(p); if (board) return ref(board.id, 'GND.1')
  const s = p.parts.find(x => x.type === 'battery9v' || x.type === 'supply' || x.type === 'siggen'); return s ? ref(s.id, '-') : null
}

/** One model for each part that has one */
export function makeModels(p: Project, defs: Record<string, PartDef>): Map<string, Model> {
  const m = new Map<string, Model>()
  for (const part of p.parts) {
    if (!defs[part.type] || !MODELS[part.type]) continue
    m.set(part.id, MODELS[part.type]())
  }
  return m
}
