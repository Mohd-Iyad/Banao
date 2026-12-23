import { computed, signal } from '@preact/signals'
import { lessonId } from '../app/store'
import type { Point } from './types'
import type { Lesson } from './types'
import type { LessonState } from './engine'

export const lessons = signal<Lesson[]>([])
/** Ids of finished lessons and challenges, in this tab only */
export const doneIds = signal<string[]>([])
export const lesson = computed(() => lessons.value.find(l => l.id === lessonId.value) ?? null)
export const at = signal<LessonState | null>(null)
/** What "Reset code" in the code panel brings back. Null outside lessons. */
export const lessonCode = signal<string | null>(null)
/** Something the page should point at instead of the lesson's own target, such as a problem someone clicked */
export const pointed = signal<Point | null>(null)
/** A hidden check of the student's answer is going on */
export const checking = signal(false)

export const group = (l: Lesson): 'lessons' | 'challenges' | 'motors' => l.kind === 'challenge' ? 'challenges' : l.n <= 9 ? 'lessons' : 'motors'
/** The first lesson that is not finished yet */
export const nextLesson = computed(() => {
  const open = (g: ReturnType<typeof group>) => lessons.value.filter(l => group(l) === g).sort((a, b) => a.n - b.n).find(l => !doneIds.value.includes(l.id))
  return open('lessons') ?? open('challenges') ?? open('motors') ?? null
})
