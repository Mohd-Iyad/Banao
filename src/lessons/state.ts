import { computed, signal } from '@preact/signals'
import { lessonId } from '../app/store'
import type { Point } from './types'
import type { Lesson } from './types'
import type { Plan } from '../share/link'
import { type LessonState, secret } from './engine'

export const lessons = signal<Lesson[]>([])
/** Ids of finished lessons and challenges, in this tab only */
export const doneIds = signal<string[]>([])
/** The lessons an organiser chose, when the page was opened with their link. Lasts for this tab, like the ticks. */
export const plan = signal<Plan | null>(null)
export const lesson = computed(() => lessons.value.find(l => l.id === lessonId.value) ?? null)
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
const byIds = (ids: string[]) => ids.map(id => lessons.value.find(l => l.id === id)).filter(l => !!l)
export const planned = computed(() => plan.value ? byIds(plan.value.ids) : [])
const isDone = (of: Lesson[]) => of.length > 0 && of.every(l => doneIds.value.includes(l.id))
/** What a certificate can be given for: the organiser's whole workshop, or the nine first lessons */
export const earned = computed<{ title: string; lessons: Lesson[] } | null>(() => {
  if (isDone(planned.value)) return { title: plan.value!.title, lessons: planned.value }
  const first = lessons.value.filter(l => group(l) === 'lessons'); return !plan.value && isDone(first) ? { title: '', lessons: first } : null
})
/** What comes after this lesson: the next open one behind it, before going back to any that was left out */
export function follows(l: Lesson): Lesson | null {
  if (planned.value.some(p => p.id === l.id)) return nextLesson.value
  const mates = lessons.value.filter(x => group(x) === group(l)).sort((a, b) => a.n - b.n)
  return mates.slice(mates.indexOf(l) + 1).find(x => !doneIds.value.includes(x.id)) ?? nextLesson.value
}
/** The first lesson that is not finished yet. The organiser's lessons come first. */
export const nextLesson = computed(() => {
  const mine = planned.value.find(l => !doneIds.value.includes(l.id)); if (mine) return mine
  const open = (g: Group) => lessons.value.filter(l => group(l) === g).sort((a, b) => a.n - b.n).find(l => !doneIds.value.includes(l.id))
  return open('lessons') ?? open('challenges') ?? open('motors') ?? open('screens') ?? open('engineer') ?? null
})
