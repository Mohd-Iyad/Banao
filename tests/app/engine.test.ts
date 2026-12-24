import { describe, expect, it } from 'vitest'
import * as E from '../../src/lessons/engine'
import { CODE, FAKE } from './fake'

const at = (step: number, o: Partial<E.LessonState> = {}): E.LessonState => ({ ...E.begin(FAKE), step, reached: step, ...o })
const live: E.Live = { running: false, changed: false, done: [], problem: null }

describe('moving through a lesson', () => {
  it('starts at the first step with nothing passed', () => {
    const s = E.begin(FAKE); expect(s.step).toBe(0); expect(s.passed.some(Boolean)).toBe(false)
  })
  it('keeps the guess, passes the prediction and moves on', () => {
    const s = E.next(FAKE, E.pick(FAKE, E.begin(FAKE), 1)); expect(s).toMatchObject({ step: 1, guess: 1, reached: 1 }); expect(s.passed[0]).toBe(true)
  })
  it('only goes to steps that were reached', () => {
    const s = at(3); expect(E.goTo(s, 1).step).toBe(1); expect(E.goTo(s, 5).step).toBe(3); expect(E.goTo(E.goTo(s, 1), 3).step).toBe(3)
  })
  it('skipping moves on without a tick', () => {
    const s = E.skip(at(3)); expect(s.step).toBe(4); expect(s.passed[3]).toBe(false)
  })
  it('skipping the last step ends the lesson, but it is not finished', () => {
    const s = E.skip(at(7)); expect(s.ended).toBe(true); expect(E.finished(FAKE, s)).toBe(false)
  })
  it('a tick needs every step, not only the last one', () => {
    expect(E.finished(FAKE, E.pass(FAKE, at(7)))).toBe(false)
    const most = FAKE.steps.map((_, i) => i !== 7); expect(E.finished(FAKE, E.pass(FAKE, at(7, { passed: most })))).toBe(true)
    expect(E.finished(FAKE, E.pass(FAKE, at(7, { passed: most.map((p, i) => p && i !== 2) })))).toBe(false)
  })
})

describe('questions, parts, edits and hints', () => {
  it('a wrong quiz answer can be tried again', () => {
    let s = E.morePart(FAKE, E.morePart(FAKE, at(4), 1), 1); expect(s.part).toBe(2)
    s = E.pick(FAKE, s, 1); expect(s).toMatchObject({ picked: 1, ok: false })
    s = E.pick(FAKE, s, 0); expect(s.ok).toBe(true); expect(s.passed[4]).toBe(true)
  })
  it('parts stay inside the list', () => { expect(E.morePart(FAKE, at(4), -1).part).toBe(0); expect(E.morePart(FAKE, at(4, { part: 2 }), 1).part).toBe(2) })
  it('goes through the edits one by one', () => {
    let s = E.judged(FAKE, at(6), { ok: false, message: 'Still slow.' }); expect(s).toMatchObject({ ok: false, no: 'Still slow.', edit: 0 })
    s = E.judged(FAKE, s, { ok: true }); expect(s).toMatchObject({ ok: true, no: null }); expect(s.passed[6]).toBe(false)
    s = E.next(FAKE, s); expect(s).toMatchObject({ step: 6, edit: 1, ok: false })
    s = E.next(FAKE, E.judged(FAKE, s, { ok: true })); expect(s.step).toBe(7); expect(s.passed[6]).toBe(true)
  })
  it('opens hints one by one, three at most', () => {
    let s = at(5); for (let i = 0; i < 5; i++) s = E.hint(s); expect(s.hints).toBe(3)
  })
  it('a pass sticks when a later run fails', () => { expect(E.judged(FAKE, E.pass(FAKE, at(7)), { ok: false, message: 'x' }).ok).toBe(true) })
})

describe('the code to go back to', () => {
  it('is the lesson code, or the last guided edit', () => {
    expect(E.lessonCodeAt(FAKE, at(2))).toBe(CODE); expect(E.lessonCodeAt(FAKE, at(6))).toBe(CODE)
    expect(E.lessonCodeAt(FAKE, at(6, { edit: 1 }))).toContain('200'); expect(E.lessonCodeAt(FAKE, at(7))).toBe(CODE)
  })
})

describe('what the page points at', () => {
  it('predict: names the things in the question', () => { expect(E.aim(FAKE, at(0), live)).toMatchObject({ marks: [{ say: 'LED' }], ring: 'choices' }) })
  it('build: both ends of the first wire that is missing', () => {
    expect(E.aim(FAKE, at(1), live).points.map(p => p.at)).toEqual([{ ref: 'uno:13' }, { ref: 'bb1:a5' }])
    expect(E.aim(FAKE, at(1), { ...live, done: [true, false] }).points[0].at).toEqual({ ref: 'uno:12' })
  })
  it('run: the button first, then the thing to watch', () => {
    expect(E.aim(FAKE, at(2), live).points[0]).toEqual({ at: { el: 'run' }, say: 'Click Run' })
    expect(E.aim(FAKE, at(2), { ...live, running: true }).points[0].at).toEqual({ part: 'led1' })
  })
  it('measure: rings the voltage as well', () => { expect(E.aim(FAKE, at(3), { ...live, running: true }).also).toEqual({ el: 'volts' }) })
  it('read: the lines being explained', () => { expect(E.aim(FAKE, at(4, { part: 1 }), live).points[0]).toMatchObject({ at: { to: 'delay' }, say: 'On, then wait' }) })
  it('fix and challenge: nothing until a hint is opened', () => {
    expect(E.aim(FAKE, at(5), live).points).toEqual([]); expect(E.aim(FAKE, at(7), live).points).toEqual([])
    expect(E.aim(FAKE, at(5, { hints: 1 }), live).points[0].at).toEqual({ wire: 'w2' })
  })
  it('after a change: Run', () => { for (const n of [5, 6, 7]) expect(E.aim(FAKE, at(n), { ...live, changed: true }).points[0].at).toEqual({ el: 'run' }) })
  it('a code mistake comes first', () => { expect(E.aim(FAKE, at(6), { ...live, problem: 'delay(200)' }).points[0]).toEqual({ at: { line: 'delay(200)' }, say: 'Look at this line' }) })
  it('when a step is passed: only the next button', () => { expect(E.aim(FAKE, at(2, { ok: true }), live)).toMatchObject({ points: [], ring: 'next' }) })
})
