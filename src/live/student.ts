// The student's side of a live class. The page tells the organiser which lesson and step it is on, and picks up a changed plan.
// It sends a first name, the lesson, the step and the ticks. Never the code, the circuit or anything else.
import { effect, signal } from '@preact/signals'
import { at, doneIds, lesson, lessons, plan } from '../lessons/state'
import type { LivePlan } from '../../server/classes'
import { ask } from './ask'

export interface Seat { id: string; name: string; me: string | null; v: number; /** Why it stopped */ over?: string; /** The certificate of this student, or that they asked for it */ cert?: string; asked?: boolean }
const KEY = 'banao.class', EVERY = 45_000
const kept = (): Seat | null => { try { const s = JSON.parse(sessionStorage.getItem(KEY) ?? 'null'); return s && typeof s.id === 'string' ? s : null } catch { return null } }
/** The class this tab belongs to. Lasts for the tab, like the ticks. */
export const seat = signal<Seat | null>(kept())
export const help = signal(false)
const set = (s: Seat | null) => { seat.value = s; try { if (s) sessionStorage.setItem(KEY, JSON.stringify(s)); else sessionStorage.removeItem(KEY) } catch { /* only until the page closes */ } }
const use = (p: LivePlan) => { const known = lessons.peek().map(l => l.id); plan.value = { ...p, ids: p.ids.filter(i => known.includes(i)) } }

export async function openClass(id: string): Promise<string | null> {
  if (seat.peek()?.id === id && seat.peek()?.me && !seat.peek()?.over) return null
  const r = await ask('look', { id }); if (!r.ok) return r.error
  use(r.plan); help.value = false; set({ id, name: '', me: null, v: r.v }); return null
}
export async function join(name: string): Promise<string | null> {
  const s = seat.peek(); if (!s) return 'gone'
  const r = await ask('join', { id: s.id, name, v: s.v }); if (!r.ok) return r.error
  if (r.plan) use(r.plan)
  set({ ...s, name, me: r.me, v: r.v, over: undefined }); void beat(); return null
}
/** Asks for the certificate. Gives back what is wrong, or null. */
export async function claim(name: string, email: string, phone: string): Promise<string | null> {
  const s = seat.peek(); if (!s?.me) return 'gone'
  await beat() // the class must know about the last tick
  const r = await ask('claim', { id: s.id, me: s.me, name, email, phone }), now = seat.peek(); if (!r.ok) return r.error
  if (now?.me === s.me) set({ ...now, cert: r.cert, asked: true }); return null
}
export const leave = () => { help.value = false; set(null) }

let place = '', since = Date.now(), busy = false, again = false
async function beat() {
  const s = seat.peek(); if (!s?.me || s.over) return
  if (busy) { again = true; return }
  busy = true
  const l = lesson.peek(), a = at.peek()
  const r = await ask('beat', { id: s.id, me: s.me, v: s.v, name: s.name, lesson: l?.id ?? null, step: l && a ? Math.min(a.step + 1, l.steps.length) : 0, of: l?.steps.length ?? 0, stay: Math.round((Date.now() - since) / 1000), done: doneIds.peek(), help: help.peek() })
  busy = false
  if (seat.peek()?.me !== s.me) return
  if (r.ok) { if (r.plan) use(r.plan); const x = seat.peek()!; if (r.v !== x.v || (r.cert && r.cert !== x.cert)) set({ ...x, v: r.v, cert: r.cert ?? x.cert }) }
  else if (r.error === 'gone' || r.error === 'removed') { help.value = false; set({ ...seat.peek()!, over: r.error }) }
  if (again) { again = false; void beat() }
}
/** Tells the class at once when something changes, and now and then so that the organiser sees who is still there */
export function watchClass(): () => void {
  let timer = 0
  const stop = effect(() => {
    const now = `${lesson.value?.id} ${at.value?.step}`; void doneIds.value; void help.value; if (!seat.value?.me) return
    if (now !== place) { place = now; since = Date.now() }
    clearTimeout(timer); timer = window.setTimeout(beat, 1200)
  }), every = setInterval(beat, EVERY)
  return () => { stop(); clearTimeout(timer); clearInterval(every) }
}
