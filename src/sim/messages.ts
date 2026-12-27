// What the page and the simulation worker say to each other
import type { AnyChip, Program } from '../compiler/types'
import type { Check } from '../lessons/types'
import type { Project, Ref } from '../model/types'
import type { Talk } from './mqtt'
import type { PhoneDo, PhoneView } from './phone'
import type { SocketDo, SocketSays } from './socket'
import type { Frame, LogicSettings, Measure, Others, ScopeSettings, Speed } from './protocol'

export type Controls = Record<string, number | boolean>
export type Job =
  | { do: 'check'; project: Project; program: Program | null; check: Check }
  | { do: 'measure'; project: Project; measure: Measure; controls: Controls }
  | { do: 'inspect'; project: Project }
export type ToWorker =
  | { do: 'run'; id: number; project: Project; program: Program | null; /** For a program with an `app` */ chip?: AnyChip; others?: Others; /** The board on screen */ look?: string; controls: Controls; speed: Speed; scope: ScopeSettings | null; logic: LogicSettings | null; probe: Ref | null; meter: [Ref, Ref] | null; hidden: boolean; seed: number; /** Another number is another circuit: what was kept is forgotten */ table: number }
  /** Somebody opens a page of the board */
  | { do: 'visit'; text: string; /** What kind of thing the body is, when it is not a form */ type?: string }
  /** A page of the board keeps a line open */
  | { do: 'socket'; what: SocketDo; id: number; text?: string | Uint8Array; port?: number }
  /** Somebody else sends a message to the board */
  | { do: 'message'; topic: string; text: string }
  /** The text of a page that the browser may not read, pasted by hand */
  | { do: 'pasted'; pages: Record<string, string> }
  /** Something that a person does on the phone */
  | { do: 'phone'; what: PhoneDo }
  | { do: 'stop' } | { do: 'restart' } | { do: 'next' }
  /** The page has shown a frame and is ready for another */
  | { do: 'shown' }
  | { do: 'speed'; speed: Speed }
  | { do: 'control'; part: string; control: string; value: number | boolean }
  | { do: 'serial'; text: string; board?: string }
  /** Another board is on screen: its lines are followed */
  | { do: 'look'; board: string }
  | { do: 'replace'; part: string }
  | { do: 'scope'; scope: ScopeSettings }
  | { do: 'logic'; logic: LogicSettings }
  | { do: 'probe'; at: Ref | null }
  | { do: 'meter'; between: [Ref, Ref] | null }
  | { do: 'hidden'; hidden: boolean }
  | { do: 'job'; id: number; job: Job }
export type FromWorker = { page: string; run: number } | { talk: Talk; run: number } | { phone: PhoneView | null; run: number } | { socket: SocketSays; run: number } | /** This page did not open */ { shut: string; run: number } | { frame: Frame; run: number } | { job: number; result: unknown } | { job: number; error: string } | { failed: string; run: number }
