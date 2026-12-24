// What an organiser needs to know about the chosen lessons: how long, in what order, and all the answers
import type { Lesson } from '../lessons/types'
import { cleanOwn, isOwn } from '../share/own'
import { type Plan, planLink, readHash } from '../share/link'

const roundTo5 = (n: number) => Math.max(5, Math.round(n / 5) * 5)
/** An estimate from the number of steps, for somebody who has never done this before */
export function minutes(l: Pick<Lesson, 'steps'>): number {
  return roundTo5(l.steps.reduce((n, s) => n + (s.kind === 'build' ? 1.5 * s.tasks.length : s.kind === 'read' ? s.parts.length : s.kind === 'change' ? 2.5 * s.edits.length : { predict: 1, run: 1, measure: 1.5, fix: 3, challenge: 5, task: 10 }[s.kind]), 0))
}
export const long = (m: number) => m < 60 ? `${m} minutes` : `${Math.floor(m / 60)} hour${m < 120 ? '' : 's'}${m % 60 ? ` ${m % 60} minutes` : ''}`

/** Ready-made choices, by the time there is */
export const SETS: { name: string; about: string; ids: string[] }[] = [
  { name: 'First hour', about: 'Never coded before', ids: ['first-light', 'push-button'] },
  { name: 'Half a day', about: 'Lights, buttons, sensors', ids: ['first-light', 'push-button', 'turn-a-knob', 'night-light', 'mix-colours', 'lucky-button'] },
  { name: 'Full day', about: 'All the first lessons', ids: ['first-light', 'push-button', 'turn-a-knob', 'night-light', 'mix-colours', 'temperature', 'distance-alarm', 'move-a-servo', 'room-monitor'] },
  { name: 'Robotics', about: 'Motors and distance', ids: ['first-light', 'distance-alarm', 'move-a-servo', 'motor-switch', 'flyback-diode', 'motor-speed'] },
  { name: 'Internet of things', about: 'Screens and Wi-Fi', ids: ['first-light', 'temperature', 'screen', 'motion-alarm', 'esp32', 'wifi'] },
]

export interface Slot { at: number; minutes: number; what: string; lesson?: Lesson }
const WELCOME = 10, BREAK = 10, END = 10, SIT = 90
/** Minutes from the start. A short break comes before people have been sitting for more than an hour and a half. */
export function schedule(lessons: Lesson[], plain?: boolean): Slot[] {
  const out: Slot[] = [{ at: 0, minutes: WELCOME, what: 'Welcome. Everybody opens the link.' }]; let at = WELCOME, sat = WELCOME
  for (const lesson of lessons) {
    const m = minutes(lesson)
    if (sat + m > SIT && sat > WELCOME) { out.push({ at, minutes: BREAK, what: 'Break' }); at += BREAK; sat = 0 }
    out.push({ at, minutes: m, what: lesson.title, lesson }); at += m; sat += m
  }
  out.push({ at, minutes: END, what: plain ? 'Show what you made.' : 'Show what you made. Give the certificates.' })
  return out
}
export const total = (s: Slot[]) => { const last = s.at(-1); return last ? last.at + last.minutes : 0 }

export const dateOf = (when: string) => when.split('T')[0]
export const timeOf = (when: string) => when.split('T')[1] ?? ''
/** "10:25", or "0:25" after the start when no start time is given */
export function clockAt(when: string, at: number): string {
  const [h, m] = (timeOf(when) || '0:00').split(':').map(Number), t = h * 60 + m + at
  return `${Math.floor(t / 60) % 24}:${String(t % 60).padStart(2, '0')}`
}
export function whenText(when: string): string {
  const [y, m, d] = dateOf(when).split('-').map(Number), day = y ? new Date(y, m - 1, d) : null
  return [day && !isNaN(+day) && day.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), timeOf(when)].filter(Boolean).join(', ')
}

/** Lines of `after` that are new or different, each with its line number */
export function newLines(before: string, after: string): { n: number; text: string }[] {
  const left = new Map<string, number>()
  for (const l of before.split('\n')) { const k = l.trim(); left.set(k, (left.get(k) ?? 0) + 1) }
  return after.split('\n').flatMap((text, i) => {
    const k = text.trim(), n = left.get(k) ?? 0; if (n) left.set(k, n - 1)
    return n || !k ? [] : [{ n: i + 1, text }]
  })
}

const KEY = 'banao.organiser', OWN = 'banao.organiser.own'
const EMPTY: Plan = { title: '', ids: [], when: '', where: '' }
/** The plan stays on the organiser's own computer, written like its link */
export function loadDraft(known: string[]): Plan {
  try { const r = readHash(localStorage.getItem(KEY) ?? '', known); if (r?.kind !== 'plan') return EMPTY
    const kept: unknown = JSON.parse(localStorage.getItem(OWN) ?? '[]'), all = Array.isArray(kept) ? kept.map(c => String(c?.id)) : [], own = cleanOwn(kept, all).filter(c => c.file)
    return { ...r.plan, ids: r.plan.ids.filter(i => !isOwn(i) || own.some(c => c.id === i)), ...(own.length && { own }) } } catch { return EMPTY }
}
export function saveDraft(p: Plan) { try { localStorage.setItem(KEY, planLink(p, '').slice(1)); if (p.own?.length) localStorage.setItem(OWN, JSON.stringify(p.own)); else localStorage.removeItem(OWN) } catch { /* storage is off or full: the plan lasts until the page closes */ } }
