// Joins the lesson engine to the circuit, the code and the simulation
import { computed, effect, signal } from '@preact/signals'
import { started, stopRun } from '../app/actions'
import { controls, edit, faults, frame, lessonId, nets, openProject, problems, project, run, serialText, setCode, view } from '../app/store'
import { lineText } from '../app/lineText'
import type { Project } from '../model/types'
import { PARTS } from '../parts'
import { sim } from '../sim/client'
import { putBack, withTask, wrongWire } from './build'
import * as E from './engine'
import type { ExpectContext } from './expect'
import { test } from './expect'
import { at, checking, doneIds, lesson, lessonCode, lessonOf, opened, pointed, unseen } from './state'
import type { Check, Step } from './types'
import { createWatch } from './watch'

/** The student's circuit while a Fix step shows a broken one */
export const own = signal<Project | null>(null)
const watch = createWatch()

const live = (): ExpectContext => ({
  state: watch.state, blinks: watch.blinks, said: serialText.value,
  volts: r => { const n = nets.value.of(r); return n < 0 ? undefined : watch.volts(n) },
  control: name => {
    if (name in controls.value) return controls.value[name]
    const [id, key] = name.split('.'), c = PARTS[project.value.parts.find(p => p.id === id)?.type ?? '']?.controls.find(x => x.id === key)
    return c && 'default' in c ? c.default : undefined
  },
  joined: (a, b) => nets.value.joined(a, b),
  running: run.value === 'running' && !!frame.value,
})

export const step = computed<Step | null>(() => { const l = lesson.value, s = at.value; return l && s ? l.steps[s.step] : null })
export const tasks = computed(() => { const st = step.value; return st?.kind === 'build' ? E.tasksDone(st, live()) : [] })
/** A wire of the student that blocks the one to make now */
export const wrong = computed(() => { const l = lesson.value, st = step.value; return l && st ? wrongWire(l, project.value, st, tasks.value.indexOf(false)) : null })
/** The circuit with everything that belongs to the lesson, if something of it was taken away */
export const whole = computed(() => { const l = lesson.value, s = at.value; return l && s && !s.ended ? putBack(l, project.value, s.step, s.passed, tasks.value, t => test(t.need, live())) : null })
export function dropWrong() { const w = wrong.peek(); if (w) { stopRun(); edit(p => ({ ...p, wires: p.wires.filter(x => x.id !== w.id) })) } }
export function restore() { const p = whole.peek(); if (p) { stopRun(); edit(() => p) } }
/** False while somebody is typing: "Click Run" would come too early */
const settled = signal(true)
const PAUSE = 1500
/** The project as it was when the step began or last ran */
const seen = signal<Project | null>(null)
export const changed = computed(() => { const p = project.value, q = seen.value; return !!q && (p.parts !== q.parts || p.wires !== q.wires || p.code[0]?.text !== q.code[0]?.text) })
/** What stops the code from running. Warnings do not. */
export const mistake = computed(() => problems.value.find(p => !p.soft))
export const aim = computed<E.Aim>(() => {
  const l = lesson.value, s = at.value; if (!l || !s) return { points: [], marks: [] }
  if (wrong.value) return { points: [], marks: [], ring: 'choices', also: { wire: wrong.value.id } }
  if (whole.value && run.value === 'stopped') return { points: [], marks: [], ring: 'choices' }
  const typing = changed.value && !settled.value
  const a = E.aim(l, s, { running: run.value === 'running', changed: changed.value && settled.value, done: tasks.value, problem: mistake.value ? lineText(mistake.value.line) : null })
  return typing && !a.also ? { ...a, also: { el: 'code' } } : a
})

/** Goes up when an answer is tested, or when a test no longer matters */
let round = 0, stopGoal: (() => void) | null = null
const cancelCheck = () => { round++; if (checking.peek()) { sim.cancelCheck(); stopGoal?.() } checking.value = false }

const set = (s: E.LessonState) => { at.value = s; pointed.value = null }
/** Prepares the page for the step that starts now */
function enter() {
  const l = lesson.peek()!, s = at.peek()!, st = l.steps[s.step]
  if (own.peek()) { stopRun(); openProject(own.peek()!); own.value = null }
  if (st.kind === 'fix' && st.unseen) stopRun()
  else if (st.kind === 'fix' && !s.ended) {
    stopRun(); own.value = project.peek()
    const p = st.broken.project ?? project.peek(), text = st.broken.code
    openProject(text === undefined ? p : { ...p, code: [{ name: 'sketch.ino', text }] })
  }
  lessonCode.value = E.lessonCodeAt(l, s); seen.value = project.peek()
}
function move(s: E.LessonState) {
  const was = at.peek()!; if (s === was) return
  cancelCheck()
  const st = step.peek()
  if (st?.kind === 'fix' && st.unseen && s.step > was.step && !was.passed[was.step]) { // skipped: the next steps need a circuit that works
    stopRun(); const p = st.answer.project ?? project.peek(), text = st.answer.code; openProject(text === undefined ? p : { ...p, code: [{ name: 'sketch.ino', text }] })
  }
  set(s); if (s.step !== was.step || s.ended !== was.ended) enter(); else { lessonCode.value = E.lessonCodeAt(lesson.peek()!, s); seen.value = project.peek() }
}

/** Begins a lesson, or goes on where the student was */
export function openLesson(id: string, kept?: { project: Project; state: E.LessonState; own: Project | null }) {
  stopRun(); cancelCheck(); watch.clear(); opened.value = lessonOf(id); lessonId.value = id
  const l = lesson.peek(); if (!l) { lessonId.value = null; return false }
  const usable = kept && kept.state.passed.length === l.steps.length && !kept.state.ended
  own.value = usable ? kept.own : null; openProject(usable ? kept.project : l.start); set(usable ? kept.state : E.begin(l))
  lessonCode.value = E.lessonCodeAt(l, at.peek()!); seen.value = project.peek()
  if (!usable && l.steps[0].kind === 'fix') enter()
  return true
}
export function closeLesson() { stopRun(); cancelCheck(); lessonId.value = null; at.value = null; own.value = null; lessonCode.value = null; pointed.value = null }

export const next = () => move(E.next(lesson.peek()!, at.peek()!))
export const goTo = (n: number) => move(E.goTo(at.peek()!, n))
export const pick = (n: number) => set(E.pick(lesson.peek()!, at.peek()!, n))
export const morePart = (by: number) => set(E.morePart(lesson.peek()!, at.peek()!, by))
/** The student has done what the teacher asked for */
export const finishTask = () => set(E.say(lesson.peek()!, at.peek()!))
export const hint = () => set(E.hint(at.peek()!))
/** Only for the tests: students cannot skip */
export function skip() {
  const st = step.peek()
  if (st?.kind === 'build') st.tasks.forEach((_, i) => doTask(i)) // the next steps need the circuit
  if (st?.kind === 'change') { stopRun(); setCode(st.edits.at(-1)!.answer) } // and the code
  move(E.skip(at.peek()!))
}

function doTask(i: number) {
  const st = step.peek(); if (st?.kind !== 'build' || tasks.peek()[i]) return
  stopRun(); edit(p => withTask(lesson.peek()!, p, st.tasks[i]))
}
/** The code this step wants, if it wants code */
export const answer = computed<string | null>(() => { const st = step.value, s = at.value; return !st || !s ? null : st.kind === 'change' ? st.edits[s.edit].answer : st.kind === 'challenge' || st.kind === 'fix' ? st.answer.code ?? null : null })

const checksOf = (st: Step, s: E.LessonState): Check | null => st.kind === 'change' ? st.edits[s.edit].checks : st.kind === 'fix' || st.kind === 'challenge' ? st.checks : null
async function check() {
  const st = step.peek(), s = at.peek(), go = started.peek(), goal = st?.kind === 'task' ? st.goal : undefined, checks = st && s && checksOf(st, s); if (!checks && !goal || !go) return
  const mine = ++round; checking.value = true
  let r: E.Judged
  try { r = goal ? await (await import('./goalCheck').then(m => { stopGoal = m.stopGoal; return m })).checkGoal(goal, go.project, go.program) : await sim.check(go.project, go.program, checks!) } catch { r = { ok: false, message: 'Your answer could not be checked. Click Run to try again.' } }
  if (mine !== round) return
  checking.value = false
  const now = at.peek(); if (now && step.peek() === st && now.step === s!.step && now.edit === s!.edit) at.value = E.judged(lesson.peek()!, now, r)
}

/** Time to look at the instrument before a measurement counts, in milliseconds */
const LOOK = 2500
/** Everything a lesson watches while the app is open */
export function watchLessons() {
  let measuring = '', since = 0, n = started.peek()?.n ?? 0, shown: string | null = null, text = project.peek().code[0]?.text, pause: ReturnType<typeof setTimeout> | undefined
  const stops = [
    effect(() => { const f = frame.value; if (f) watch.add(f); else watch.clear() }),
    effect(() => { // steps that pass by themselves
      const st = step.value, s = at.value; if (!st || !s || s.ok || s.ended) return
      frame.value; tasks.value
      // A measurement counts only after there was time to look at it, with readings from this step
      if (st.kind === 'measure') { const key = `${lessonId.peek()} ${s.step}`; if (measuring !== key) { measuring = key; since = Date.now(); watch.clear(); return } if (Date.now() - since < LOOK) return } else measuring = ''
      const done = st.kind === 'build' ? tasks.value.every(Boolean) : (st.kind === 'run' || st.kind === 'measure') && test(st.until, live())
      if (done) at.value = E.pass(lesson.peek()!, s)
    }),
    effect(() => { const go = started.value; if (go && go.n !== n) { n = go.n; seen.value = go.project; pointed.value = null; if (at.peek()) void check() } }),
    effect(() => { const now = project.value.code[0]?.text; if (now === text) return; text = now; settled.value = false; const s = at.peek(); if (s?.no) at.value = { ...s, no: null }; clearTimeout(pause); pause = setTimeout(() => { settled.value = true }, PAUSE) }),
    effect(() => { const s = at.value, l = lesson.value; if (l && s && E.finished(l, s) && !doneIds.peek().includes(l.id)) doneIds.value = [...doneIds.peek(), l.id] }),
    effect(() => { project.value; if (run.value !== 'running') cancelCheck() }),
    effect(() => { // a circuit that is not finished has loose ends: only damage is worth telling
      const kind = step.value?.kind; if ((kind === 'predict' || kind === 'build' || unseen.value) && faults.value.some(f => f.level === 'warn')) faults.value = faults.value.filter(f => f.level !== 'warn')
    }),
    effect(() => { // a new thing to do on the wiring: show the wiring
      const s = at.value, key = s && [s.step, s.edit, s.hints, tasks.value.indexOf(false), s.ok].join(); if (key === shown) return
      shown = key; if (needsWiring(aim.peek()) && view.peek() === '3d') view.value = '2d'
    }),
  ]
  return () => stops.forEach(f => f())
}
const needsWiring = (a: E.Aim) => [...a.points, ...a.marks].some(p => 'ref' in p.at || 'refs' in p.at || 'part' in p.at || 'wire' in p.at)
