// The live parts. Each one puts its straight-line approximation into the matrix (stamp), looks at the answer (update),
// and writes its readable values when the whole solve has succeeded (commit).
import { Junction, channel, out } from './models'
import type { Bjt, Capacitor, Diode, Inductor, Mosfet, Node, OpAmp, Resistor, Source } from './types'

/** Smallest resistance used, so a "0 ohm" part still works */
const R_MIN = 1e-6
/** A MOSFET breaks down here and holds the voltage, as a real one does (avalanche) */
const BREAKDOWN_VOLTS = 60
const BREAKDOWN_G = 1
/** Every coil has this across it. It only matters when a coil's current has nowhere else to go. */
export const COIL_LEAK = 1e-6
/** A coil with nowhere to send its current sparks over at about this voltage */
export const SPARK_VOLTS = 400
export const SPARK_G = 0.1
/** Every capacitor has this in series */
const CAP_OHMS = 0.01
const OPAMP_G = 1 / 25
const OPAMP_AMPS = 0.04
/** Slope of the output current while it is at its limit */
const OPAMP_HOLD_G = 2e-4
const HOLD_AMPS = OPAMP_AMPS * (1 - OPAMP_HOLD_G / OPAMP_G)
const TINY = 1e-12

export const siemens = (ohms: number): number => 1 / (ohms > R_MIN ? ohms : R_MIN)
const finite = (x: number): number => (x - x === 0 ? x : 0)

/** The small system for the active nodes. Position m (w - 1) is ground: x is 0 there and its row is ignored. */
export interface Sys { w: number; s: Float64Array; r: Float64Array; x: Float64Array; /** 0 to 1, to turn the sources up slowly */ scale: number; /** Most gain an amplifier may have, to turn that up slowly */ gain: number }

/** Current g * (va - vb) + i0 from a to b */
function branch(y: Sys, a: number, b: number, g: number, i0: number): void {
  y.s[a * y.w + b] -= g
  y.s[b * y.w + a] -= g
  y.r[a] -= i0
  y.r[b] += i0
}
/** Extra current g * (vp - vn) from a to b */
function control(y: Sys, a: number, b: number, p: number, n: number, g: number): void {
  const ar = a * y.w, br = b * y.w
  y.s[ar + p] += g; y.s[ar + n] -= g
  y.s[br + p] -= g; y.s[br + n] += g
}

export class ResistorPart implements Resistor {
  constructor(public a: Node, public b: Node, public ohms: number) {}
}

export class SourcePart implements Source {
  amps = 0; limiting = false
  limit?: number
  wave?: (t: number) => number
  p = 0; q = 0
  private hold = 0
  private i = 0
  constructor(public pos: Node, public neg: Node, public volts: number, public ohms: number, limit: number | undefined, public on: boolean) {
    this.limit = limit
  }
  /** Only a source with a limit needs iterations */
  get limited(): boolean { return this.limit !== undefined }
  /** At its limit in the last iteration */
  get held(): boolean { return this.hold !== 0 }
  wire(pos: Int32Array): void { this.p = pos[this.pos]; this.q = pos[this.neg] }
  reset(): void { this.hold = 0 }
  stamp(y: Sys): void {
    if (!this.on) return
    if (this.hold === 0) { const g = siemens(this.ohms); branch(y, this.p, this.q, g, -g * finite(this.volts) * y.scale) }
    else branch(y, this.p, this.q, 0, -this.hold * Math.abs(this.limit!))
  }
  update(y: Sys): boolean {
    if (!this.on) return true
    const max = Math.abs(this.limit!)
    const i = (finite(this.volts) * y.scale - y.x[this.p] + y.x[this.q]) * siemens(this.ohms)
    const old = this.hold
    // The small gap stops it switching back and forth when the current is exactly at the limit
    const gap = 1e-9 * max + TINY
    if (old === 0) this.hold = i > max + gap ? 1 : i < -max - gap ? -1 : 0
    else if (i * old < max - gap) this.hold = 0
    this.i = this.hold === 0 ? i : this.hold * max
    return this.hold === old
  }
  commit(v: Float64Array): void {
    if (this.on && this.limited) { this.amps = this.i; this.limiting = this.hold !== 0; return }
    this.limiting = false
    this.amps = this.on ? (finite(this.volts) - v[this.pos] + v[this.neg]) * siemens(this.ohms) : 0
  }
}

export class DiodePart implements Diode {
  amps = 0; open = false
  is: number; n: number; rs: number; vz?: number
  private p = 0; private q = 0
  private j = new Junction()
  private i = 0
  constructor(public a: Node, public k: Node, o: { is: number; n: number; rs: number; vz?: number }) {
    this.is = o.is; this.n = o.n; this.rs = o.rs; this.vz = o.vz
  }
  wire(pos: Int32Array): void { this.p = pos[this.a]; this.q = pos[this.k] }
  refresh(): void { this.j.set(this.is, this.n, this.rs, this.vz ?? 0) }
  reset(): void { this.j.draw(0) }
  stamp(y: Sys): void { if (!this.open) branch(y, this.p, this.q, this.j.gs, this.j.i0) }
  update(y: Sys): boolean {
    if (this.open) return true
    const v = y.x[this.p] - y.x[this.q]
    this.i = this.j.gs * v + this.j.i0
    return this.j.move(v)
  }
  commit(): void { this.amps = this.open ? 0 : this.i }
  /** Where on its curve the diode is, and its current: enough to go back to an answer */
  get bend(): number { return this.j.vj }
  get flow(): number { return this.i }
  restore(bend: number, flow: number): void { this.j.draw(bend); this.i = flow }
}

/** ic and ib flow into the pins, so they are negative for a PNP that is on */
export class BjtPart implements Bjt {
  ic = 0; ib = 0; open = false
  type: 'npn' | 'pnp'; is: number; bf: number; br: number
  private pc = 0; private pb = 0; private pe = 0
  private je = new Junction()
  private jc = new Junction()
  private i = 0
  private j = 0
  constructor(public c: Node, public b: Node, public e: Node, o: { type: 'npn' | 'pnp'; is: number; bf: number; br: number }) {
    this.type = o.type; this.is = o.is; this.bf = o.bf; this.br = o.br
  }
  wire(pos: Int32Array): void { this.pc = pos[this.c]; this.pb = pos[this.b]; this.pe = pos[this.e] }
  refresh(): void { this.je.set(this.is, 1, 0, 0); this.jc.set(this.is, 1, 0, 0) }
  reset(): void { this.je.draw(0); this.jc.draw(0) }
  stamp(y: Sys): void {
    if (this.open) return
    const { pc, pb, pe, je, jc } = this
    const s = this.type === 'npn' ? 1 : -1
    branch(y, pb, pe, je.g / this.bf, s * je.c / this.bf)
    branch(y, pb, pc, jc.g / this.br, s * jc.c / this.br)
    branch(y, pc, pe, 0, s * (je.c - jc.c))
    control(y, pc, pe, pb, pe, je.g)
    control(y, pc, pe, pb, pc, -jc.g)
  }
  update(y: Sys): boolean {
    if (this.open) return true
    const { je, jc } = this
    const s = this.type === 'npn' ? 1 : -1
    const vb = y.x[this.pb]
    const ve = s * (vb - y.x[this.pe]), vc = s * (vb - y.x[this.pc])
    const f = je.g * ve + je.c, r = jc.g * vc + jc.c
    this.i = s * (f - r * (1 + 1 / this.br))
    this.j = s * (f / this.bf + r / this.br)
    const a = je.move(ve), b = jc.move(vc)
    return a && b
  }
  commit(): void { this.ic = this.open ? 0 : this.i; this.ib = this.open ? 0 : this.j }
}

/** Let a voltage grow at most to twice its size (or 20 V) in one iteration */
function reach(want: number, old: number): number {
  const most = Math.max(20, 2 * Math.abs(old))
  return want > most ? most : want < -most ? -most : want
}

/** id flows into the drain, so it is negative for a P type that is on. It includes the body diode and breakdown. */
export class MosfetPart implements Mosfet {
  id = 0; open = false
  type: 'n' | 'p'; vth: number; k: number; rds: number
  private pd = 0; private pg = 0; private ps = 0
  private body = new Junction()
  private vds = 0; private vgs = 0
  private gd = 0; private gm = 0; private c = 0
  private broken = false
  private i = 0
  constructor(public d: Node, public g: Node, public s: Node, o: { type: 'n' | 'p'; vth: number; k: number; rds: number }) {
    this.type = o.type; this.vth = o.vth; this.k = o.k; this.rds = o.rds
  }
  wire(pos: Int32Array): void { this.pd = pos[this.d]; this.pg = pos[this.g]; this.ps = pos[this.s] }
  refresh(): void { this.body.set(1e-11, 1.1, Math.max(this.rds, 1e-3), 0); this.draw(this.vds, this.vgs) }
  reset(): void { this.body.draw(0); this.broken = false; this.draw(0, 0) }
  private draw(vds: number, vgs: number): number {
    const vth = Math.abs(this.vth)
    let i: number
    if (vds >= 0) { channel(vgs - vth, vds, this.k, this.rds); i = out[0]; this.gd = out[1]; this.gm = out[2] }
    else { channel(vgs - vds - vth, -vds, this.k, this.rds); i = -out[0]; this.gd = out[1] + out[2]; this.gm = -out[2] }
    this.vds = vds; this.vgs = vgs
    this.c = i - this.gd * vds - this.gm * vgs
    return i
  }
  stamp(y: Sys): void {
    if (this.open) return
    const { pd, pg, ps, body } = this
    const s = this.type === 'n' ? 1 : -1
    branch(y, pd, ps, this.gd + body.gs, s * (this.c - body.i0))
    control(y, pd, ps, pg, ps, this.gm)
    if (this.broken) branch(y, pd, ps, BREAKDOWN_G, -s * BREAKDOWN_G * BREAKDOWN_VOLTS)
  }
  update(y: Sys): boolean {
    if (this.open) return true
    const s = this.type === 'n' ? 1 : -1
    const xs = y.x[this.ps]
    const vds = s * (y.x[this.pd] - xs), vgs = s * (y.x[this.pg] - xs)
    const i = this.gd * vds + this.gm * vgs + this.c
    let sum = i - (this.body.i0 - this.body.gs * vds)
    if (this.broken) sum += (vds - BREAKDOWN_VOLTS) * BREAKDOWN_G
    this.i = s * sum
    // Stop at 0 V when the drain changes sides: the curve bends hardest there
    const now = this.draw(vds * this.vds < 0 ? 0 : reach(vds, this.vds), reach(vgs, this.vgs))
    const was = this.broken
    this.broken = vds > BREAKDOWN_VOLTS
    const body = this.body.move(-vds)
    return body && this.broken === was && this.vds === vds && this.vgs === vgs && Math.abs(now - i) <= 1e-7 * Math.abs(now) + TINY
  }
  commit(): void { this.id = this.open ? 0 : this.i }
}

/** Current c * v(col) from node `from` into node `into` */
function feed(y: Sys, into: number, from: number, col: number, c: number): void {
  y.s[into * y.w + col] -= c
  y.s[from * y.w + col] += c
}

/** amps is the output current, positive when it flows out of the part. It is taken from vp, or sent to vn. */
export class OpAmpPart implements OpAmp {
  amps = 0
  /** How far below vp the output stops */
  headroom = 0
  private pp = 0; private pn = 0; private po = 0; private ph = 0; private pl = 0
  /** -1 at the low rail, 0 between, 1 at the high rail */
  private zone = -1
  private from = 0
  /** Not enough supply to work: the output rests at vn */
  private flat = false
  /** Share of full strength: fades to nothing as the supply drops from 1 V to 0. `fade` is its effect on the current, per volt. */
  private power = 1
  private fade = 0
  private supply = 1
  private hold = 0
  private sourcing = false
  private i = 0
  constructor(public p: Node, public n: Node, public out: Node, public vp: Node, public vn: Node, public gain: number) {}
  wire(pos: Int32Array): void {
    this.pp = pos[this.p]; this.pn = pos[this.n]; this.po = pos[this.out]; this.ph = pos[this.vp]; this.pl = pos[this.vn]
  }
  reset(): void { this.zone = -1; this.hold = 0; this.sourcing = false; this.flat = false; this.power = 1; this.fade = 0 }
  begin(): void { this.from = 0 }
  private draw(y: Sys, to: number, g: number): void {
    const { po, ph, pl, pp, pn } = this
    feed(y, po, to, po, -g)
    if (this.zone > 0 && !this.flat) {
      feed(y, po, to, ph, g)
      y.r[po] -= g * this.headroom; y.r[to] += g * this.headroom
    } else if (this.zone !== 0) feed(y, po, to, pl, g)
    else {
      const a = g * Math.min(this.gain, y.gain)
      feed(y, po, to, pp, a); feed(y, po, to, pn, -a); feed(y, po, to, ph, g / 2); feed(y, po, to, pl, g / 2)
    }
  }
  stamp(y: Sys): void {
    const to = this.sourcing ? this.ph : this.pl
    this.draw(y, to, this.power * (this.hold === 0 ? OPAMP_G : OPAMP_HOLD_G))
    const { po, ph, pl, fade } = this
    if (fade !== 0) { feed(y, po, to, ph, fade); feed(y, po, to, pl, -fade) }
    const i = this.hold * HOLD_AMPS * this.power - fade * this.supply
    y.r[po] += i; y.r[to] -= i
  }
  update(y: Sys): boolean {
    const { x } = y
    const vl = x[this.pl], top = x[this.ph] - this.headroom
    const vh = top > vl ? top : vl
    const want = Math.min(this.gain, y.gain) * (x[this.pp] - x[this.pn]) + (x[this.ph] + vl) / 2
    const zone = this.zone, hold = this.hold, sourcing = this.sourcing, flat = this.flat
    const inner = zone > 0 && !flat ? top : zone !== 0 ? vl : want
    const i = (inner - x[this.po]) * OPAMP_G
    const next = want > vh + 1e-6 ? 1 : want < vl - 1e-6 ? -1 : zone === 1 && want > vh - 1e-6 ? 1 : zone === -1 && want < vl + 1e-6 ? -1 : 0
    // Never jump over the middle, except when the middle sends it back where it came from (a comparator with feedback)
    if (next !== zone) {
      if (zone !== 0) { this.zone = 0; this.from = zone }
      else this.zone = next === this.from ? -next : next
    }
    this.flat = top < vl
    if (hold === 0) this.hold = i > OPAMP_AMPS + TINY ? 1 : i < -OPAMP_AMPS - TINY ? -1 : 0
    else if (i * hold < OPAMP_AMPS - TINY) this.hold = 0
    const full = hold === 0 ? i : hold * HOLD_AMPS + (inner - x[this.po]) * OPAMP_HOLD_G
    const supply = x[this.ph] - vl
    this.i = full * this.power + this.fade * (supply - this.supply)
    this.power = supply <= 0 ? 0 : supply < 1 ? supply : 1
    this.fade = supply > 0 && supply < 1 ? full : 0
    this.supply = supply
    const settled = Math.abs(full * this.power - this.i) <= 1e-7 * Math.abs(this.i) + TINY
    if (this.i > TINY) this.sourcing = true
    else if (this.i < -TINY) this.sourcing = false
    return settled && this.zone === zone && this.hold === hold && this.sourcing === sourcing && (this.flat === flat || zone <= 0)
  }
  commit(): void { this.amps = this.i }
}

/** Parts that change with time. `ref` and `gh` describe the present time stage; gh = 0 means "this instant". */
export class CapacitorPart implements Capacitor {
  /** From a to b */
  amps = 0
  p = 0; q = 0
  /** Volts at the start of the step, at its first stage and at its end, with the rates of change */
  y0 = 0; y1 = 0; f0 = 0; f1 = 0; f2 = 0
  /** Largest recent size */
  big = 0
  ref = 0
  i = 0
  constructor(public a: Node, public b: Node, public farads: number, public volts: number) {}
  private get c(): number { return this.farads > 1e-15 ? this.farads : 1e-15 }
  wire(pos: Int32Array): void { this.p = pos[this.a]; this.q = pos[this.b] }
  conductance(gh: number): number { return 1 / (CAP_OHMS + gh / this.c) }
  stamp(y: Sys, gh: number): void { branch(y, this.p, this.q, this.conductance(gh), 0) }
  inject(r: Float64Array, gh: number): void { const i = this.conductance(gh) * this.ref; r[this.p] += i; r[this.q] -= i }
  /** Read the answer. Returns the value at the end of the stage; f2 is its rate. */
  read(x: Float64Array, gh: number): number {
    this.i = this.conductance(gh) * (x[this.p] - x[this.q] - this.ref)
    this.f2 = this.i / this.c
    return this.ref + gh * this.f2
  }
  load(): void { this.y0 = finite(this.volts) }
  commit(): void { this.volts = this.y0; this.amps = this.i }
}

export class InductorPart implements Inductor {
  emf = 0
  /** Current through COIL_LEAK and any spark, beside the coil's own */
  leak = 0
  p = 0; q = 0
  y0 = 0; y1 = 0; f0 = 0; f1 = 0; f2 = 0
  /** Largest recent size */
  big = 0
  /** Largest size ever */
  top = 0
  ref = 0
  amps = 0
  /** Which way it is sparking over: -1, 0 or 1 */
  spark = 0
  private j = 0
  /** The emf that f0 was worked out with */
  private e0 = 0
  constructor(public a: Node, public b: Node, public henries: number, public ohms: number) {}
  private get l(): number { return this.henries > 1e-9 ? this.henries : 1e-9 }
  private get r(): number { return this.ohms > 0 ? this.ohms : 0 }
  wire(pos: Int32Array): void { this.p = pos[this.a]; this.q = pos[this.b] }
  reset(): void { this.spark = 0 }
  stamp(y: Sys, gh: number): void { const h = gh / this.l; branch(y, this.p, this.q, h / (1 + h * this.r) + COIL_LEAK, 0) }
  inject(r: Float64Array, gh: number): void {
    const h = gh / this.l
    const i = (this.ref - h * finite(this.emf)) / (1 + h * this.r)
    r[this.p] -= i; r[this.q] += i
  }
  stampSpark(y: Sys): void { branch(y, this.p, this.q, SPARK_G, -this.spark * SPARK_G * SPARK_VOLTS) }
  update(y: Sys): boolean {
    const v = y.x[this.p] - y.x[this.q]
    const was = this.spark
    this.j = v * COIL_LEAK + (was === 0 ? 0 : (v - was * SPARK_VOLTS) * SPARK_G)
    this.spark = v > SPARK_VOLTS ? 1 : v < -SPARK_VOLTS ? -1 : 0
    return this.spark === was
  }
  read(x: Float64Array, gh: number): number {
    const h = gh / this.l, v = x[this.p] - x[this.q] - finite(this.emf)
    const i = (this.ref + h * v) / (1 + h * this.r)
    this.e0 = finite(this.emf)
    this.f2 = (v - i * this.r) / this.l
    return i
  }
  /** A new emf changes how fast the current changes, but not the current or any voltage at this instant */
  turn(): void { const e = finite(this.emf); if (e !== this.e0) { this.f0 += (this.e0 - e) / this.l; this.e0 = e } }
  load(): void { this.y0 = finite(this.amps) }
  commit(): void { this.amps = this.y0; this.leak = this.j }
}
