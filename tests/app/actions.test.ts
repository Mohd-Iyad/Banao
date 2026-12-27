import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Told } from '../../src/compiler/queue'
import type { ForChip } from '../../src/compiler/realChip'
import type { ChipFiles, CodeProblem, CompileResult } from '../../src/compiler/types'

let answer: CompileResult, told: Told[] = [], wait: Promise<void> | null = null, asked: string[] = [], wrong = ''
vi.mock('../../src/compiler/client', () => ({ compile: async (_code: string, board: string, onStep: (s: Told) => void) => { asked.push(board); told.forEach(onStep); await wait; return wrong && _code.includes(wrong) ? { ok: false, problems: [problem()] } : answer }, preloadCompiler: () => {} }))
let real: ForChip, built: string[] = [], boards: string[] = [], hold: Promise<void> | null = null; const ran: unknown[][] = []
vi.mock('../../src/compiler/realChip', () => ({ runsOnChip: (code: string) => !code.includes('SdFat.h'), forChip: async (code: string, board: string) => { built.push(code); boards.push(board); await hold; return real } }))
vi.mock('../../src/sim/client', () => ({ sim: { run: (...a: unknown[]) => { ran.push(a) }, stop: () => {}, speed: () => {}, restart: () => {} } }))
const { maybeReal, startRun, started, stopRun } = await import('../../src/app/actions'), { problems, project, run } = await import('../../src/app/store'), { making } = await import('../../src/app/making'), { watchCode, runNote } = await import('../../src/app/actions'), { setCode } = await import('../../src/app/store')

const { chipNote, setOnChip } = await import('../../src/app/chip')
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

describe('Run on the simulated ESP32 or ESP8266', () => {
  const app = { bytes: new Uint8Array([1]), map: { loop: 0, calls: [], lines: [] } }, chip = {} as ChipFiles, on = (type: string) => { project.value = { ...project.value, parts: [{ id: 'b', type, at: [0, 0] }] } }
  beforeEach(() => { stopRun(); told = []; wait = hold = null; built = []; boards = []; ran.length = 0; answer = { ok: true, program }; real = { app, chip }; on('esp32'); setCode('void loop() {}'); setOnChip(true) })
  afterAll(() => setOnChip(false))
  it('gives the program of the real board to the simulation', async () => {
    const seen: string[] = [], stop = making.subscribe(m => { if (m) seen.push(m.stage) }); await startRun(); stop()
    expect(seen).toEqual(['wait', 'chip', 'start']); expect(ran[0].slice(1)).toEqual([{ ...program, app }, chip]); expect(chipNote.value).toBeNull()
  })
  it('builds for the board on the table', async () => { on('esp8266'); await startRun(); on('esp32'); await startRun(); expect(boards).toEqual(['esp8266', 'esp32']); real = { failed: 'other' }; on('esp8266'); await startRun(); expect(chipNote.value).toMatch(/^The simulated ESP8266 did not arrive/) })
  it('gives the real compiler the last word when the stand-in chip may only know too little', async () => {
    const limit = { ...problem(), raw: "error: 'BLEDevice' was not declared in this scope" }; answer = { ok: false, problems: [limit] }; await startRun(); expect(run.value).toBe('running'); expect(problems.value).toEqual([]); expect(built).toHaveLength(1); expect((ran[0][1] as { app: unknown }).app).toBe(app)
    real = { problems: [problem()] }; await startRun(); expect(run.value).toBe('stopped'); expect(problems.value).toEqual([problem()])
    real = { failed: 'other' }; await startRun(); expect(run.value).toBe('stopped'); expect(problems.value).toEqual([limit]); expect(chipNote.value).toBeNull()
    built = []; answer = { ok: false, problems: [{ ...problem(), raw: "error: expected ';' before '}' token" }] }; await startRun(); expect(built).toEqual([]); setOnChip(false); answer = { ok: false, problems: [limit] }; await startRun(); expect(built).toEqual([])
  })
  it('is only for an ESP board, and only when the student wants it', async () => {
    on('uno'); await startRun(); on('esp32'); setOnChip(false); await startRun(); expect(built).toEqual([]); expect(ran.map(r => r[2])).toEqual([undefined, undefined])
  })
  it('shows a mistake that only the real compiler finds', async () => {
    real = { problems: [problem()] }; await startRun(); expect(run.value).toBe('stopped'); expect(problems.value).toEqual([problem()]); expect(making.value?.wrong?.line).toBe(3); expect(ran).toEqual([])
  })
  it.each<[string, ForChip, RegExp]>([['no internet', { failed: 'other' }, /internet/], ['too little memory', { failed: 'memory' }, /memory/], ['a library that is missing', { without: 'Odd.h' }, /Odd\.h/]])('with %s the stand-in chip runs it, and a note says why', async (_, r, why) => {
    real = r; await startRun(); expect(run.value).toBe('running'); expect(ran[0].slice(1)).toEqual([program, undefined]); expect(chipNote.value).toMatch(why)
    real = { app, chip }; await startRun(); expect(chipNote.value).toBeNull()
  })
  it('leaves other memory card libraries to the stand-in chip', async () => { setCode('#include <SdFat.h>'); await startRun(); expect(built).toEqual([]); expect(run.value).toBe('running'); expect(chipNote.value).toMatch(/memory card/) })
  it('Stop while it is being built means nothing starts later', async () => {
    let go = () => {}; hold = new Promise(r => { go = r }); real = { failed: 'other' }; const going = startRun(); await vi.waitFor(() => expect(built).toHaveLength(1)); stopRun(); go(); await going
    expect(run.value).toBe('stopped'); expect(ran).toEqual([]); expect(chipNote.value).toBeNull(); expect(making.value).toBeNull()
  })
})

describe('mistakes that may only be limits of the stand-in chip', () => {
  const of = (raw: string, more: Partial<CodeProblem> = {}): CodeProblem => ({ line: 1, title: '', help: '', raw, ...more })
  it.each([['fatal error: NimBLE.h: No such file or directory', true], ["error: 'class WiFiClass' has no member named 'foo'", true], ["error: expected ';' before 'x'", false], ['no pin 77', false]])('%s: %s', (raw, yes) => expect(maybeReal([of(raw)])).toBe(yes))
  it('echoes of a library that Banao does not have do not stop it', () => {
    const lib = of('Async TCP: lwip/ip6_addr.h: No such file or directory'), echo = of("error: expected primary-expression before ')' token"), word = { ...of("error: 'time_t' was not declared in this scope"), help: 'Did you mean size_t?' }
    expect(maybeReal([lib, echo, word])).toBe(true); expect(maybeReal([echo, word])).toBe(false); expect(maybeReal([lib, of("error: stray '@' in program")])).toBe(false); expect(maybeReal([{ ...lib, help: 'Did you mean Wire.h?' }, echo])).toBe(false)
  })
  it('one plain mistake is enough to stop', () => { const l = of("error: 'x' was not declared in this scope"); expect(maybeReal([l, of('error: stray \'@\' in program')])).toBe(false); expect(maybeReal([{ ...l, help: 'Did you mean y?' }])).toBe(false); expect(maybeReal([{ ...l, ours: true }])).toBe(false); expect(maybeReal([])).toBe(false) })
})

describe('two boards', async () => {
  const store = await import('../../src/app/store'), { board, code, forgetText, openProject, serialText, showBoard, undo } = store, { circuit } = await import('../sim/kit'), { codeOf } = await import('../../src/model/code')
  beforeEach(() => { stopRun(); told = []; wait = null; asked = []; wrong = ''; ran.length = 0; answer = { ok: true, program }; openProject({ ...circuit({ a: 'uno', b: 'nano' }, []), code: [{ name: 'sketch.ino', text: 'one' }, { name: 'b.ino', text: 'two', board: 'b' }] }) })
  it('Run builds the code of each for its own kind of board', async () => {
    await startRun(); expect(asked).toEqual(['uno', 'nano']); expect(run.value).toBe('running'); expect(Object.keys(ran.at(-1)![3] as object)).toEqual(['b'])
  })
  it('a mistake in the second one shows that code, and nothing runs', async () => {
    wrong = 'two'; await startRun(); expect([run.value, board.value, code.value, problems.value.length]).toEqual(['stopped', 'b', 'two', 1]); expect(ran).toHaveLength(0)
  })
  it('looking at another board does not stop the circuit, typing in it does', async () => {
    const off = watchCode(); await startRun(); showBoard('b'); expect(run.value).toBe('running'); setCode('three'); expect(run.value).toBe('stopped'); off()
    expect([codeOf(project.value, 'a'), codeOf(project.value, 'b')]).toEqual(['one', 'three'])
  })
  it('Undo goes to the board whose code comes back', () => { showBoard('b'); setCode('three'); showBoard('a'); undo(); expect([board.value, code.value]).toEqual(['b', 'two']) })
  it('keeps the serial text of each', () => { serialText.value = 'from a'; showBoard('b'); expect(serialText.value).toBe(''); serialText.value = 'from b'; showBoard('a'); expect(serialText.value).toBe('from a'); showBoard('b'); expect(serialText.value).toBe('from b'); forgetText(); showBoard('a'); expect(serialText.value).toBe('') })
})
