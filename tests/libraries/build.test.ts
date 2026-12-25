// Added libraries through the compiler of Banao, on the board: what the student sees
import { describe, expect, it } from 'vitest'
import { fromZip, type Library } from '../../src/libraries/library'
import { nodeCompile } from '../../tools/precompile'
import { circuit, createWorld, run } from '../sim/kit'
import { BLINKY, pack, SKETCH } from './pack'

const from = async (files: Record<string, string>): Promise<Library> => { const r = await fromZip(pack(files)); if (!r.ok) throw new Error(r.why); return r.library }
const wrong = async (code: string, libs: Library[]) => { const r = await nodeCompile(code, 'uno', libs); return r.ok ? null : r.problems[0] }
describe('a sketch with an added library', { timeout: 60_000 }, () => {
  it.each([['uno', '13'], ['mega', '13'], ['esp32', '13'], ['esp8266', '13']] as const)('runs on the %s', async (board, pin) => {
    const r = await nodeCompile(SKETCH, board, [await from(BLINKY)]); if (!r.ok) return expect.fail(JSON.stringify(r.problems))
    const w = createWorld(circuit({ u: board }, []), r.program); run(w, 1); const f = w.frame(); expect(f.serial.trim()).toBe('41'); if (board === 'uno') expect(f.pins[pin]?.high).toBeTruthy()
  })
  it('gets the new files when the library changes', async () => {
    const newer = await from({ ...BLINKY, 'Blinky-main/src/Blinky.cpp': BLINKY['Blinky-main/src/Blinky.cpp'].replace('+ 1', '+ 2') }), r = await nodeCompile(SKETCH, 'uno', [newer]); if (!r.ok) return expect.fail('no program')
    const w = createWorld(circuit({ u: 'uno' }, []), r.program); run(w, 1); expect(w.frame().serial.trim()).toBe('42')
  })
  it('takes the place of the one that Banao has', async () => {
    const own = await from({ 'DHT/DHT.h': '#pragma once\ninline int mine() { return 7; }\n' }), r = await nodeCompile('#include <DHT.h>\nvoid setup() { Serial.begin(9600); Serial.println(mine()); }\nvoid loop() {}\n', 'uno', [own]); expect(r.ok).toBe(true)
  })
  it('still finds a mistake in the sketch, on its own line', async () => { expect(await wrong(SKETCH.replace('light.begin();', 'light.begin()'), [await from(BLINKY)])).toMatchObject({ line: expect.toSatisfy((n: number) => n === 5 || n === 6), title: expect.stringMatching(/semicolon/) }) })
  it('says when the library needs another one, or does not fit this board', async () => {
    expect(await wrong('#include <Blinky.h>\nvoid setup() {}\nvoid loop() {}\n', [await from({ ...BLINKY, 'Blinky-main/src/more.cpp': '#include <Far_Away.h>\n' })])).toMatchObject({ line: 1, title: 'The library Blinky Light needs another library, with Far_Away.h.' })
    expect(await wrong('int a;\n#include <Blinky.h>\nvoid setup() {}\nvoid loop() {}\n', [await from({ ...BLINKY, 'Blinky-main/src/more.cpp': 'int x = GPIO.out;\n' })])).toMatchObject({ line: 2, title: 'The library Blinky Light does not work on this board.' })
  })
  it('without the library, says that it is missing', async () => { const p = await wrong(SKETCH, []); expect(p).toMatchObject({ line: 1 }); expect(p!.help).toMatch(/Add a library/) })
})
