// What the editor, 3D view and lessons need to know about a kind of part. Electrical behaviour is in parts/models.
import type { Pt, PropValue } from '../model/types'

export type PinRole = 'power' | 'ground' | 'digital' | 'analog' | 'signal' | 'passive'
export interface PinDef {
  id: string
  /** Shown to people: "Pin 13", "Long leg (+)" */
  name: string
  /** One plain sentence: what it is for */
  help: string
  /** From the drawing's top-left corner, in hole spacings */
  at: Pt
  role: PinRole
  /** A breadboard hole: legs can plug into it */
  hole?: boolean
}

export type PropDef =
  | { id: string; name: string; kind: 'number'; default: number; min: number; max: number; unit: string; choices?: number[] }
  | { id: string; name: string; kind: 'choice'; default: string; choices: { value: string; name: string }[] }

/** Something a person can operate while the circuit runs. The value is a number (0 to 1 unless min/max say otherwise) or a boolean. */
export type ControlDef =
  | { id: string; name: string; kind: 'slider'; default: number; min: number; max: number; step: number; unit: string; low: string; high: string; /** Only a few places, each with its own name */ names?: string[]; /** Each turn multiplies the value, for numbers from very small to very big */ log?: boolean }
  | { id: string; name: string; kind: 'press'; /** Sign on the button */ short?: string; /** What to do, in place of "Hold to press" */ say?: string }
  | { id: string; name: string; kind: 'switch'; default: boolean; on: string; off: string }

type Slider = Extract<ControlDef, { kind: 'slider' }>
/** Where a slider or knob stands for a value, 0 to 1, and the value for a place. Sliders that multiply give round numbers. */
export const turnOf = (c: Slider, v: number) => c.log ? Math.log(v / c.min) / Math.log(c.max / c.min) : (v - c.min) / (c.max - c.min)
export const atTurn = (c: Slider, t: number) => c.log ? +(c.min * (c.max / c.min) ** t).toPrecision(2) : c.min + t * (c.max - c.min)
/** The numbers for an <input type="range"> */
export const range = (c: Slider, v: number) => c.log ? { min: 0, max: 1, step: .005, value: turnOf(c, v) } : { min: c.min, max: c.max, step: c.step, value: v }
export const ranged = (c: Slider, v: number) => c.log ? atTurn(c, v) : v

/** What a part looks like right now, sent from the simulation. Keys are listed in each part's `stateKeys`. */
export type PartState = Record<string, number | string | boolean>

export type PartGroup = 'Boards' | 'Basic parts' | 'Lights' | 'Inputs' | 'Sensors' | 'Sound and movement' | 'Power' | 'Switching' | 'Chips' | DigitalGroup
/** Groups that are only in the parts list while the Digital lab is on. Every part in one of them belongs to the lab. */
export const DIGITAL_GROUPS = ['Digital inputs', 'More gates', 'Flip-flops', 'Counters', 'Display drivers', 'Adders'] as const
export type DigitalGroup = typeof DIGITAL_GROUPS[number]

export interface PartDef {
  type: string
  name: string
  group: PartGroup
  /** Extra search words */
  words: string[]
  /** What it is and what it does, for a 10-year-old. Two short sentences at most. */
  help: string
  /** Drawing size in hole spacings */
  size: Pt
  /** The point of the drawing that `Part.at` places. For parts with legs this is the first pin. */
  anchor: Pt
  /**
   * base: stands on the table (board, breadboard, battery, module); wires go to its pins.
   * legs: fixed legs that plug into breadboard holes, or stand loose.
   * stretch: two leads that can reach any two holes (resistor, diode, capacitor).
   */
  mount: 'base' | 'legs' | 'stretch'
  pins: PinDef[]
  /** Pins that are always joined inside the part */
  joined?: string[][]
  props: PropDef[]
  controls: ControlDef[]
  stateKeys: string[]
  /** A 3D model that several kinds of part share, and what is written on it. Without it the model has the name of the part. */
  body?: { model: string; print?: string }
  /** SVG markup for the inside of a <g>, 10 units per hole, origin at the drawing's top-left. `span` (holes) is set for stretch parts, whose first pin is then at 0,0 and second at span*10,0. */
  draw(props: Record<string, PropValue>, span?: number): string
  /** Cheap changes to an already drawn part (glow, knob angle, scorch mark). Must not rebuild the drawing. */
  live?(g: SVGGElement, state: PartState, props: Record<string, PropValue>): void
  /** Where to grab a control on the drawing, in hole spacings: a round area */
  grab?: { control: string; at: Pt; r: number; turn?: [fromDeg: number, toDeg: number]; /** A stick: it works `control` to the right and `y` downwards, moves this far to each side, and springs back */ stick?: { y: string; reach: number } }[]
}

/** Goes away when the Digital lab is turned off */
export const isDigital = (d: Pick<PartDef, 'group'> | undefined) => !!d && (DIGITAL_GROUPS as readonly string[]).includes(d.group)
