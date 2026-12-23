// Our own circuit solver: nodal analysis with Newton iterations, and a two-stage implicit method for time.
//
// GMIN (1e-12 S, linear.ts) leaks from every node to ground, so a floating node or island always has an answer:
// near 0 V, or near whatever feeds it through a leaky part. Those volts mean nothing in real life; the caller must
// find floating inputs from the wiring.
import { BjtPart, CapacitorPart, DiodePart, InductorPart, MosfetPart, OpAmpPart, ResistorPart, SPARK_G, SPARK_VOLTS, SourcePart, siemens, type Sys } from './devices'
import { Reduction, Shape, factor, pivoted, substitute } from './linear'
import type { CircuitEngine, Node, Resistor } from './types'

/** The time method: each step solves twice, both times over G * h. Second order, and it damps fast transients. */
const G = 1 - Math.SQRT1_2
/** Shortest inner steps: coils must show their spikes, capacitors may jump */
const H_COIL = 2e-8
const H_CAP = 1e-6
/** A coil current this small beside the biggest one it ever had needs no fine steps */
const FAINT = 1e-3
/** A short moment, to find a way into a difficult instant */
const SOFT = 1e-4
/** After this many inner steps in one call, spread the rest evenly so the call always ends soon */
const MANY = 30
/** Give up on one way of solving after this many iterations */
const ROUNDS = 200
/** Iterations that one call may spend on the slow ways of solving. Halved after each call in a row that fails, down to an eighth. */
const WORK = 500
/** Iterations before it starts to look for circles */
const CALM = 14
/** Answers kept for circuits that switch between the same few states, such as LEDs on PWM pins */
const KEEP = 256

class Engine implements CircuitEngine {
  private nodes = 0
  private resistors: ResistorPart[] = []
  private sources: SourcePart[] = []
  private plain: SourcePart[] = []
  private limited: SourcePart[] = []
  private diodes: DiodePart[] = []
  private bjts: BjtPart[] = []
  private mosfets: MosfetPart[] = []
  private opamps: OpAmpPart[] = []
  private caps: CapacitorPart[] = []
  private coils: InductorPart[] = []

  private red!: Reduction
  private m = 0
  private y!: Sys
  /** Conductances the kept elimination was made with */
  private used = new Float64Array(0)
  private base = new Float64Array(0)
  private leak = new Float64Array(0)
  private rhs = new Float64Array(0)
  /** Base plus the parts that change with time, for the present stage length */
  private stage = new Float64Array(0)
  private stageGh = -1
  private stageRhs = new Float64Array(0)
  private leakNow = new Float64Array(0)
  private plainRhs = new Float64Array(0)
  private anchor = new Float64Array(0)
  private before = new Float64Array(0)
  private diag = new Float64Array(0)
  private order = new Int32Array(0)
  /** Where the matrix can be anything but zero */
  private shape!: Shape
  /** The kept factors belong to `shape`, not to an order found on the way */
  private plainOrder = false
  private kept = false
  private rounds = 0
  private work = 0
  private hard = false
  /** Calls in a row that failed, at most 3 */
  private trouble = 0
  /** No node can be further from 0 V than this */
  private most = 0
  private good = new Float64Array(0)
  private v = new Float64Array(1)
  private vNew = new Float64Array(1)

  time = 0
  /** Sources whose volts change by themselves */
  private waves: SourcePart[] = []

  private rebuild = true
  private dirty = true
  private ok = false
  private hNext = 1
  private smooth = false
  private answers = new Map<number, { given: Float64Array; x: Float64Array; diodes: Float64Array }>()
  private given = new Float64Array(0)

  get dynamic(): boolean { return this.caps.length + this.coils.length > 0 }

  node(): Node { this.rebuild = this.dirty = true; return ++this.nodes }
  private add<T>(list: T[], part: T): T { this.rebuild = this.dirty = true; list.push(part); return part }
  resistor(a: Node, b: Node, ohms: number) { return this.add(this.resistors, new ResistorPart(a, b, ohms)) }
  source(pos: Node, neg: Node, volts: number, ohms: number, limit?: number) { return this.add(this.sources, new SourcePart(pos, neg, volts, ohms, limit, true)) }
  diode(a: Node, k: Node, o: { is: number; n: number; rs: number; vz?: number }) { return this.add(this.diodes, new DiodePart(a, k, o)) }
  capacitor(a: Node, b: Node, farads: number, volts = 0) { return this.add(this.caps, new CapacitorPart(a, b, farads, volts)) }
  inductor(a: Node, b: Node, henries: number, ohms: number) { return this.add(this.coils, new InductorPart(a, b, henries, ohms)) }
  bjt(c: Node, b: Node, e: Node, o: { type: 'npn' | 'pnp'; is: number; bf: number; br: number }) { return this.add(this.bjts, new BjtPart(c, b, e, o)) }
  mosfet(d: Node, g: Node, s: Node, o: { type: 'n' | 'p'; vth: number; k: number; rds: number }) { return this.add(this.mosfets, new MosfetPart(d, g, s, o)) }
  opamp(p: Node, n: Node, out: Node, vp: Node, vn: Node, gain = 1e5) { return this.add(this.opamps, new OpAmpPart(p, n, out, vp, vn, gain)) }

  touch(): void { this.dirty = true }
  volts(n: Node): number { return this.v[n] ?? 0 }
  amps(r: Resistor): number { return (this.v[r.a] - this.v[r.b]) * siemens(r.ohms) }

  solve(): boolean {
    if (!this.dirty) return this.ok
    this.work = 0
    this.refresh()
    const key = this.simple && !this.waves.length ? this.lookUp() : -1
    if (key >= 0 && this.recall(key)) return this.end(true)
    const ok = this.instant()
    if (ok && key >= 0) this.remember(key)
    return this.end(ok)
  }

  // ---- Answers seen before ----

  /** Resistors, sources and diodes have one answer, whatever came before. Other parts may depend on their past. */
  private get simple(): boolean { return this.diodes.length > 0 && !this.dynamic && this.bjts.length + this.mosfets.length + this.opamps.length === 0 }

  /** Everything the answer depends on, as a list and as a number */
  private lookUp(): number {
    const { used, plain, limited, diodes, given } = this
    let n = 0
    for (let i = 0; i < used.length; i++) given[n++] = used[i]
    for (const s of plain) given[n++] = s.volts
    for (const s of limited) { given[n++] = s.on ? 1 : 0; given[n++] = s.volts; given[n++] = s.ohms; given[n++] = s.limit! }
    for (const d of diodes) { given[n++] = d.open ? 1 : 0; given[n++] = d.is; given[n++] = d.n; given[n++] = d.rs; given[n++] = d.vz ?? 0 }
    const bits = new Int32Array(given.buffer)
    let hash = 17
    for (let i = 0; i < bits.length; i++) hash = Math.imul(hash, 31) + bits[i] | 0
    return hash >>> 0
  }
  private recall(key: number): boolean {
    const kept = this.answers.get(key), { given, diodes } = this
    if (!kept) return false
    for (let i = 0; i < given.length; i++) if (given[i] !== kept.given[i]) return false
    this.y.x.set(kept.x)
    for (const s of this.limited) { s.reset(); s.update(this.y) }
    for (let i = 0; i < diodes.length; i++) diodes[i].restore(kept.diodes[2 * i], kept.diodes[2 * i + 1])
    this.good.set(kept.x)
    return true
  }
  private remember(key: number): void {
    if (this.limited.some(s => s.held)) return
    if (this.answers.size >= KEEP) this.answers.clear()
    const diodes = new Float64Array(2 * this.diodes.length)
    this.diodes.forEach((d, i) => { diodes[2 * i] = d.bend; diodes[2 * i + 1] = d.flow })
    this.answers.set(key, { given: this.given.slice(), x: this.y.x.slice(), diodes })
  }

  step(dt: number): boolean {
    if (!this.dynamic || !(dt > 0)) {
      if (dt > 0) this.time += dt
      if (this.waves.length) this.dirty = true
      return this.solve()
    }
    if (!this.dirty && !this.ok) return false
    this.work = 0
    if (this.dirty) this.refresh()
    // The rates of change at the start come from settling first
    if (!this.smooth && !this.instant()) return this.end(false)
    this.smooth = true
    for (const c of this.coils) c.turn()
    return this.end(this.advance(dt))
  }

  private end(ok: boolean): boolean {
    this.trouble = ok ? 0 : Math.min(3, this.trouble + 1)
    if (ok) this.finish()
    return this.ok = ok
  }

  // ---- Getting ready ----

  private build(): void {
    const { sources, diodes, bjts, mosfets, opamps, caps, coils } = this
    this.plain = sources.filter((s) => !s.limited)
    this.limited = sources.filter((s) => s.limited)
    const passive = new Set<Node>(), active = new Set<Node>(), last = new Set<Node>()
    for (let n = 1; n <= this.nodes; n++) passive.add(n)
    const near = Array.from({ length: this.nodes + 1 }, () => new Set<Node>())
    const link = (...nodes: Node[]) => { for (const a of nodes) for (const b of nodes) if (a > 0 && b > 0 && a !== b) near[a].add(b) }
    const bend = (...nodes: Node[]) => { link(...nodes); for (const n of nodes) if (passive.delete(n)) active.add(n) }
    for (const r of this.resistors) link(r.a, r.b)
    for (const s of this.plain) link(s.pos, s.neg)
    for (const s of this.limited) bend(s.pos, s.neg)
    for (const p of [...caps, ...coils]) bend(p.a, p.b)
    for (const p of diodes) bend(p.a, p.k)
    for (const p of bjts) bend(p.c, p.b, p.e)
    for (const p of mosfets) bend(p.d, p.g, p.s)
    for (const p of opamps) { bend(p.p, p.n, p.out, p.vp, p.vn); if (active.delete(p.out)) last.add(p.out) }
    // Amplifier outputs go last, for accuracy
    const first = fewestFirst(passive, near)
    const order = [...fewestFirst(active, near), ...fewestFirst(last, near)]
    this.red = new Reduction(this.nodes, first, order)
    // What is left in `near` of an eliminated node: its links to nodes that come after it
    this.shape = new Shape(order.map((n) => [...near[n]].map((o) => this.red.pos[o] - this.red.nl)))

    const m = this.m = order.length
    const w = m + 1
    this.y = { w, s: new Float64Array(w * w), r: new Float64Array(w), x: new Float64Array(w), scale: 1, gain: Infinity }
    this.base = new Float64Array(w * w)
    this.stage = new Float64Array(w * w)
    this.leak = new Float64Array(w)
    this.leakNow = new Float64Array(w)
    this.diag = new Float64Array(w)
    this.order = new Int32Array(w)
    this.rhs = new Float64Array(w)
    this.stageRhs = new Float64Array(w)
    this.good = new Float64Array(w)
    this.plainRhs = new Float64Array(w)
    this.anchor = new Float64Array(w)
    this.before = new Float64Array(w)
    this.used = new Float64Array(this.resistors.length + this.plain.length).fill(-1)
    this.given = new Float64Array(this.used.length + this.plain.length + 4 * this.limited.length + 5 * diodes.length)
    this.answers.clear()
    const old = this.v
    this.v = new Float64Array(this.nodes + 1)
    this.v.set(old)
    this.vNew = new Float64Array(this.nodes + 1)
    const at = this.red.pos.map((p) => p - this.red.nl)
    for (const list of [this.limited, diodes, bjts, mosfets, opamps, caps, coils]) for (const d of list) d.wire(at)
    this.rebuild = false
  }

  /** Take in changed values. The elimination is redone only if a resistance changed or a source was switched. */
  private refresh(): void {
    for (const s of this.plain) if (s.limited) this.rebuild = true
    for (const s of this.limited) if (!s.limited) this.rebuild = true
    if (this.rebuild) this.build()
    const { resistors, plain, used, red } = this
    const nr = resistors.length
    // With no resistor and no plain source there is nothing to compare, but the elimination is still needed
    let same = nr + plain.length > 0
    for (let i = 0; i < nr; i++) { const g = siemens(resistors[i].ohms); if (g !== used[i]) { used[i] = g; same = false } }
    for (let i = 0; i < plain.length; i++) { const g = plain[i].on ? siemens(plain[i].ohms) : 0; if (g !== used[nr + i]) { used[nr + i] = g; same = false } }
    if (!same) {
      red.clear()
      for (let i = 0; i < nr; i++) red.conductance(resistors[i].a, resistors[i].b, used[i])
      for (let i = 0; i < plain.length; i++) if (used[nr + i] !== 0) red.conductance(plain[i].pos, plain[i].neg, used[nr + i])
      red.reduce(this.base, this.leak)
      this.stageGh = -1
    }
    this.waves = plain.filter((s) => s.wave && s.on)
    for (const s of this.waves) s.volts = s.wave!(this.time)
    this.feed()
    for (const d of this.diodes) d.refresh()
    for (const t of this.bjts) t.refresh()
    for (const t of this.mosfets) t.refresh()
    for (const c of this.caps) c.load()
    for (const c of this.coils) c.load()
    if (this.coils.length + this.caps.length > 0) this.stageGh = -1
    this.dirty = false
    this.smooth = false
  }

  /** What the sources push into the circuit */
  private feed(): void {
    const { plain, used, red } = this, nr = this.resistors.length
    red.clearRhs()
    for (let i = 0; i < plain.length; i++) {
      const s = plain[i], volts = s.volts - s.volts === 0 ? s.volts : 0
      const amps = used[nr + i] * volts
      if (amps !== 0) { red.inject(s.pos, amps); red.inject(s.neg, -amps) }
    }
    red.forward(this.rhs)
  }
  private feedAt(t: number): void { for (const s of this.waves) s.volts = s.wave!(t); this.feed() }

  // ---- One moment in time ----

  /** Settle with capacitor volts and coil currents held, and note how fast they are changing */
  private instant(): boolean {
    for (const c of this.caps) c.ref = c.y0
    for (const c of this.coils) c.ref = c.y0
    // A coil that pushes its current into a transistor has nothing to soften it at one instant. A moment later is easier, and close by.
    if (this.coils.length === 0 || !this.settle(0, false, CALM)) {
      if (this.coils.length > 0) this.settle(G * SOFT, false)
      if (!this.settle(0, true)) return false
    }
    for (const c of this.caps) { c.read(this.y.x, 0); c.f0 = c.f2 }
    for (const c of this.coils) { c.read(this.y.x, 0); c.f0 = c.f2 }
    this.good.set(this.y.x)
    return true
  }

  /** Solve one stage of length gh. With `hard` it tries every way there is; on failure x is the last good answer. */
  private settle(gh: number, hard: boolean, limit = hard ? 50 : 25): boolean {
    if (gh !== this.stageGh) {
      this.stageGh = gh
      this.kept = false
      this.stage.set(this.base)
      const y = this.y, s = y.s
      y.s = this.stage
      for (const c of this.caps) c.stamp(y, gh)
      for (const c of this.coils) c.stamp(y, gh)
      y.s = s
    }
    this.stageRhs.set(this.rhs)
    for (const c of this.caps) c.inject(this.stageRhs, gh)
    for (const c of this.coils) c.inject(this.stageRhs, gh)
    this.leakNow.set(this.leak)
    this.reachable()
    this.rounds = 0
    const done = this.newton(limit) || (hard && this.tryHarder())
    this.hard = false
    if (!done) {
      this.reset()
      this.y.x.set(this.good)
    }
    return done
  }

  /** The slow, sure ways */
  private tryHarder(): boolean {
    this.hard = true
    this.reset()
    return this.newton(50) || this.leakStepping() || (this.opamps.length > 0 && this.ramp('gain')) || this.ramp('sources')
  }

  /** Nothing here makes more volts than its sources, capacitors and coils put together */
  private reachable(): void {
    let sum = 10
    for (const p of this.sources) if (p.on) sum += Math.abs(p.volts)
    for (const p of this.caps) sum += Math.abs(p.ref)
    for (const p of this.coils) sum += Math.abs(p.emf) + SPARK_VOLTS + (1 / SPARK_G + p.ohms) * Math.abs(p.ref)
    this.most = 1.5 * sum
  }

  private reset(): void {
    for (const p of this.limited) p.reset()
    for (const p of this.diodes) p.reset()
    for (const p of this.bjts) p.reset()
    for (const p of this.mosfets) p.reset()
    for (const p of this.opamps) p.reset()
    for (const p of this.coils) p.reset()
  }

  /** Tie every node to where it was last seen, then loosen the ties bit by bit until they are gone */
  private leakStepping(): boolean {
    const { m, y, leak, leakNow, stageRhs, plainRhs, anchor } = this
    this.reset()
    this.kept = false
    anchor.fill(0)
    plainRhs.set(stageRhs)
    let g = 0.1, done = false
    const end = this.rounds + ROUNDS
    while (this.rounds < end && g < 1e4 && !done) {
      if (g < 1e-10) g = 0
      for (let i = 0; i < m; i++) { leakNow[i] = leak[i] + g; stageRhs[i] = plainRhs[i] + g * anchor[i] }
      if (this.newton(40)) {
        done = g === 0
        anchor.set(y.x)
        g /= 6
      } else {
        g = g === 0 ? 1e-7 : g * 20
        this.reset()
      }
    }
    leakNow.set(leak)
    stageRhs.set(plainRhs)
    return done
  }

  /** Begin with weak amplifiers, or with everything at 0 V, and turn it up bit by bit */
  private ramp(what: 'gain' | 'sources'): boolean {
    this.reset()
    const y = this.y
    const end = this.rounds + ROUNDS
    let at = 0, by = 0.1
    while (this.rounds < end) {
      const to = Math.min(1, at + by)
      if (what === 'gain') y.gain = to === 1 ? Infinity : 10 ** (7 * to - 1)
      else y.scale = to
      if (this.newton(40)) {
        if (to === 1) return true
        at = to
        by *= 2
      } else {
        by /= 4
        if (by < 1e-4) break
        if (at === 0) this.reset()
      }
    }
    y.gain = Infinity
    y.scale = 1
    return false
  }

  private newton(limit: number): boolean {
    const { y, m, diag, order, shape, leakNow, limited, diodes, bjts, mosfets, opamps, coils, most, before } = this
    const { s, r, x } = y
    const curved = limited.length + diodes.length + bjts.length + mosfets.length + opamps.length > 0
    for (const p of opamps) p.begin()
    for (let round = 0; round < limit; round++) {
      this.rounds++
      if (this.hard && ++this.work > WORK >> this.trouble) return false
      let sparks = false
      for (const p of coils) if (p.spark !== 0) sparks = true
      const reuse = !curved && !sparks && this.kept
      if (!reuse) {
        this.assemble()
        this.kept = false
        if (shape.factor(s, leakNow, diag)) {
          this.kept = !curved && !sparks; this.plainOrder = true
          shape.substitute(s, diag, r, x)
        } else if (this.assemble(), factor(s, leakNow, diag, order, m)) {
          this.kept = !curved && !sparks; this.plainOrder = false
          substitute(s, diag, order, r, x, m)
        } else {
          this.assemble()
          if (!pivoted(s, leakNow, r, x, m)) return false
        }
      } else {
        this.currents()
        if (this.plainOrder) shape.substitute(s, diag, r, x)
        else substitute(s, diag, order, r, x, m)
      }
      let done = true
      for (let i = 0; i < m; i++) {
        if (x[i] - x[i] !== 0) return false
        if (x[i] > most) { x[i] = most; done = false } else if (x[i] < -most) { x[i] = -most; done = false }
      }
      x[m] = 0
      if (round >= CALM - 1) {
        // Going round in circles? Now and then go only part of the way.
        const turn = (round - CALM) & 7
        if (round >= CALM && turn < 2) {
          const part = turn === 0 ? 0.5 : 0.3
          for (let i = 0; i < m; i++) x[i] = before[i] + part * (x[i] - before[i])
          done = false
        }
        before.set(x)
      }
      for (const p of limited) if (!p.update(y)) done = false
      for (const p of diodes) if (!p.update(y)) done = false
      for (const p of bjts) if (!p.update(y)) done = false
      for (const p of mosfets) if (!p.update(y)) done = false
      for (const p of opamps) if (!p.update(y)) done = false
      for (const p of coils) if (!p.update(y)) done = false
      if (done) return true
    }
    return false
  }

  private currents(): void { const { y, stageRhs, m } = this; for (let i = 0; i < m; i++) y.r[i] = stageRhs[i] * y.scale }

  private assemble(): void {
    const y = this.y
    this.currents()
    y.s.set(this.stage)
    for (const p of this.limited) p.stamp(y)
    for (const p of this.diodes) p.stamp(y)
    for (const p of this.bjts) p.stamp(y)
    for (const p of this.mosfets) p.stamp(y)
    for (const p of this.opamps) p.stamp(y)
    for (const p of this.coils) if (p.spark !== 0) p.stampSpark(y)
  }

  /** Everything solved: publish the volts and amps */
  private finish(): void {
    this.red.back(this.y.x, this.vNew)
    const t = this.v; this.v = this.vNew; this.vNew = t
    for (const p of this.plain) p.commit(this.v)
    for (const p of this.limited) p.commit(this.v)
    for (const p of this.diodes) p.commit()
    for (const p of this.bjts) p.commit()
    for (const p of this.mosfets) p.commit()
    for (const p of this.opamps) p.commit()
    for (const p of this.caps) p.commit()
    for (const p of this.coils) p.commit()
  }

  // ---- Time ----

  private advance(dt: number): boolean {
    const { caps, coils } = this
    const x = this.y.x
    // Accuracy is judged against the biggest recent value, not against what is left of it
    for (const c of caps) c.big = Math.max(Math.abs(c.y0), c.big / 2)
    for (const c of coils) c.big = Math.max(Math.abs(c.y0), c.big / 2)
    const waves = this.waves.length > 0, end = this.time + dt
    let left = dt, h = Math.min(dt, this.hNext), failed = 0
    for (let count = 0; left > 0; count++) {
      if (count >= MANY && !failed) h = Math.max(h, left / MANY)
      h = h > 0.9 * left ? left : 2 * h > left ? left / 2 : h
      const gh = G * h
      for (const c of caps) c.ref = c.y0
      for (const c of coils) c.ref = c.y0
      if (waves) this.feedAt(end - left + gh)
      let good = this.settle(gh, h < 1e-9 || failed > 3)
      if (good) {
        for (const c of caps) { c.y1 = c.read(x, gh); c.f1 = c.f2; c.ref = c.y0 + (h - gh) * c.f1 }
        for (const c of coils) { c.y1 = c.read(x, gh); c.f1 = c.f2; c.ref = c.y0 + (h - gh) * c.f1 }
        if (waves) this.feedAt(end - left + h)
        good = this.settle(gh, h < 1e-9 || failed > 3)
      }
      if (!good) {
        h /= 8
        if (h < 1e-11 || ++failed > 8) return this.undo()
        continue
      }
      let worst = 0
      for (const c of caps) {
        c.y1 = c.read(x, gh)
        if (h > H_CAP) worst = Math.max(worst, miss(c, h) / (2e-4 + 1e-3 * Math.max(c.big, Math.abs(c.y1))))
      }
      for (const c of coils) {
        c.y1 = c.read(x, gh)
        if (h > H_COIL) worst = Math.max(worst, miss(c, h) / (2e-6 + FAINT * c.top + 1e-3 * Math.max(c.big, Math.abs(c.y1))))
      }
      const change = worst > 0 ? 0.9 * Math.cbrt(1 / worst) : 5
      if (worst > 1 && count < MANY) {
        h *= Math.max(0.1, Math.min(0.7, change))
        continue
      }
      for (const c of caps) { c.y0 = c.y1; c.f0 = c.f2; c.big = Math.max(c.big, Math.abs(c.y0)) }
      for (const c of coils) { c.y0 = c.y1; c.f0 = c.f2; c.big = Math.max(c.big, Math.abs(c.y0)); c.top = Math.max(c.top, c.big) }
      this.good.set(x)
      left -= h
      h *= Math.max(0.3, Math.min(5, change))
    }
    this.hNext = h
    this.time = end
    return true
  }

  /** A step failed: go back to the last published moment */
  private undo(): boolean {
    for (const c of this.caps) c.load()
    for (const c of this.coils) c.load()
    this.smooth = false
    return false
  }
}

/** Size of the error made in one step, from how much the rate of change bends (f0, f1 and f2 at 0, G and 1) */
function miss(c: { f0: number; f1: number; f2: number }, h: number): number {
  return Math.abs(0.08 * h * ((c.f2 - c.f1) / (1 - G) - (c.f1 - c.f0) / G))
}

/** The order in which to eliminate: nodes with the fewest neighbours first, which keeps the matrix sparse. Updates near. */
function fewestFirst(left: Set<Node>, near: Set<Node>[]): Node[] {
  const order: Node[] = []
  while (left.size) {
    let best = -1
    for (const n of left) if (best < 0 || near[n].size < near[best].size) best = n
    left.delete(best)
    order.push(best)
    for (const a of near[best]) {
      near[a].delete(best)
      for (const b of near[best]) if (a !== b) near[a].add(b)
    }
  }
  return order
}

export function createEngine(): CircuitEngine { return new Engine() }
