// Lessons are data. Anybody can write one without touching the simulator.
import type { Project, Ref } from '../model/types'

/** Something to look for. Used live ("until") and in hidden checks. Numbers are averages over the last 100 ms. */
export type Expect =
  | { part: string; key: string; above?: number; below?: number; is?: string | boolean }
  /** Text of a part, such as a screen, matches this pattern */
  | { part: string; key: string; like: string }
  | { ref: Ref; above?: number; below?: number }
  | { control: string; above?: number; below?: number; is?: boolean }
  /** Serial text since the last `set` (or since Run, when live) matches this pattern */
  | { said: string; not?: boolean }
  /** How often a part's state went from low to high since the last `set` */
  | { blinks: string; atLeast?: number; atMost?: number }
  | { joined: [Ref, Ref]; not?: boolean }
  /** The circuit runs on the page. For circuits of which nothing else is known. */
  | { running: true }
  | { all: Expect[] }
  | { any: Expect[] }

/** `send` types text into the box under the Serial monitor and clicks Send, and forgets the text and blinks seen so far.
 * `restart` starts the board from the beginning, like the button, and forgets the text and blinks. Saved numbers stay.
 * `set` moves controls, and forgets the text and blinks seen so far. With `keep` it goes on counting, for example over several presses. */
export type CheckStep = { set: Record<string, number | boolean>; keep?: true } | { wait: number } | { restart: true } | { send: string } | { expect: Expect; else: string }
/** `else` is said to the student when the expectation fails: what they would notice, never the answer. */
export type Check = CheckStep[]

/** What the page points at */
export type Target =
  /** `sensors`: the side panel while the circuit runs. `control:ldr1.light`: one slider, switch or button in it. */
  | { el: 'run' | 'restart' | 'serial' | 'volts' | 'code' | 'speed' | 'instruments' | 'problems' | 'view' | 'parts' | 'sensors' | `control:${string}` }
  | { ref: Ref } | { refs: Ref[] } | { part: string } | { wire: string }
  /** Code lines from the first match to the second (or just the first). Both are plain text that is part of the line, not patterns. */
  | { line: string; to?: string }
export interface Point { at: Target; say: string }

export interface Hint { say: string; point?: Point }
export type Step =
  | { kind: 'predict'; ask: string; choices: string[]; answer: number; why: string; look: Point[] }
  /** Each task is one wire or part to add. It is done as soon as `need` is true. */
  | { kind: 'build'; intro: string; tasks: { say: string; need: Expect; from: Point; to?: Point; wire?: [Ref, Ref]; part?: { type: string; id: string; props?: Record<string, number | string>; leads: Record<string, Ref> } }[] }
  | { kind: 'run'; say: string; then: string; until: Expect; point: Point; pass: string }
  | { kind: 'measure'; say: string; until: Expect; point: Point; also?: Target; pass: string }
  | { kind: 'read'; parts: { at: { line: string; to?: string }; label: string; say: string[] }[]; quiz: { ask: string; choices: string[]; answer: number; right: string; wrong: string; point?: Point } }
  /** `broken` replaces the circuit and/or code when the step starts. The student has to find out why. */
  /** `unseen`: the fault is in the lesson's own circuit from the start and nothing on the page tells about it until it is repaired. Only the hints help. The repaired circuit stays for the next steps. */
  | { kind: 'fix'; unseen?: true; broken: { project?: Project; code?: string }; say: string; checks: Check; hints: [Hint, Hint, Hint]; pass: string; answer: { project?: Project; code?: string } }
  | { kind: 'change'; edits: { say: string; example?: string; point: Point; checks: Check; pass: string; answer: string }[] }
  /** `pieces` is everything new the student may type here, in the names of this circuit, and what each piece does. `where` says where to type, if not inside `loop`. */
  | { kind: 'challenge'; say: string; pieces: { code: string; does: string }[]; where?: string; checks: Check; hints: [Hint, Hint, Hint]; pass: string; answer: { project?: Project; code: string } }
  /** What a teacher wrote under their own circuit. Nobody but the teacher can say whether it is right, so the student says when it is done. */
  /** With `goal` Banao says it: the student's circuit has to do the same as this finished one. */
  | { kind: 'task'; say: string; goal?: Goal }

export interface Goal { project: Project; /** The printed text counts too */ text?: true }

export interface Lesson {
  id: string
  kind: 'lesson' | 'challenge'
  /** 1 to 9 for the first lessons, 10 to 14 for motors and power, then screens, sensors and Wi-Fi */
  n: number
  title: string
  /** One line: what it does */
  about: string
  /** Part types shown on its card */
  shows: string[]
  /** Code words this lesson teaches, for checking that nothing is asked before it is taught */
  teaches: string[]
  /** The lesson uses the oscilloscope, so the page shows it even outside the Advanced workshop */
  scope?: true
  /** Circuit at the start, without what the student builds. Its code is the lesson's code. */
  start: Project
  steps: Step[]
}
