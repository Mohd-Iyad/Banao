import { computed, signal } from '@preact/signals'
import { lessonId } from '../app/store'
import type { Point } from './types'
import type { Lesson } from './types'
import type { Plan } from '../share/link'
import { type LessonState, secret } from './engine'
import { isOwn } from '../share/own'
import { ownLesson } from './own'

export const lessons = signal<Lesson[]>([])
/** Ids of finished lessons and challenges, in this tab only */
export const doneIds = signal<string[]>([])
/** The lessons an organiser chose, when the page was opened with their link. Lasts for this tab, like the ticks. */
export const plan = signal<Plan | null>(null)
/** The student works for an organiser: every step has to be done by hand */
export const strict = computed(() => planned.value.length > 0)
/** An organiser's lessons have their own numbers, so "as in lesson 4" becomes the name of that lesson */
const NUMBERED = /\blesson (\d+)\b/g
function renamed(l: Lesson): Lesson {
  const text = JSON.stringify(l.steps); if (text.search(NUMBERED) < 0) return l
  return { ...l, steps: JSON.parse(text.replace(NUMBERED, (all, n) => { const x = lessons.value.find(o => o.kind === 'lesson' && o.n === Number(n)); return x ? `the lesson \\"${x.title}\\"` : all })) }
}
/** A lesson of Banao, or a circuit of the teacher in the class or workshop of this tab */
export function lessonOf(id: string | null): Lesson | null {
  const c = plan.value?.own?.find(c => c.id === id); return lessons.value.find(l => l.id === id) ?? (c ? ownLesson(c) : null)
}
/** The lesson as it was when it was opened. A teacher can change or take away an own circuit while somebody is working on it. */
export const opened = signal<Lesson | null>(null)
export const lesson = computed(() => { const o = opened.value; if (o && o.id === lessonId.value && isOwn(o.id)) return o; const l = lessons.value.find(l => l.id === lessonId.value) ?? null; return l && strict.value ? renamed(l) : l })
/** "Lesson 2 of 3". In a workshop only the organiser's lessons count. */
export function place(l: Lesson): { n: number; of: number; ticks: number } {
  const mine = planned.value.some(p => p.id === l.id) ? planned.value : lessons.value.filter(x => group(x) === group(l)).sort((a, b) => a.n - b.n)
  return { n: mine.findIndex(x => x.id === l.id) + 1, of: mine.length, ticks: mine.filter(x => doneIds.value.includes(x.id)).length }
}
/** "Lesson 3: Turn a knob". An organiser's lessons have their own numbers. */
export const nameOf = (l: Lesson) => strict.value ? `Lesson ${place(l).n}: ${l.title}` : l.kind === 'lesson' ? `Lesson ${l.n}: ${l.title}` : `Challenge: ${l.title}`
export const at = signal<LessonState | null>(null)
/** A fault is being looked for, and the page keeps quiet about it */
export const unseen = computed(() => !!lesson.value && !!at.value && secret(lesson.value, at.value))
/** What "Reset code" in the code panel brings back. Null outside lessons. */
export const lessonCode = signal<string | null>(null)
/** Something the page should point at instead of the lesson's own target, such as a problem someone clicked */
export const pointed = signal<Point | null>(null)
/** A hidden check of the student's answer is going on */
export const checking = signal(false)

export type Group = 'lessons' | 'challenges' | 'motors' | 'screens' | 'engineer'
export const group = (l: Lesson): Group => l.kind === 'challenge' ? 'challenges' : l.n <= 9 ? 'lessons' : l.n <= 14 ? 'motors' : l.n <= 18 ? 'screens' : 'engineer'
export const GROUP_NAMES: Record<Group, string> = { lessons: 'Lesson', challenges: 'Challenge', motors: 'Motors and power', screens: 'Screens, sensors and Wi-Fi', engineer: 'Think like an engineer' }
const byIds = (ids: string[]) => ids.map(lessonOf).filter(l => !!l)
export const planned = computed(() => plan.value ? byIds(plan.value.ids) : [])
const isDone = (of: Lesson[]) => of.length > 0 && of.every(l => doneIds.value.includes(l.id))
/** Every lesson of the organiser's workshop has a tick. Only an organiser gives certificates. */
export const earned = computed(() => isDone(planned.value) && planned.value.length === plan.value!.ids.length)
/** What comes after this lesson: the next open one behind it, before going back to any that was left out */
export function follows(l: Lesson): Lesson | null {
  if (planned.value.length) { const i = planned.value.findIndex(p => p.id === l.id); return planned.value.slice(i + 1).find(x => !doneIds.value.includes(x.id)) ?? nextLesson.value }
  const mates = lessons.value.filter(x => group(x) === group(l)).sort((a, b) => a.n - b.n)
  return mates.slice(mates.findIndex(x => x.id === l.id) + 1).find(x => !doneIds.value.includes(x.id)) ?? nextLesson.value
}
/** The first lesson that is not finished yet. In a workshop only the organiser's lessons count, and after the last one there is none. */
export const nextLesson = computed(() => {
  if (planned.value.length) return planned.value.find(l => !doneIds.value.includes(l.id)) ?? null
  const open = (g: Group) => lessons.value.filter(l => group(l) === g).sort((a, b) => a.n - b.n).find(l => !doneIds.value.includes(l.id))
  return open('lessons') ?? open('challenges') ?? open('motors') ?? open('screens') ?? open('engineer') ?? null
})
