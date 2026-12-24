// Where the person is, and their work in each place. Lasts for this tab only: a reload comes back here, a new tab starts clean.
import { effect, signal } from '@preact/signals'
import { emptyProject, type Project } from '../model/types'
import { closeLesson, openLesson, own } from '../lessons/controller'
import type { LessonState } from '../lessons/engine'
import { at, doneIds, follows, lessonOf, plan } from '../lessons/state'
import { allowed } from '../organise/access'
import { backToClass, seat, stepAside } from '../live/student'
import type { Place } from './SiteNav'
import type { Plan } from '../share/link'
import { stopRun } from './actions'
import { lessonId, openProject, project, screen, type Screen } from './store'

/** The page chosen on the home page. Only the home page leads from one to the other. */
export type Way = 'workshop' | 'advanced'
interface Kept { project: Project; state: LessonState; own: Project | null }
interface Tab { who: Way | null; screen: Screen; lesson: string | null; done: string[]; bench: Project | null; lessons: Record<string, Kept>; plan?: Plan | null; from?: typeof from; left?: Left }
interface Left { bench: boolean; lesson: string | null }

const KEY = 'banao.tab'
export const who = signal<Way | null>(null)
const bench = signal<Project | null>(null)
let kept: Record<string, Kept> = {}, restoring = true
/** The last lesson that was open in this tab, and whether the workbench came after it */
const left = signal<Left>({ bench: false, lesson: null })
/** Where the person clicked to get to a page that is reached from several places. Back goes there, not always home. */
interface Spot { screen: Screen; ask?: string | null; top: number }
/** How far down the lessons page was when somebody left it with a button. The page takes it when it opens again. */
export const landing: { top: number; card: string | null } = { top: 0, card: null }
let from: { organise?: Spot; credits?: Spot } = {}

function read(): Tab | null { try { const t = JSON.parse(sessionStorage.getItem(KEY) ?? 'null'); return t && typeof t === 'object' && Array.isArray(t.done) ? t : null } catch { return null } }
/** Copies what is on the page into its place */
function put() {
  if (screen.peek() === 'bench') bench.value = project.peek()
  const id = lessonId.peek(), s = at.peek(); if (id && s) kept = { ...kept, [id]: { project: project.peek(), state: s, own: own.peek() } }
}
function save() {
  if (restoring) return
  put()
  const t: Tab = { who: who.peek(), screen: screen.peek(), lesson: lessonId.peek(), done: doneIds.peek(), bench: bench.peek(), lessons: kept, plan: plan.peek(), from, left: left.peek() }
  try { sessionStorage.setItem(KEY, JSON.stringify(t)) } catch { try { sessionStorage.setItem(KEY, JSON.stringify({ ...t, lessons: {} })) } catch { /* storage is full or off: only a reload would miss it */ } }
}

const focusTitle = () => requestAnimationFrame(() => document.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true }))
let inHistory = false
function show(s: Screen, ask?: string | null) {
  screen.value = s
  // The same place again is no step back in the history
  const now = history.state as { screen?: Screen; lesson?: string | null } | null, lesson = lessonId.peek()
  if (!inHistory && (now?.screen !== s || (now.lesson ?? null) !== lesson)) history.pushState({ screen: s, lesson, ...ask && { ask } }, '')
  focusTitle()
}
export function goLessons() { put(); if (screen.peek() === 'lesson') landing.card = lessonId.peek(); closeLesson(); show('lessons') }
export function goLesson(id: string) { put(); if (openLesson(id, kept[id])) { left.value = { bench: false, lesson: id }; show('lesson') } }
export function goBench(copy?: Project) {
  put(); closeLesson()
  if (copy) { openProject(copy); bench.value = copy } else if (!bench.peek() || project.peek() !== bench.peek()) openProject(bench.peek() ?? emptyProject()) // the circuit that is open keeps its Undo
  left.value = { ...left.peek(), bench: true }; show('bench')
}
export function goHome() { put(); closeLesson(); show('hello') }
function visit(to: 'credits' | 'organise') {
  const s = screen.peek(); if (!inHistory && s !== to) from = { ...from, [to]: { screen: s, ask: s === 'hello' ? (history.state as { ask?: string } | null)?.ask : null, top: document.querySelector('.page')?.scrollTop ?? 0 } }
  put(); closeLesson(); show(to)
}
export function goCredits() { visit('credits') }
export function goOrganise() { visit('organise') }
/** From the lessons that an organiser tries out. That is no new way in, so the way back stays as it was. */
export function backToPlanning() { put(); closeLesson(); show('organise') }
/** The way back from a page that is reached from several places, for its first row */
export function wayBack(page: 'credits' | 'organise') {
  const f = from[page], s = f?.screen
  const to = s === 'lessons' ? plan.peek() ? 'Your lessons' : 'All lessons' : s === 'organise' ? 'Back to planning' : s === 'real' ? 'Back' : f?.ask ? 'Back' : 'Home page'
  const go = () => {
    if (s === 'lessons') goLessons(); else if (s === 'organise') backToPlanning(); else if (s === 'real') goReal(); else { put(); closeLesson(); show('hello', f?.ask) }
    if (s === 'lessons') landing.top = f!.top
  }
  return { to, go }
}
export function goReal() { put(); stopRun(); show('real') }
/** The workshop is for learning alone: a class has its own way in */
export function choose(w: Way) {
  who.value = w; if (w === 'advanced') return goBench()
  if (allowed.peek() && !seat.peek()) plan.value = null // an organiser who tried out a plan
  stepAside(); goLessons()
}
export function goClass() { who.value = 'workshop'; backToClass(); goLessons() }

/** What the home page offers to go back to: the place that was left last in this tab. A new tab has none, because computers are shared. A finished lesson is not offered, the one after it is. */
export function carryOn() {
  const was = left.value, b = bench.value, mine = b && (b.parts.length > 0 || b.code[0]?.text !== emptyProject().code[0].text) ? b : null
  let l = was.lesson ? lessonOf(was.lesson) : null; if (l && doneIds.value.includes(l.id)) l = follows(l)
  if (mine && (was.bench || !l)) return { bench: mine, go: () => choose('advanced') }
  if (!l) return null
  const id = l.id, step = kept[id]?.state.step
  return { lesson: l, step: step === undefined ? null : Math.min(step + 1, l.steps.length), go: () => { who.value = 'workshop'; goLesson(id) } }
}
/** To a page from the top bar, or from the address after the page of a certificate */
export function goPlace(to: Place) {
  if (to === 'credits') return goCredits()
  if (to === 'plan') return goOrganise()
  if (to === 'bench') return choose('advanced')
  const s = seat.peek(), mine = s?.me && !s.over
  if (to === 'join') { if (mine) return goClass(); put(); closeLesson(); return show('hello', 'join') }
  // The lessons of a class or of a link stay. An organiser who tried out a plan gets all of them.
  who.value = 'workshop'; if (allowed.peek() && !s) plan.value = null
  goLessons()
}

/** After loading: back to where this tab was, or the home page */
export function begin() {
  const t = read()
  if (t) { who.value = t.who; doneIds.value = t.done; bench.value = t.bench; kept = t.lessons ?? {}; plan.value = t.plan ?? null; from = t.from ?? {}; left.value = t.left ?? { bench: !!t.bench, lesson: t.lesson } }
  restoring = false; inHistory = true
  if (t?.screen === 'organise') goOrganise()
  else if (!t?.who || t.screen === 'hello') screen.value = 'hello'
  else if (t.screen === 'lesson' && t.lesson && lessonOf(t.lesson)) goLesson(t.lesson)
  else if (t.screen === 'bench') goBench()
  else if (t.screen === 'real') { goBench(); goReal() }
  else if (t.screen === 'credits') goCredits()
  else goLessons()
  inHistory = false
  const was = history.state as { screen?: Screen } | null // a step within the page stays open
  history.replaceState({ ...was?.screen === screen.peek() && was, screen: screen.peek(), lesson: lessonId.peek() }, '')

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
