import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Fault } from '../../src/sim/protocol'

let cancelled = 0
let answer: (r: { ok: true } | { ok: false; message: string }) => void = () => {}
const program = { bytes: new Uint8Array(), lines: [], flashUsed: 0, ramUsed: 0 }
vi.mock('../../src/compiler/client', () => ({ compile: async () => ({ ok: true, program }), preloadCompiler: () => {} }))
vi.mock('../../src/sim/client', async () => { const s = await import('../../src/app/store'); return { sim: { run: () => { s.run.value = 'running' }, stop: () => {}, speed: () => {}, restart: () => {}, check: () => new Promise(done => { answer = done }), cancelCheck: () => { cancelled++ } } } })
const C = await import('../../src/lessons/controller'), S = await import('../../src/lessons/state'), A = await import('../../src/app/actions'), store = await import('../../src/app/store'), { LESSONS } = await import('../../src/lessons/data')
S.lessons.value = LESSONS; C.watchLessons()
const go = (kind: string) => { C.openLesson('first-light'); while (C.step.value!.kind !== kind) C.skip() }, settle = () => new Promise(r => setTimeout(r))
const fault = (id: string, level: Fault['level']) => ({ id, kind: 'x', level, at: {}, symptom: id, explain: '' }) as unknown as Fault
afterEach(() => { C.closeLesson(); store.faults.value = [] })

describe('testing the answer', () => {
  it('passes the step when the hidden check passes', async () => {
    go('fix'); await A.startRun(); expect(S.checking.value).toBe(true)
    answer({ ok: true }); await settle(); expect(S.checking.value).toBe(false); expect(S.at.value!.ok).toBe(true)
  })
  it('is cancelled by Stop', async () => {
    go('fix'); await A.startRun(); cancelled = 0; A.stopRun(); expect(S.checking.value).toBe(false); expect(cancelled).toBe(1)
    answer({ ok: true }); await settle(); expect(S.at.value!.ok).toBe(false)
  })
  it('is cancelled by leaving the step', async () => {
    go('change'); await A.startRun(); expect(S.checking.value).toBe(true)
    C.skip(); expect(S.checking.value).toBe(false); const now = S.at.value
    answer({ ok: true }); await settle(); expect(S.at.value).toBe(now)
  })
})
describe('skipping', () => {
  it('leaves the code that the next step talks about', () => {
    C.openLesson('lucky-button'); while (C.step.value!.kind !== 'challenge') C.skip()
    expect(store.project.value.code[0].text).toContain('int luck = random(2);')
  })
})
describe('problems in a circuit that is not finished', () => {
  it('shows only damage until the Build step is over', () => {
    for (const kind of ['predict', 'build']) { go(kind); store.faults.value = [fault('loose', 'warn'), fault('burned', 'part')]; expect(store.faults.value.map(f => f.id)).toEqual(['burned']) }
    go('run'); store.faults.value = [fault('loose', 'warn')]; expect(store.faults.value).toHaveLength(1)
  })
})
