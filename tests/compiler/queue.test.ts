import { statSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FILES, TOTAL, type FromWorker, type ToWorker } from '../../src/compiler/files'
import { normalizeCode, programKey } from '../../src/compiler/key'
import { createCompiler, type Port } from '../../src/compiler/queue'
import { pack, unpack } from '../../src/compiler/ready'
import type { CompilerState, Program } from '../../src/compiler/types'

const program = (n: number): Program => ({ bytes: Uint8Array.of(n), lines: [[0, 0]], flashUsed: 1, ramUsed: 0 })
class Fake implements Port {
  onmessage: Port['onmessage'] = null; onerror: Port['onerror'] = null; sent: ToWorker[] = []; dead = false
  postMessage(m: ToWorker) { this.sent.push(m) }
  terminate() { this.dead = true }
  say(m: FromWorker) { this.onmessage?.({ data: m } as MessageEvent<FromWorker>) }
  answer(n: number) { const m = this.sent.at(-1) as { id: number }; this.say({ id: m.id, result: { ok: true, program: program(n) } }) }
  codes() { return this.sent.flatMap(m => 'code' in m ? [m.code] : []) }
}
let ports: Fake[], states: CompilerState[], ready: Record<string, Program>
const make = () => createCompiler({ spawn: () => { const p = new Fake(); ports.push(p); return p }, base: 'http://x/', readyMade: async (c, board) => board === 'uno' ? ready[c] ?? null : null, state: s => states.push(s), hang: 20_000, stall: 60_000 })
const settle = () => vi.advanceTimersByTimeAsync(1)
beforeEach(() => { ports = []; states = []; ready = {}; vi.useFakeTimers(); return () => vi.useRealTimers() })

describe('compile queue', () => {
  it('waits for the download, shows progress, then runs', async () => {
    const c = make(), r = c.compile('a'); await settle()
    expect(ports[0].codes()).toEqual([]); ports[0].say({ loaded: 5 }); expect(states.at(-1)).toEqual({ phase: 'loading', loaded: 5, total: TOTAL })
    ports[0].say({ ready: true }); await settle(); expect(ports[0].codes()).toEqual(['a'])
    ports[0].answer(1); expect(await r).toMatchObject({ ok: true })
  })
  it('sends the board along, and never uses an Uno program for another board', async () => {
    ready.a = program(7); const c = make(), r = c.compile('a', 'esp32'); await settle(); ports[0].say({ ready: true }); await settle()
    expect(ports[0].sent.at(-1)).toMatchObject({ code: 'a', board: 'esp32' }); ports[0].answer(1); expect(await r).toEqual({ ok: true, program: program(1) })
  })
  it('sends added libraries along, and then uses no program made before', async () => {
    ready.a = program(7); const c = make(), libs = [{ name: 'L', version: '', files: { 'L.h': '' } }], r = c.compile('a', 'uno', undefined, libs); await settle(); ports[0].say({ ready: true }); await settle()
    expect(ports[0].sent.at(-1)).toMatchObject({ code: 'a', libs }); ports[0].answer(1); expect(await r).toEqual({ ok: true, program: program(1) })
  })
  it('tells the real steps to those who asked for this code only', async () => {
    const c = make(), mine: string[] = [], other: string[] = []; c.preload(); ports[0].say({ ready: true })
    const a = c.compile('a', 'uno', s => other.push(s)); await settle(); const old = ports[0].sent.at(-1) as { id: number }
    const b = c.compile('b', 'uno', s => mine.push(s)); ports[0].say({ id: old.id, step: 'check' }); expect(mine).toEqual([]); expect(other).toEqual(['check'])
    ports[0].answer(1); await settle(); const now = ports[0].sent.at(-1) as { id: number }
    for (const step of ['check', 'build', 'join'] as const) ports[0].say({ id: now.id, step }); ports[0].say({ id: old.id, step: 'join' })
    ports[0].answer(2); await a; await b; expect(mine).toEqual(['check', 'build', 'join']); expect(other).toEqual(['check'])
  })
  it('says so when the program was made ahead of time', async () => {
    ready.a = program(7); const told: string[] = []; await make().compile('a', 'uno', s => told.push(s)); expect(told).toEqual(['made'])
  })
  it('uses a ready-made program before the compiler arrives', async () => {
    ready.a = program(7); const c = make(); c.preload(); expect(await c.compile('a')).toEqual({ ok: true, program: program(7) }); expect(ports[0].codes()).toEqual([])
  })
  it('newer code takes over while waiting, even when it is ready-made', async () => {
    ready.b = program(8); const c = make(), a = c.compile('a'); await settle(); const b = c.compile('b')
    expect(await b).toEqual({ ok: true, program: program(8) }); expect(await a).toEqual(await b)
  })
  it('only the newest of many waiting codes is compiled', async () => {
    const c = make(); c.preload(); ports[0].say({ ready: true })
    const all = ['a', 'b', 'c', 'd'].map(x => c.compile(x)); await settle(); expect(ports[0].codes()).toEqual(['a'])
    ports[0].answer(1); await settle(); expect(ports[0].codes()).toEqual(['a', 'd']); ports[0].answer(4)
    for (const r of await Promise.all(all)) expect(r).toEqual({ ok: true, program: program(4) })
  })
  it('a failed download gives a plain message and can be retried', async () => {
    const c = make(), a = c.compile('a'); await settle(); ports[0].say({ failed: 'cc1plus.wasm: 500' })
    expect(await a).toMatchObject({ ok: false, problems: [{ help: expect.stringContaining('internet') }] }); expect(states.at(-1)!.phase).toBe('failed'); expect(ports[0].dead).toBe(true)
    const b = c.compile('a'); await settle(); ports[1].say({ ready: true }); await settle(); ports[1].answer(1); expect(await b).toMatchObject({ ok: true })
  })
  it('gives up when the download stops moving', async () => {
    const c = make(); c.preload(); await vi.advanceTimersByTimeAsync(59_000); ports[0].say({ loaded: 9 }); await vi.advanceTimersByTimeAsync(59_000); expect(states.at(-1)!.phase).toBe('loading')
    await vi.advanceTimersByTimeAsync(2_000); expect(states.at(-1)!.phase).toBe('failed')
  })
  it('restarts after a hang or a crash, and then works again', async () => {
    const c = make(); c.preload(); ports[0].say({ ready: true }); const a = c.compile('a'); await vi.advanceTimersByTimeAsync(20_100)
    expect(await a).toMatchObject({ ok: false, problems: [{ title: expect.stringContaining('too long') }] }); expect(ports[0].dead).toBe(true)
    ports[1].say({ ready: true }); const b = c.compile('b'); await settle(); ports[1].say({ id: (ports[1].sent.at(-1) as { id: number }).id, crashed: 'boom' })
    expect(await b).toMatchObject({ ok: false, problems: [{ raw: 'boom' }] })
    ports[2].say({ ready: true }); const d = c.compile('d'); await settle(); ports[2].answer(3); expect(await d).toMatchObject({ ok: true })
    await vi.advanceTimersByTimeAsync(60_000); expect(ports.length).toBe(3)
  })
})
it('file sizes used for progress match the files', () => { for (const [f, n] of Object.entries(FILES)) expect(statSync(`public/compiler/v1/${f}`).size, f).toBe(n) })
it('program key ignores line endings and trailing spaces only', () => {
  expect(programKey('a;  \r\nb;\r\n\r\n')).toBe(programKey('a;\nb;')); expect(normalizeCode('\n a')).toBe('\n a')
  for (const other of ['a;\n\nb;', 'a; b;', 'A;\nb;', ' a;\nb;']) expect(programKey(other)).not.toBe(programKey('a;\nb;'))
  expect(programKey('x')).toMatch(/^[0-9a-f]{32}$/)
})
it('ready-made programs survive packing', () => { const p = { ...program(200), bytes: Uint8Array.from({ length: 300 }, (_, i) => i & 255) }; expect(unpack(JSON.parse(JSON.stringify(pack('x', p))))).toEqual(p) })
