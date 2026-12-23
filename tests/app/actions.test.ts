import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CodeProblem, CompileResult } from '../../src/compiler/types'

let answer: CompileResult
vi.mock('../../src/compiler/client', () => ({ compile: async () => answer, preloadCompiler: () => {} }))
vi.mock('../../src/sim/client', () => ({ sim: { run: () => {}, stop: () => {}, speed: () => {}, restart: () => {} } }))
const { startRun, stopRun } = await import('../../src/app/actions'), { problems, run } = await import('../../src/app/store')

const problem = (soft?: boolean): CodeProblem => ({ line: 3, title: 'Line 3 looks odd.', help: '', raw: '', soft }), program = { bytes: new Uint8Array(), lines: [], flashUsed: 0, ramUsed: 0 }
describe('Run', () => {
  beforeEach(() => { stopRun(); problems.value = [] })
  it('runs code that only has warnings, and keeps showing them', async () => {
    answer = { ok: true, program, warnings: [problem(true)] }; await startRun()
    expect(run.value).toBe('running'); expect(problems.value).toEqual([problem(true)])
  })
  it('clears old problems when the code is fine', async () => {
    problems.value = [problem()]; answer = { ok: true, program }; await startRun()
    expect(run.value).toBe('running'); expect(problems.value).toEqual([])
  })
  it('does not run code with mistakes', async () => {
    answer = { ok: false, problems: [problem()] }; await startRun()
    expect(run.value).toBe('stopped'); expect(problems.value).toHaveLength(1)
  })
})
