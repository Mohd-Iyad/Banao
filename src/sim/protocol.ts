// Messages between the page and the simulation worker, and the small API the page uses.
import type { AnyChip, Program } from '../compiler/types'
import type { Project, Ref } from '../model/types'
import type { PartState } from '../parts/def'
import type { PhoneDo } from './phone'
import type { SocketSays } from './socket'
import type { Check } from '../lessons/types'

export type Speed = 2 | 1.5 | 1 | 0.1 | 0.01 | 'line'

export interface Fault {
  /** Stable while the fault lasts */
  id: string
  kind: 'burned' | 'short' | 'too-much-current' | 'too-much-voltage' | 'floating' | 'unpowered' | 'reversed' | 'same-row' | 'pins-swapped' | 'no-flyback' | 'gate' | 'no-common-ground' | 'cannot-solve' | 'never-rests' | 'loose-leg' | 'start-pin' | 'wrong-pin' | 'file' | 'no-page' | 'alone' | 'memory'
  /** part = damage or danger, warn = probably a mistake */
  level: 'part' | 'warn'
  /** What a person can see: "The LED burned out." Safe to show in a lesson's Fix step. */
  symptom: string
  /** The cause and what to do: "It has no resistor, so 60 mA went through it. Add a 220 ohm resistor." */
  explain: string
  at: { part?: string; ref?: Ref; wire?: string }
}

export interface PinState { mode: 'input' | 'pullup' | 'pulldown' | 'output'; high: boolean; /** share of time high over the last frame, 0 to 1 */ duty: number }

export type Others = Record<string, { program: Program; chip?: AnyChip }>
export type BoardFrame = Pick<Frame, 'line' | 'trail' | 'pins' | 'serial'>
/** Sent about 30 times a second while running */
export interface Frame {
  /** Simulated seconds since start */
  t: number
  /** Real speed achieved compared with real life, 1 = real time */
  speed: number
  /** Student code line running now, or null */
  line: number | null
  /** Lines passed since the last frame, in order, at most 40 */
  trail: number[]
  pins: Record<string, PinState>
  parts: Record<string, PartState>
  /** Volts (average over the frame) by group number from buildNets(project) */
  volts: number[]
  /** Amps from `from` to `to`, by wire id (average over the frame) */
  wires: Record<string, number>
  /** Amps through a part (its main current), by part id */
  amps: Record<string, number>
  /** New serial text since the last frame */
  serial: string
  faults: Fault[]
  /** With more than one board: what belongs to each of them, by its id. `line`, `trail`, `pins` and `serial` above are those of the first one. */
  boards?: Record<string, BoardFrame>
  scope?: ScopeTrace
  logic?: LogicChunk
  /** Sound for a speaker, since the last frame */
  sounds?: { id: string; rate: number; samples: Int16Array }[]
  probe?: ProbeResult
}

export interface ScopeSettings {
  on: boolean
  a: Ref | null
  b: Ref | null
  ground: Ref | null
  secPerDiv: number
  coupling: ['dc' | 'ac', 'dc' | 'ac']
  trigger: { channel: 0 | 1; level: number; edge: 'rise' | 'fall'; mode: 'auto' | 'normal' | 'single' }
}
/** 10 divisions wide. lo/hi are the lowest and highest volts in each of `n` columns, so narrow spikes are never lost. */
export interface ScopeTrace { n: number; lo: Float32Array[]; hi: Float32Array[]; triggered: boolean; held: boolean }

/** The points of the logic analyser, up to 8 */
export interface LogicSettings { on: boolean; points: (Ref | null)[] }
/** What happened on each point between two moments, in simulated seconds: how it was at the start, and every time it changed. `fresh`: this does not follow on from the chunk before. `loose`: nothing holds the point. */
export interface LogicChunk { from: number; to: number; fresh: boolean; start: boolean[]; loose: boolean[]; edges: Float64Array[] }

/** What the logic probe says about its point. `loose`: nothing holds it. `dead`: there is no power to compare it with. `hz`: how often it goes HIGH in a second, if that is known. */
export interface ProbeResult { is: 'high' | 'low' | 'changing' | 'between' | 'loose' | 'dead'; hz: number | null; volts: number; supply: number }

export type Measure = { kind: 'ohms' | 'continuity'; a: Ref; b: Ref }
export type MeasureResult = { ok: true; ohms: number } | { ok: false; why: string }

/** What the board answers to somebody who opens its page. `to`: go to this page instead. */
export interface WebReply { code: number; type: string; to: string | null; body: string }
export interface SimApi {
  /** Start from the beginning. Without a program the board just sits there powered. */
  /** `chip`: for a program with an `app` */
  /** `others`: the programs of the boards after the first one, by their ids */
  run(project: Project, program: Program | null, chip?: AnyChip, others?: Others): void
  stop(): void
  /** Press the board's reset button */
  restart(): void
  speed(s: Speed): void
  /** With speed 'line': go on to the next code line */
  nextLine(): void
  control(part: string, control: string, value: number | boolean): void
  /** Goes to the board on screen */
  serial(text: string): void
  /** Open a page of an ESP board. Null if it does not answer. */
  /** Sends a message to the board, through the message server. `by`: who sent it. */
  message(topic: string, text: string, by?: 'you' | 'other'): void
  /** Something that a person does on the phone beside an ESP32 */
  phone(what: PhoneDo): void
  /** Gives the sketch the text of a page that did not open */
  paste(url: string, text: string): void
  /** `type`: what kind of thing the body is. Left out for a form. */
  visit(method: string, path: string, body?: string, type?: string): Promise<WebReply | null>
  /** A page of the board keeps a line open: a WebSocket, or a stream of events. After "close" nothing more comes. */
  line(path: string, port: number, stream: boolean, hear: (says: SocketSays) => void): { say(text: string | Uint8Array): void; close(): void }
  replacePart(part: string): void
  scope(s: ScopeSettings): void
  logic(s: LogicSettings): void
  /** Put the logic probe on a point, or take it away */
  probe(at: Ref | null): void
  /** Meter used as an ammeter: put it between two pins (null takes it out). Reading comes back in frame.amps['meter']. */
  ammeter(between: [Ref, Ref] | null): void
  /** Resistance with the power off. Only while stopped. */
  measure(project: Project, m: Measure): Promise<MeasureResult>
  /** Run a hidden copy of the circuit as fast as possible and look at what it does */
  check(project: Project, program: Program | null, check: Check): Promise<{ ok: true } | { ok: false; message: string }>
  /** Stop a check that is still working. Its promise fails. */
  cancelCheck(): void
  /** Wiring mistakes that can be seen without running */
  inspect(project: Project): Promise<Fault[]>
}
