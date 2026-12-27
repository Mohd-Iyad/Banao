// Python in a project: the language of a board, the file of the project, the libraries, and what the other tools say
import { readFileSync, statSync } from 'node:fs'
import { expect, test } from 'vitest'
import { SAY, studyOriginal } from '../../src/extras/hideFault'
import { PYTHON_EXAMPLES } from '../../src/extras/examples-python'
import { realBuild } from '../../src/extras/realBuild'
import { emptyProject } from '../../src/model/types'
import { FRESH_PYTHON, langOf, withLang } from '../../src/python/files'
import { CALLS_AT, openFirmware, PYTHON_SIZE } from '../../src/python/firmware'
import { boardFiles, filesFor, importsOf } from '../../src/python/libs'
import { fromFile, toFile } from '../../src/save/file'
import { gunzipSync } from 'node:zlib'
import { circuit } from '../sim/kit'

const blink = PYTHON_EXAMPLES[0].project
test('changing the language keeps both programs', () => {
  const c = { ...circuit({ u: 'esp32' }, []), code: [{ name: 'sketch.ino', text: '// mine' }] }, py = withLang(c, 'python'); expect(langOf(py)).toBe('python'); expect(py.code).toEqual([{ name: 'main.py', text: FRESH_PYTHON, other: '// mine' }])
  const back = withLang({ ...py, code: [{ ...py.code[0], text: 'x = 1' }] }, 'c'); expect(back.code).toEqual([{ name: 'sketch.ino', text: '// mine', other: 'x = 1' }]); expect(withLang(back, 'python').code[0].text).toBe('x = 1')
})
test('Python is only for the ESP32', () => { for (const b of ['uno', 'esp8266']) { const p = { ...circuit({ u: b }, []), code: emptyProject().code }; expect(withLang(p, 'python')).toBe(p) } })
test('a project in Python survives being saved, with the program in the other language', () => {
  const p = { ...blink, code: [{ ...blink.code[0], other: '// C++' }] }, r = fromFile(toFile(p)); expect(r.ok && r.project.code).toEqual(p.code)
})
test('a program gets the libraries that it asks for, and no others', async () => {
  const names = async (code: string) => (await filesFor(code)).map(f => f.name)
  expect(importsOf('import time, dht as d\nfrom machine import Pin # import x\n')).toEqual(['time', 'dht', 'machine'])
  expect(await names('from i2c_lcd import I2cLcd\nimport ssd1306')).toEqual(['lcd_api.py', 'i2c_lcd.py', 'ssd1306.py']); expect(await names('import constructor, machine')).toEqual([])
  expect((await boardFiles('import machine')).map(f => f.name)).toEqual(['main.py']); expect((await boardFiles('import network')).map(f => f.name)).toEqual(['ssl.py', 'boot.py', 'main.py'])
})
test('the first Run downloads what the page says', () => {
  const size = (n: string) => statSync(`public/esp/${n}`).size / 1e6, all = size('python/v1/esp32.pack') + size('chip/v2/chip.pack'); expect(all).toBeLessThan(PYTHON_SIZE + .2); expect(all).toBeGreaterThan(PYTHON_SIZE - .5)
})
test('the places in the firmware begin functions', () => {
  // Every function of this chip begins with the instruction entry a1, n. The parts of the program and where they go: esp_image_format.h
  const { app } = openFirmware(new Uint8Array(gunzipSync(readFileSync('public/esp/python/v1/esp32.pack')))), v = new DataView(app.buffer, app.byteOffset, app.length); expect(app[0]).toBe(0xe9)
  const parts: [number, number, number][] = []; for (let i = 0, at = 24; i < app[1]; i++) { const n = v.getUint32(at + 4, true); parts.push([v.getUint32(at, true), n, at + 8]); at += 8 + n }
  for (const [, to] of CALLS_AT.esp32) { const [base, , at] = parts.find(([b, n]) => to >= b && to < b + n)!; expect(app[at + to - base] & 15 | app[at + to - base + 1] << 8 & 0xf00, to.toString(16)).toBe(0x106 & 0xf0f) }
})
test('hide a fault says why it does not go with Python', async () => { expect(await studyOriginal(blink, {}, {} as never)).toEqual({ ok: false, why: SAY.python }) })
test('the steps for a real board are those for Python', () => {
  const g = realBuild(PYTHON_EXAMPLES[1].project); expect(g.python).toBe(true); const all = g.upload.join('\n'); expect(all).toMatch(/Thonny/); expect(all).toMatch(/i2c_lcd\.py/); expect(all).not.toMatch(/Arduino IDE/)
})
