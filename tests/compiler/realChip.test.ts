// What Run needs for the simulated ESP32 and ESP8266: their files, and which programs it can take
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RealResult } from '../../src/compiler/real'

let answer: RealResult, asked = 0
vi.mock('../../src/compiler/real', () => ({ realCheck: async () => { asked++; return answer } }))
const { forChip, open8266, openChip, runsOnChip } = await import('../../src/compiler/realChip')
const EMPTY = [0, 0x61, 0x73, 0x6d, 1, 0, 0, 0], map = { loop: 1, calls: [], lines: [] }, app = { bytes: new Uint8Array([9]), map }, size = { flash: 1, flashMax: 2, ram: 1, ramMax: 2 }
const pack = (...parts: number[][]) => { const head = new Uint8Array(new Uint32Array(parts.map(p => p.length)).buffer); return Uint8Array.from([...head, ...parts.flat()]) }

describe('the file of the chip', () => {
  it('comes apart into its five parts', async () => {
    const c = await openChip(pack(EMPTY, [1, 2], [3], [], [4, 5, 6])); expect(c.module).toBeInstanceOf(WebAssembly.Module)
    expect([c.rom, c.boot, c.table, c.first].map(b => [...b])).toEqual([[1, 2], [3], [], [4, 5, 6]])
  })
  it('of the ESP8266 comes apart into the chip and its Wi-Fi, and the one of the site is whole', async () => {
    const e = await open8266(pack(EMPTY, EMPTY)); expect([e.chip, e.net].every(m => m instanceof WebAssembly.Module)).toBe(true)
    const c = await open8266(new Uint8Array(gunzipSync(readFileSync('public/esp/chip/v2/chip8266.pack')))), names = (m: WebAssembly.Module) => WebAssembly.Module.exports(m).map(x => x.name)
    expect(names(c.chip)).toEqual(expect.arrayContaining(['create', 'boot', 'run_until', 'places_at'])); expect(names(c.net)).toEqual(expect.arrayContaining(['create', 'packet', 'poll']))
  })
  it.each(['chip', 'chip-esp32s3', 'chip-esp32c3'])('that the site has is whole: %s', async name => {
    const c = await openChip(new Uint8Array(gunzipSync(readFileSync(`public/esp/chip/v2/${name}.pack`)))), out = WebAssembly.Module.exports(c.module).map(e => e.name)
    expect(out).toEqual(expect.arrayContaining(['create', 'load', 'boot', 'run_until', 'places'])); expect([...c.rom.subarray(0, 4)]).toEqual([0x7f, 0x45, 0x4c, 0x46]); expect(c.boot[0]).toBe(0xe9); expect([c.table.length, c.first.length].every(n => n > 1000)).toBe(true)
  })
})
describe('programs', () => {
  beforeEach(() => { asked = 0; vi.stubGlobal('document', { baseURI: 'http://x/' }); vi.stubGlobal('fetch', async () => new Response(new Blob([pack(EMPTY, [1], [2], [3], [4]).buffer as ArrayBuffer]).stream().pipeThrough(new CompressionStream('gzip')))) })
  it('with another kind of memory card library stay on the stand-in chip', () => { expect([runsOnChip('#include <SD.h>'), runsOnChip('  # include <SdFat.h>\n'), runsOnChip('// SdFat.h')]).toEqual([true, false, true]) })
  it('are built once, until the code changes', async () => {
    answer = { ok: true, size, app }; expect(await forChip('a', 'esp32')).toMatchObject({ app }); await forChip('a', 'esp32'); expect(asked).toBe(1); await forChip('b', 'esp32'); expect(asked).toBe(2)
    await forChip('b', 'esp8266'); expect(asked).toBe(3); await forChip('b', 'esp8266'); expect(asked).toBe(3)
  })
  it('are built once when two ask at the same moment', async () => {
    answer = { ok: true, size: { flash: 1, flashMax: 1, ram: 1, ramMax: 1 }, app: { bytes: new Uint8Array(3), map: {} as never } }; const n = asked, [a, b] = await Promise.all([forChip('two', 'esp32'), forChip('two', 'esp32')])
    expect(asked).toBe(n + 1); expect(a).toHaveProperty('app'); expect(b).toHaveProperty('app')
  })
  it('with a mistake give the mistake, and with a library that is missing its name', async () => {
    const p = { line: 2, title: 'x', help: '', raw: 'error: x' }; answer = { ok: false, problems: [p] }; expect(await forChip('c', 'esp32')).toEqual({ problems: [p] })
    answer = { ok: false, problems: [{ ...p, raw: 'Odd.h: No such file or directory' }] }; expect(await forChip('d', 'esp32')).toEqual({ without: 'Odd.h' })
  })
  it('say when they could not be built', async () => { answer = { failed: 'memory' }; expect(await forChip('e', 'esp32')).toEqual({ failed: 'memory' }) })
})
