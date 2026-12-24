// What the page and the simulation worker say to each other
import type { Program } from '../compiler/types'
import type { Check } from '../lessons/types'
import type { Project, Ref } from '../model/types'
import type { Talk } from './mqtt'
import type { Frame, LogicSettings, Measure, ScopeSettings, Speed } from './protocol'

export type Controls = Record<string, number | boolean>
export type Job =
  | { do: 'check'; project: Project; program: Program | null; check: Check }
  | { do: 'measure'; project: Project; measure: Measure; controls: Controls }
  | { do: 'inspect'; project: Project }
export type ToWorker =
  | { do: 'run'; id: number; project: Project; program: Program | null; controls: Controls; speed: Speed; scope: ScopeSettings | null; logic: LogicSettings | null; probe: Ref | null; meter: [Ref, Ref] | null; hidden: boolean; seed: number; /** Another number is another circuit: what was kept is forgotten */ table: number }
  /** Somebody opens a page of the board */
  | { do: 'visit'; text: string }
  /** Somebody else sends a message to the board */
  | { do: 'message'; topic: string; text: string }
  /** The text of a page that the browser may not read, pasted by hand */
  | { do: 'pasted'; pages: Record<string, string> }
  | { do: 'stop' } | { do: 'restart' } | { do: 'next' }
  /** The page has shown a frame and is ready for another */
  | { do: 'shown' }
  | { do: 'speed'; speed: Speed }
  | { do: 'control'; part: string; control: string; value: number | boolean }
  | { do: 'serial'; text: string }
  | { do: 'replace'; part: string }
  | { do: 'scope'; scope: ScopeSettings }
  | { do: 'logic'; logic: LogicSettings }
  | { do: 'probe'; at: Ref | null }
  | { do: 'meter'; between: [Ref, Ref] | null }
  | { do: 'hidden'; hidden: boolean }
  | { do: 'job'; id: number; job: Job }
export type FromWorker = { page: string; run: number } | { talk: Talk; run: number } | /** This page did not open */ { shut: string; run: number } | { frame: Frame; run: number } | { job: number; result: unknown } | { job: number; error: string } | { failed: string; run: number }
