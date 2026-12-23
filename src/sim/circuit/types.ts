// The circuit engine behind a small interface, so it can be replaced. Units: volts, amps, ohms, farads, henries, seconds.

/** 0 is ground (the reference). Others are numbered from 1. */
export type Node = number

export interface Resistor { a: Node; b: Node; ohms: number }
/** Voltage source with series resistance. With `limit`, it holds the current at the limit instead (constant current), like a bench supply. */
export interface Source { pos: Node; neg: Node; volts: number; ohms: number; limit?: number; on: boolean; amps: number; limiting: boolean; /** Volts at a moment in seconds, for a signal generator. Only for sources without a limit. */ wave?: (t: number) => number }
/** Shockley diode with series resistance; `vz` makes it a zener. LEDs are diodes with their own is/n/rs. */
export interface Diode { a: Node; k: Node; is: number; n: number; rs: number; vz?: number; amps: number; open: boolean }
export interface Capacitor { a: Node; b: Node; farads: number; volts: number; amps: number }
export interface Inductor { a: Node; b: Node; henries: number; ohms: number; amps: number; /** back-EMF in series, for motors */ emf: number; /** amps through the spark or breakdown path */ leak: number }
export interface Bjt { c: Node; b: Node; e: Node; type: 'npn' | 'pnp'; is: number; bf: number; br: number; ic: number; ib: number; open: boolean }
export interface Mosfet { d: Node; g: Node; s: Node; type: 'n' | 'p'; vth: number; k: number; rds: number; id: number; open: boolean }
export interface OpAmp { p: Node; n: Node; out: Node; vp: Node; vn: Node; gain: number; amps: number; /** volts lost below the upper rail, 1.5 for an LM358 */ headroom: number }

export interface CircuitEngine {
  /** Add devices before the first solve. Returned objects are live: change a value (ohms, volts, on, open) and call `touch()`. */
  node(): Node
  resistor(a: Node, b: Node, ohms: number): Resistor
  source(pos: Node, neg: Node, volts: number, ohms: number, limit?: number): Source
  diode(a: Node, k: Node, o: { is: number; n: number; rs: number; vz?: number }): Diode
  capacitor(a: Node, b: Node, farads: number, volts?: number): Capacitor
  inductor(a: Node, b: Node, henries: number, ohms: number): Inductor
  bjt(c: Node, b: Node, e: Node, o: { type: 'npn' | 'pnp'; is: number; bf: number; br: number }): Bjt
  mosfet(d: Node, g: Node, s: Node, o: { type: 'n' | 'p'; vth: number; k: number; rds: number }): Mosfet
  opamp(p: Node, n: Node, out: Node, vp: Node, vn: Node, gain?: number): OpAmp
  /** The present moment in seconds, for sources with a `wave`. step() moves it on. */
  time: number
  /** A value changed: solve again next time */
  touch(): void
  /** True if there is anything that changes with time by itself (capacitor, inductor) */
  readonly dynamic: boolean
  /** Settle at this instant without moving time (capacitors keep their voltage, inductors their current). Returns false if it cannot be solved. */
  solve(): boolean
  /** Move time forward by dt seconds, choosing smaller inner steps where needed for accuracy. Returns false if it cannot be solved. */
  step(dt: number): boolean
  volts(n: Node): number
  /** Current through a resistor from a to b */
  amps(r: Resistor): number
}
