// How a part behaves in the circuit. A model adds devices between its pins and reacts to what the circuit does.
import type { Bjt, Capacitor, Diode, Inductor, Mosfet, Node, OpAmp, Resistor, Source } from '../../sim/circuit/types'
import type { Fault } from '../../sim/protocol'
import type { PartState } from '../def'

/** A pin id of the part, or an inner node made with kit.node() */
export type Terminal = string | Node

/** A device in the circuit together with its readings. `amps` flows from a to b. */
export interface Branch<D = unknown> {
  readonly dev: D
  /** Right now */
  readonly amps: number
  /** Averages over the last tick (5 ms) */
  readonly meanAmps: number
  readonly meanWatts: number
  /** Average over the last frame, for read() */
  readonly frameAmps: number
}

export interface Trouble {
  kind: Fault['kind']
  level: Fault['level']
  symptom: string
  explain: string
  /** Pin to point at. Without it the whole part is pointed at. */
  pin?: string
  /** How bad it is (amps, volts). The words are renewed when it gets clearly worse. */
  size?: number
}

export interface Kit {
  /** Id of the part */
  readonly id: string
  prop(id: string): number | string | boolean
  control(id: string): number
  /** True if something is connected to the pin (not counting pins joined to it inside the part) */
  used(pin: string): boolean
  /** True if the two pins are joined by wires or a breadboard row */
  joined(a: string, b: string): boolean
  /** The board pin to take power from, for a part that needs this many volts: "5V", or "VIN" or "3V3" on an ESP board */
  power(volts: number): string
  /** True if the project has a part of this kind */
  present(...types: string[]): boolean
  /** True if nothing holds this point at a voltage right now */
  floating(t: Terminal): boolean
  /** Kinds of part on this pin, directly or behind a resistor. Stops at power and ground. */
  neighbours(pin: string): string[]
  node(): Node
  volts(t: Terminal): number
  /** Average over the last tick */
  meanVolts(t: Terminal): number
  resistor(a: Terminal, b: Terminal, ohms: number): Branch<Resistor>
  /** Positive amps flow into pos from the outside: a supply that is giving current reads negative */
  source(pos: Terminal, neg: Terminal, volts: number, ohms: number, limit?: number): Branch<Source>
  diode(a: Terminal, k: Terminal, o: { is: number; n: number; rs: number; vz?: number }): Branch<Diode>
  capacitor(a: Terminal, b: Terminal, farads: number): Branch<Capacitor>
  inductor(a: Terminal, b: Terminal, henries: number, ohms: number): Branch<Inductor>
  /** amps is the collector current */
  bjt(c: Terminal, b: Terminal, e: Terminal, o: { type: 'npn' | 'pnp'; is: number; bf: number; br: number }): Branch<Bjt>
  /** amps is the drain current */
  mosfet(d: Terminal, g: Terminal, s: Terminal, o: { type: 'n' | 'p'; vth: number; k: number; rds: number }): Branch<Mosfet>
  opamp(p: Terminal, n: Terminal, out: Terminal, vp: Terminal, vn: Terminal, gain?: number): Branch<OpAmp>
  /** A device value was changed outside react() */
  touch(): void
  /** Simulated time in microseconds */
  readonly us: number
  /** What the clock of the computer said when everything started, as if that were the time in Greenwich, so that a date has no summer and winter time */
  readonly clock: number
  /** Do something at a later moment, exact to the clock cycle */
  after(us: number, what: () => void): void
  /** What stays after Stop. Made new for another circuit, and in hidden checks. */
  keep<T>(name: string, make: () => T): T
  /** Call on every tick while the trouble lasts */
  trouble(t: Trouble): void
}

/** A part on the two-wire bus (I2C) */
export interface OnBus { sda: string; scl: string; address(): number; ready(): boolean; /** The board starts to talk to this part */ open?(): void; write(byte: number): void; read?(): number }

export interface Model {
  bus?: OnBus
  /** A part that plays sound (I2S). `hear` says if people hear it. */
  sound?: { data: string; bit: string; word: string; hear(rate: number, samples: Int16Array, bit: boolean, word: boolean): boolean }
  /** Add the devices. Called again when the circuit is rebuilt (ammeter added): what the part remembers stays in the model. */
  build(kit: Kit): void
  /** Look at the solved circuit. Return true after changing a device: the circuit is then solved again at the same moment. */
  react?(): boolean
  /** Every 5 ms of simulated time: heat, damage, trouble */
  tick?(dt: number): void
  /** After each small time step, for things with their own motion. Return true after changing a device. */
  step?(dt: number): boolean
  /** For a part whose volts change by themselves: seconds until the next moment that must be worked out. Infinity while nothing changes. */
  pace?(): number
  /** A person changed one of the controls */
  control?(id: string): void
  /** What the part looks like now. Called once a frame. */
  read(): PartState
  /** The current shown for this part */
  main?(): Branch
  repair?(): void
}
export type MakeModel = () => Model
