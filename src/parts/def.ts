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
  | { id: string; name: string; kind: 'slider'; default: number; min: number; max: number; step: number; unit: string; low: string; high: string }
  | { id: string; name: string; kind: 'press'; /** Sign on the button */ short?: string }
  | { id: string; name: string; kind: 'switch'; default: boolean; on: string; off: string }

/** What a part looks like right now, sent from the simulation. Keys are listed in each part's `stateKeys`. */
export type PartState = Record<string, number | string | boolean>

export type PartGroup = 'Boards' | 'Basic parts' | 'Lights' | 'Inputs' | 'Sensors' | 'Sound and movement' | 'Power' | 'Switching'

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
  /** SVG markup for the inside of a <g>, 10 units per hole, origin at the drawing's top-left. `span` (holes) is set for stretch parts, whose first pin is then at 0,0 and second at span*10,0. */
  draw(props: Record<string, PropValue>, span?: number): string
  /** Cheap changes to an already drawn part (glow, knob angle, scorch mark). Must not rebuild the drawing. */
  live?(g: SVGGElement, state: PartState, props: Record<string, PropValue>): void
  /** Where to grab a control on the drawing, in hole spacings: a round area */
  grab?: { control: string; at: Pt; r: number; turn?: [fromDeg: number, toDeg: number]; /** A stick: it works `control` to the right and `y` downwards, moves this far to each side, and springs back */ stick?: { y: string; reach: number } }[]
}
