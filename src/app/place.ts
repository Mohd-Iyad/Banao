// Where the person is, and their work in each place. Lasts for this tab only: a reload comes back here, a new tab starts clean.
import { effect, signal } from '@preact/signals'
import { emptyProject, type Project } from '../model/types'
import { closeLesson, openLesson, own } from '../lessons/controller'
import type { LessonState } from '../lessons/engine'
import { at, doneIds, lessons, plan } from '../lessons/state'
import { backToClass, stepAside } from '../live/student'
import type { Plan } from '../share/link'
import { stopRun } from './actions'
import { lessonId, openProject, project, screen, type Screen } from './store'

/** The page chosen on the home page. Only the home page leads from one to the other. */
export type Way = 'workshop' | 'advanced'
interface Kept { project: Project; state: LessonState; own: Project | null }
interface Tab { who: Way | null; screen: Screen; lesson: string | null; done: string[]; bench: Project | null; lessons: Record<string, Kept>; plan?: Plan | null }

const KEY = 'banao.tab'
export const who = signal<Way | null>(null)
const bench = signal<Project | null>(null)
let kept: Record<string, Kept> = {}, restoring = true

function read(): Tab | null { try { const t = JSON.parse(sessionStorage.getItem(KEY) ?? 'null'); return t && typeof t === 'object' && Array.isArray(t.done) ? t : null } catch { return null } }
/** Copies what is on the page into its place */
function put() {
  if (screen.peek() === 'bench') bench.value = project.peek()
  const id = lessonId.peek(), s = at.peek(); if (id && s) kept = { ...kept, [id]: { project: project.peek(), state: s, own: own.peek() } }
}
function save() {
  if (restoring) return
  put()
  const t: Tab = { who: who.peek(), screen: screen.peek(), lesson: lessonId.peek(), done: doneIds.peek(), bench: bench.peek(), lessons: kept, plan: plan.peek() }
  try { sessionStorage.setItem(KEY, JSON.stringify(t)) } catch { try { sessionStorage.setItem(KEY, JSON.stringify({ ...t, lessons: {} })) } catch { /* storage is full or off: only a reload would miss it */ } }
}

const focusTitle = () => requestAnimationFrame(() => document.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true }))
let inHistory = false
function show(s: Screen) {
  screen.value = s
  // The same place again is no step back in the history
  const now = history.state as { screen?: Screen; lesson?: string | null } | null, lesson = lessonId.peek()
  if (!inHistory && (now?.screen !== s || (now.lesson ?? null) !== lesson)) history.pushState({ screen: s, lesson }, '')
  focusTitle()
}
export function goLessons() { put(); closeLesson(); show('lessons') }
export function goLesson(id: string) { put(); if (openLesson(id, kept[id])) show('lesson') }
export function goBench(copy?: Project) {
  put(); closeLesson()
  if (copy) { openProject(copy); bench.value = copy } else if (!bench.peek() || project.peek() !== bench.peek()) openProject(bench.peek() ?? emptyProject()) // the circuit that is open keeps its Undo
  show('bench')
}
export function goHome() { put(); closeLesson(); show('hello') }
export function goCredits() { put(); closeLesson(); show('credits') }
export function goOrganise() { put(); closeLesson(); show('organise') }
export function goReal() { put(); stopRun(); show('real') }
/** The workshop is for learning alone: a class has its own way in */
export function choose(w: Way) { who.value = w; if (w === 'advanced') goBench(); else { stepAside(); goLessons() } }
export function goClass() { who.value = 'workshop'; backToClass(); goLessons() }

/** After loading: back to where this tab was, or the home page */
export function begin() {
  const t = read()
  if (t) { who.value = t.who; doneIds.value = t.done; bench.value = t.bench; kept = t.lessons ?? {}; plan.value = t.plan ?? null }
  restoring = false; inHistory = true
  if (t?.screen === 'organise') goOrganise()
  else if (!t?.who || t.screen === 'hello') screen.value = 'hello'
  else if (t.screen === 'lesson' && t.lesson && lessons.peek().some(l => l.id === t.lesson)) goLesson(t.lesson)
  else if (t.screen === 'bench' || t.screen === 'real') goBench()
  else if (t.screen === 'credits') goCredits()
  else goLessons()
  inHistory = false
  history.replaceState({ screen: screen.peek(), lesson: lessonId.peek() }, '')

  let timer = 0
  effect(() => { project.value; at.value; own.value; screen.value; doneIds.value; who.value; plan.value; clearTimeout(timer); timer = window.setTimeout(save, 300) })
  addEventListener('pagehide', save)
  addEventListener('popstate', (e: PopStateEvent) => {
    const s = e.state as { screen: Screen; lesson: string | null } | null; if (!s) return
    inHistory = true
    if (s.screen === 'lesson' && s.lesson) goLesson(s.lesson)
    else if (s.screen === 'bench') goBench(); else if (s.screen === 'credits') goCredits(); else if (s.screen === 'real') goReal(); else if (s.screen === 'organise') goOrganise();
    else if (s.screen === 'hello') { put(); closeLesson(); screen.value = 'hello' } else goLessons()
    inHistory = false
  })
}
