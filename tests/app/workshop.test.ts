import { beforeEach, describe, expect, it } from 'vitest'
import { lessonId } from '../../src/app/store'
import { LESSONS } from '../../src/lessons/data'
import { doneIds, earned, follows, lesson, lessons, nextLesson, place, plan, strict } from '../../src/lessons/state'

const of = (id: string) => LESSONS.find(l => l.id === id)!, choose = (...ids: string[]) => { plan.value = { title: 'Robotics day', ids, when: '', where: '' } }
beforeEach(() => { lessons.value = LESSONS; doneIds.value = []; plan.value = null; lessonId.value = null })

describe('a workshop from an organiser', () => {
  it('counts only the chosen lessons, in their order', () => {
    choose('push-button', 'lucky-button'); expect(strict.value).toBe(true)
    expect(place(of('push-button'))).toEqual({ n: 1, of: 2, ticks: 0 }); expect(place(of('lucky-button'))).toMatchObject({ n: 2, of: 2 })
    plan.value = null; expect(place(of('push-button'))).toMatchObject({ n: 2, of: 9 })
  })
  it('never leads to a lesson that was not chosen', () => {
    choose('first-light', 'push-button'); doneIds.value = ['first-light']; expect(follows(of('first-light'))?.id).toBe('push-button')
    doneIds.value = ['first-light', 'push-button']; expect(follows(of('push-button'))).toBe(null); expect(nextLesson.value).toBe(null); expect(earned.value).toBe(true)
  })
  it('goes back to one that was left out', () => { choose('first-light', 'push-button'); doneIds.value = ['push-button']; expect(earned.value).toBe(false); expect(follows(of('push-button'))?.id).toBe('first-light') })
  it('names other lessons by their title, because the numbers differ', () => {
    const numbered = /\blesson \d+\b/, some = LESSONS.filter(l => numbered.test(JSON.stringify(l.steps))); expect(some.length).toBeGreaterThan(3)
    for (const l of some) { choose(l.id); lessonId.value = l.id; expect(JSON.stringify(lesson.value!.steps)).not.toMatch(numbered); expect(lesson.value!.steps).toHaveLength(l.steps.length); plan.value = null; expect(lesson.value).toBe(l) }
  })
})
