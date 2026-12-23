import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Told } from '../../src/compiler/queue'
import type { CodeProblem, CompileResult } from '../../src/compiler/types'

let answer: CompileResult, told: Told[] = [], wait: Promise<void> | null = null, asked: string[] = []
vi.mock('../../src/compiler/client', () => ({ compile: async (_code: string, board: string, onStep: (s: Told) => void) => { asked.push(board); told.forEach(onStep); await wait; return answer }, preloadCompiler: () => {} }))
vi.mock('../../src/sim/client', () => ({ sim: { run: () => {}, stop: () => {}, speed: () => {}, restart: () => {} } }))
const { startRun, started, stopRun } = await import('../../src/app/actions'), { problems, project, run } = await import('../../src/app/store'), { making } = await import('../../src/app/making'), { watchCode, runNote } = await import('../../src/app/actions'), { setCode } = await import('../../src/app/store')

const { codeBridge } = await import('../../src/app/bridge')
const problem = (soft?: boolean): CodeProblem => ({ line: 3, title: 'Line 3 looks odd.', help: '', raw: '', soft }), program = { bytes: new Uint8Array(), lines: [], flashUsed: 0, ramUsed: 0 }
describe('Run', () => {
  beforeEach(() => { stopRun(); problems.value = []; told = []; wait = null; asked = [] })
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
  it('shows every real step, then starts, all within about a second', async () => {
    told = ['check', 'build', 'join']; answer = { ok: true, program }; const seen: string[] = [], stop = making.subscribe(m => { if (m) seen.push(m.stage) }), t = performance.now()
    await startRun(); stop(); expect(seen).toEqual(['wait', 'check', 'build', 'join', 'start']); expect(performance.now() - t).toBeLessThan(3000); expect(making.value).toBeNull(); expect(run.value).toBe('running')
  })
  it('ends on the step with the mistake, and names the first line', async () => {
    told = ['check', 'build']; answer = { ok: false, problems: [{ ...problem(), line: 9 }, problem()] }; await startRun()
    expect(making.value).toEqual({ stage: 'build', wrong: { line: 3, text: 'Found 2 mistakes. The first is on line 3' } }); stopRun(); expect(making.value).toBeNull()
  })
  it('Stop during the steps means nothing starts later', async () => {
    told = ['check', 'build', 'join']; answer = { ok: true, program }; const going = startRun(); await new Promise(r => setTimeout(r, 50)); expect(making.value?.stage).toBe('check')
    stopRun(); await going; expect(run.value).toBe('stopped'); expect(making.value).toBeNull()
  })
  it('a second Run takes the place of the first', async () => {
    told = ['check']; answer = { ok: true, program }; const runs = started.value?.n ?? 0; await Promise.all([startRun(), startRun()]); expect(run.value).toBe('running'); expect(started.value!.n).toBe(runs + 1)
  })
  it('new code stops the steps', async () => {
    const stop = watchCode(); told = ['check']; answer = { ok: true, program }; const going = startRun(); setCode('void setup() {}'); await going; stop(); expect(run.value).toBe('stopped'); expect(making.value).toBeNull()
  })
  it('leaves the messages to the code box when it is there, and clears them when it is not', () => {
    const stop = watchCode(); problems.value = [problem()]; codeBridge.value = { find: () => null, reveal: () => {} }
    setCode('int a;'); expect(problems.value).toHaveLength(1); codeBridge.value = null; setCode('int b;'); expect(problems.value).toEqual([]); stop()
  })
  it('trouble with the compiler itself is not called a mistake in the code', async () => {
    answer = { ok: false, problems: [{ ...problem(), ours: true }] }; await startRun(); expect(problems.value).toEqual([]); expect(making.value).toBeNull(); expect(runNote.value).toBeTruthy()
  })
  it('compiles for the board on the table, and again if it is changed meanwhile', async () => {
    let go = () => {}; wait = new Promise(r => { go = r }); answer = { ok: true, program }; const going = startRun(), on = (type: string) => { project.value = { ...project.value, parts: [{ id: 'b', type, at: [0, 0] }] } }
    on('esp32'); go(); await going; expect(asked).toEqual(['uno', 'esp32']); expect(run.value).toBe('running')
  })
})
