// The compiler of the real ESP boards, in headless Edge: sizes, a program, mistakes, and every lesson and example for these boards
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { brotliDecompressSync } from 'node:zlib'
import { chromium, type Browser, type Page } from 'playwright-core'
import { createServer, type ViteDevServer } from 'vite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { EspBoard } from '../../src/compiler/boards'
import { isEsp } from '../../src/compiler/boards'
import { readAnswer, REAL_SIZE } from '../../src/compiler/real'
import { anyPython } from '../../src/python/files'
import { EXAMPLES } from '../../src/extras/examples'
import { LESSONS } from '../../src/lessons/data'
import { boardType } from '../../src/parts/boards'
import { codeOf, stages } from '../lessons/walk'

const DIR = 'public/esp/v1/', PORT = 4805, URL_ = `http://127.0.0.1:${PORT}/real-test.html`
const HTML = `<!doctype html><script type="module">import { realCheck } from '/src/compiler/real.ts';window.check=(c,b)=>{let got=0;return realCheck(c,b,n=>{got=n}).then(r=>({r,got}))}</script>`
type Check = (code: string, board: EspBoard) => Promise<{ r: Awaited<ReturnType<typeof import('../../src/compiler/real').realCheck>>; got: number }>
declare global { interface Window { check: Check } }
let server: ViteDevServer, browser: Browser, page: Page

describe('the files', () => {
  const LISTS = ['list.pack', 'list-esp32s3.pack', 'list-esp32c3.pack'], lists = LISTS.map(n => JSON.parse(brotliDecompressSync(readFileSync(DIR + n)).toString()) as { first: Record<string, number>; alone: Record<string, string>; packs: { name: string }[]; fonts: Record<string, [string]> })
  it('are the ones in SHA256SUMS', () => {
    const rows = readFileSync(`${DIR}SHA256SUMS`, 'utf8').trim().split('\n').map(l => l.split('  ')); expect(rows.map(r => r[1]).sort()).toEqual(readdirSync(DIR).filter(f => /\.(pack|js)$/.test(f)).sort())
    for (const [sum, name] of rows) expect(createHash('sha256').update(readFileSync(DIR + name)).digest('hex'), name).toBe(sum)
  })
  it.each(lists)('are all there', list => { for (const f of new Set([...Object.values(list.alone), ...list.packs.map(p => p.name), ...Object.values(list.fonts).map(f => f[0])])) expect(existsSync(DIR + f), f).toBe(true) })
  it('are as large as the page says', () => {
    for (const [board, id, at] of [['esp32', 'esp32dev', 0], ['esp8266', 'nodemcu', 0], ['esp32s3', 'esp32-s3', 1], ['esp32c3', 'esp32-c3', 2]] as const) { const mb = [LISTS[at], 'worker.js', 'tool.js', 'unpack.js'].reduce((n, f) => n + statSync(DIR + f).size, lists[at].first[id]) / 1e6; expect(mb).toBeLessThanOrEqual(REAL_SIZE[board]); expect(mb).toBeGreaterThan(REAL_SIZE[board] - 1) }
  })
  it('leave the two libraries out whose licence is not clear', () => { const names = lists.flatMap(l => l.packs.map(p => p.name)).join(' '); expect(names).not.toMatch(/lib-(NewPing|LiquidCrystal_I2C)/) })
})
describe('its answers in plain words', () => {
  const code = 'void setup() {\n  Serial.begin(115200)\n}\nvoid loop() {}\n'
  it.each([
    ['a mistake that Banao knows', { ok: false, log: "src/sketch.ino:2:23: error: expected ';' before '}' token" }, 2, /missing a semicolon/],
    ['two kinds of number', { ok: false, log: "src/sketch.ino:3:3: error: no matching function for call to 'max(int&, long int&)'" }, 3, /two different kinds of number/],
    ['a mistake that it does not know', { ok: false, log: "src/sketch.ino:2:3: error: something nobody has seen" }, 2, /^The real compiler stops at line 2\.$/],
    ['a library it does not have', { ok: false, log: '', missing: [{ header: 'Odd.h', line: 1 }] }, 1, /does not have Odd\.h/],
    ['an added library that needs another', { ok: false, log: 'lib/Foo/src/Foo.h:3:10: fatal error: Bar.h: No such file or directory' }, 1, /^The library Foo needs another library, with Bar\.h\.$/],
    ['an added library that does not fit', { ok: false, log: 'lib/Foo/src/Foo.cpp:3:10: error: PORTB was not declared in this scope' }, 1, /^The library Foo does not work on this board\.$/],
    ['an added library in C that is no C++', { ok: false, log: 'lib/Foo/src/foo.c.cpp:3:10: error: odd' }, 1, /^Banao cannot build the library Foo\.$/],
    ['too big', { ok: false, log: "section `.dram0.bss' will not fit in region `dram0_0_seg'\nregion `dram0_0_seg' overflowed by 17608 bytes" }, 1, /too big for the real board/],
  ] as const)('%s', (_, answer, line, title) => { const r = readAnswer(code, 'esp32', answer as never); if (!('problems' in r)) return expect.fail('no problems'); expect(r.problems[0].line).toBe(line); expect(r.problems[0].title).toMatch(title); expect(r.problems[0].raw).toBeTruthy() })
})
describe('in the browser', { timeout: 120_000 }, () => {
  beforeAll(async () => {
    server = await createServer({ server: { port: PORT, strictPort: true, hmr: false }, logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } }); await server.listen()
    browser = await chromium.launch({ channel: 'msedge', headless: true }); page = await (await browser.newContext()).newPage()
    await page.route(URL_, r => r.fulfill({ contentType: 'text/html', body: HTML })); await page.goto(URL_); await page.waitForFunction(() => window.check)
  }, 60_000)
  afterAll(async () => { await browser?.close(); await server?.close() })
  const check = (code: string, board: EspBoard) => page.evaluate(([c, b]) => window.check(c, b as EspBoard), [code, board])
  const fine = async (code: string, board: EspBoard) => { const { r } = await check(code, board); if (!('ok' in r) || !r.ok) expect.fail(JSON.stringify(r)); expect(r.size.flash).toBeGreaterThan(200_000); expect(r.size.flash).toBeLessThan(r.size.flashMax) }

  it('downloads only what a first program needs', async () => {
    const { r, got } = await check('void setup() {\n  pinMode(LED_BUILTIN, OUTPUT);\n}\nvoid loop() {}\n', 'esp32'); expect(r).toMatchObject({ ok: true }); expect(got).toBeLessThan(REAL_SIZE.esp32 * 1e6)
  })
  it('points at a mistake, and says so when a library is not there', async () => {
    expect((await check('void setup() {\n  Serial.begin(115200)\n}\nvoid loop() {}\n', 'esp32')).r).toMatchObject({ ok: false, problems: [{ line: 2 }] })
    expect((await check('#include <Nothing.h>\nvoid setup() {}\nvoid loop() {}\n', 'esp8266')).r).toMatchObject({ ok: false, problems: [{ line: 1, title: expect.stringContaining('Nothing.h') }] })
  })
  it('finds what the stand-in chip lets through', async () => {
    const { r } = await check('void setup() {\n  int a = 3;\n  int32_t b = 4;\n  Serial.println(max(a, b));\n}\nvoid loop() {}\n', 'esp32'); expect(r).toMatchObject({ ok: false, problems: [{ line: 4, title: 'Line 4: max gets two different kinds of number.' }] })
  })
  it('does not blame the code when the memory runs out', async () => {
    const small = await chromium.launch({ channel: 'msedge', headless: true, args: ['--js-flags=--wasm-max-mem-pages=1500'] })
    try {
      const p = await small.newPage(); await p.route(URL_, r => r.fulfill({ contentType: 'text/html', body: HTML })); await p.goto(URL_); await p.waitForFunction(() => window.check)
      for (const code of ['void setup() {}\nvoid loop() {}\n', '#include <WiFi.h>\nvoid setup() {\n  WiFi.begin("a", "b");\n}\nvoid loop() {}\n']) expect((await p.evaluate(c => window.check(c, 'esp32'), code)).r).toEqual({ failed: 'memory' })
    } finally { await small.close() }
  })
  it("Banao's own LiquidCrystal_I2C and NewPing, and a font of U8g2", async () => {
    for (const board of ['esp32', 'esp8266'] as const) await fine('#include <LiquidCrystal_I2C.h>\n#include <NewPing.h>\n#include <U8g2lib.h>\nLiquidCrystal_I2C lcd(0x27, 16, 2);\nNewPing eyes(5, 4, 200);\nU8G2_SSD1306_128X64_NONAME_F_HW_I2C screen(U8G2_R0);\nvoid setup() {\n  lcd.init();\n  lcd.backlight();\n  lcd.print(eyes.ping_cm());\n  screen.begin();\n  screen.setFont(u8g2_font_ncenB08_tr);\n}\nvoid loop() {}\n', board)
  })
  const all = new Map<string, [string, EspBoard]>(), add = (code: string, board: EspBoard, name: string) => { if (![...all.values()].some(([c]) => c === code)) all.set(name, [code, board]) }
  for (const l of LESSONS) { const b = boardType(l.start); if (b && isEsp(b)) { add(codeOf(l.start), b, `${l.id} start`); for (const s of stages(l)) add(codeOf(s.answer), b, `${s.name} answer`) } }
  for (const e of EXAMPLES) { const b = boardType(e.project); if (b && isEsp(b) && !anyPython(e.project)) for (const f of e.project.code) add(f.text, b, `example ${e.id}`) }
  it('there are lessons and examples to check', () => { expect(all.size).toBeGreaterThan(12) })
  for (const [name, [code, board]] of all) it(name, () => fine(code, board))
})
