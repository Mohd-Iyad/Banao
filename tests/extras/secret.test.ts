import { afterEach, expect, test, vi } from 'vitest'
import type { CodeProblem } from '../../src/compiler/types'
import type { Fault } from '../../src/sim/protocol'

// The page is not there in these tests, only its address
vi.hoisted(() => { Object.assign(globalThis, { document: { baseURI: 'http://localhost/', addEventListener() {} } }) })
const { faults, lessonId, problems, screen, searching, shownFaults, shownProblems } = await import('../../src/app/store')
const { hunt, watchHunt } = await import('../../src/extras/hunt'), { HIDDEN, inCode, summary, wiring } = await import('../../src/instruments/problems')
type Hunt = NonNullable<typeof hunt.value>

const fault = (level: Fault['level']): Fault => ({ id: level, kind: 'reversed', level, symptom: `A ${level}.`, explain: 'The cause.', at: { part: 'led1' } })
const wrong = (soft?: boolean): CodeProblem => ({ line: 1, title: 'Line 1.', help: '', raw: '', soft })
const game = (h: Partial<Hunt> = {}) => { hunt.value = { state: 'looking', took: null, ...h } as Hunt }
watchHunt()
afterEach(() => { hunt.value = null; faults.value = []; problems.value = []; lessonId.value = null })

test('while someone looks for the fault, no warning is shown, and the bar says the same with or without one', () => {
  screen.value = 'bench'; game(); expect(summary.value).toBe(HIDDEN)
  faults.value = [fault('warn')]; problems.value = [wrong(true)]
  expect([shownFaults.value, shownProblems.value, wiring.value, inCode.value]).toEqual([[], [], [], []]); expect(summary.value).toBe(HIDDEN)
  for (const state of ['checking', 'not yet'] as const) { game({ state }); expect(wiring.value).toEqual([]) }
})
test('danger and real code mistakes come from the person, so they still show', () => {
  screen.value = 'bench'; game(); faults.value = [fault('warn'), fault('part')]; problems.value = [wrong(true), wrong()]
  expect(shownFaults.value.map(f => f.level)).toEqual(['part']); expect(shownProblems.value).toEqual([wrong()]); expect(summary.value).toBe('1 code problem, 1 wiring problem')
})
test('everything shows again when it is found, answered or stopped, and in a lesson', () => {
  screen.value = 'bench'; faults.value = [fault('warn')]
  for (const state of ['found', 'answer'] as const) { game(); expect(shownFaults.value).toEqual([]); game({ state, took: 9 }); expect(shownFaults.value).toHaveLength(1) }
  game(); hunt.value = null; expect(searching.value).toBe(false); expect(shownFaults.value).toHaveLength(1)
  game(); screen.value = 'lesson'; expect(searching.value).toBe(false)
})
