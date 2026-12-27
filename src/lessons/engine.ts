// How a lesson moves on. Pure: the panel and the controller do everything that touches the page.
import { test, type ExpectContext } from './expect'
import type { Lesson, Point, Step, Target } from './types'

export interface LessonState {
  step: number
  /** Furthest step opened so far */
  reached: number
  passed: boolean[]
  /** The step, or the current guided edit, is done: the next button shows */
  ok: boolean
  /** What the last check noticed */
  no: string | null
  guess: number | null
  picked: number | null
  part: number
  edit: number
  hints: number
  /** Banao could not check the teacher's task, so the student says when it is done */
  unsure?: boolean
  /** The last step is over */
  ended: boolean
}
const fresh = { unsure: false, ok: false, no: null, picked: null, part: 0, edit: 0, hints: 0 }

export const STEP_NAMES: Record<Step['kind'], string> = { predict: 'Predict', build: 'Build', run: 'Run', measure: 'Measure', read: 'Read the code', fix: 'Fix', change: 'Change the code', challenge: 'Challenge', task: 'Your task' }
export const NEXT_NAMES: Record<Step['kind'], string> = { predict: 'make a guess', build: 'build it', run: 'run it', measure: 'measure it', read: 'read the code', fix: 'find the fault', change: 'change the code', challenge: 'challenge', task: 'your task' }

export const begin = (l: Lesson): LessonState => ({ ...fresh, step: 0, reached: 0, passed: l.steps.map(() => false), guess: null, ended: false })
export const goTo = (s: LessonState, step: number): LessonState => step < 0 || step > s.reached ? s : { ...s, ...fresh, step, ended: false }
export const pass = (l: Lesson, s: LessonState): LessonState => {
  const st = l.steps[s.step], whole = st.kind !== 'change' || s.edit === st.edits.length - 1
  return { ...s, ok: true, no: null, passed: whole ? s.passed.map((p, i) => p || i === s.step) : s.passed }
}
const leave = (s: LessonState): LessonState => s.step < s.passed.length - 1 ? { ...s, ...fresh, step: s.step + 1, reached: Math.max(s.reached, s.step + 1) } : { ...s, ended: true }
export const next = (l: Lesson, s: LessonState): LessonState => {
  const st = l.steps[s.step]
  return st.kind === 'change' && s.edit < st.edits.length - 1 ? { ...s, ok: false, no: null, edit: s.edit + 1 } : leave(s)
}
/** Only for the tests: students cannot skip */
export const skip = (s: LessonState): LessonState => leave(s)
/** A tick needs every step */
export const finished = (l: Lesson, s: LessonState) => s.passed.length === l.steps.length && s.passed.every(Boolean)

export function pick(l: Lesson, s: LessonState, choice: number): LessonState {
  const st = l.steps[s.step]
  if (st.kind === 'predict') return pass(l, { ...s, guess: choice, picked: choice })
  if (st.kind !== 'read' || s.ok) return s
  const t = { ...s, picked: choice }; return choice === st.quiz.answer ? pass(l, t) : t
}
/** The student says that the teacher's task is done */
export const say = (l: Lesson, s: LessonState): LessonState => { const st = l.steps[s.step]; return st.kind === 'task' && (!st.goal || s.unsure) && !s.ok ? pass(l, s) : s }
export function morePart(l: Lesson, s: LessonState, by: number): LessonState {
  const st = l.steps[s.step]; return st.kind === 'read' ? { ...s, picked: null, part: Math.max(0, Math.min(st.parts.length, s.part + by)) } : s
}
export const hint = (s: LessonState): LessonState => ({ ...s, hints: Math.min(3, s.hints + 1) })
export type Judged = { ok: true } | { ok: false; message: string; unsure?: true }
export const judged = (l: Lesson, s: LessonState, r: Judged): LessonState => r.ok ? pass(l, s) : s.ok ? s : { ...s, no: r.message, unsure: !!r.unsure }

export const tasksDone = (st: Step, c: ExpectContext): boolean[] => st.kind === 'build' ? st.tasks.map(t => test(t.need, c)) : []

const unseenAt = (l: Lesson) => l.steps.findIndex(s => s.kind === 'fix' && s.unseen)
/** The page must not tell that something is wrong with the wiring: the student is still looking for it. Hints point at the place, and a warning sign would cover the hole to use. */
export const secret = (l: Lesson, s: LessonState): boolean => { const f = unseenAt(l); return s.step <= f && !s.passed[f] }

/** The code that "Reset code" brings back */
export function lessonCodeAt(l: Lesson, s: LessonState): string {
  const st = l.steps[s.step], f = unseenAt(l), fix = f >= 0 && s.step > f ? l.steps[f] : null, start = (fix?.kind === 'fix' ? fix.answer.code : undefined) ?? l.start.code[0]?.text ?? ''
  if (st.kind === 'fix') return st.broken.code ?? st.broken.project?.code[0]?.text ?? start
  return st.kind === 'change' && s.edit > 0 ? st.edits[s.edit - 1].answer : start
}

export interface Live {
  running: boolean
  /** The code or wiring changed since the last run in this step */
  changed: boolean
  /** Which build tasks are done */
  done: boolean[]
  /** The code line with a mistake, as text that finds exactly that line */
  problem: string | null
}
export interface Aim {
  /** One thing to point at, or the two ends of a wire: "1. Click here", "2. Click here" */
  points: Point[]
  /** Things named in a question: a ring and a name, no Guide Wire */
  marks: Point[]
  also?: Target
  /** Ring round something in the panel itself */
  ring?: 'choices' | 'next'
}
const RUN: Target = { el: 'run' }

export function aim(l: Lesson, s: LessonState, live: Live): Aim {
  const st = l.steps[s.step], to = (...points: Point[]): Aim => ({ points, marks: [] })
  if (s.ended) return to()
  if (s.ok) return { ...to(), ring: 'next', also: st.kind === 'measure' && live.running ? st.also : undefined }
  if (live.problem) return to({ at: { line: live.problem }, say: 'Look at this line' })
  if (st.kind === 'predict') return { points: [], marks: st.look, ring: 'choices' }
  if (st.kind === 'build') { const t = st.tasks.find((_, i) => !live.done[i]); return t ? to(t.from, ...(t.to ? [t.to] : [])) : to() }
  if (st.kind === 'run' || st.kind === 'measure') return live.running ? { ...to(st.point), also: st.kind === 'measure' ? st.also : undefined } : to({ at: RUN, say: 'Click Run' })
  if (st.kind === 'read') { const p = st.parts[s.part]; return p ? to({ at: p.at, say: p.label }) : st.quiz.point ? to(st.quiz.point) : to() }
  if (st.kind === 'task') return live.running || live.changed ? to() : to({ at: RUN, say: 'Click Run' })
  if (live.changed) return live.running ? to() : to({ at: RUN, say: 'Click Run to try it' })
  if (st.kind === 'change') return to(st.edits[s.edit].point)
  const h = s.hints ? st.hints[s.hints - 1].point : undefined; return h ? to(h) : to()
}
