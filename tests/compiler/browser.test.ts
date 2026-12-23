// The real thing: client, worker and avr-gcc in headless Edge.
import { gzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { chromium, type Browser, type Page } from 'playwright-core'
import { createServer, type ViteDevServer } from 'vite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { CompileResult, CompilerState } from '../../src/compiler/types'
import { FILES, TOTAL } from '../../src/compiler/files'
import { LESSONS } from '../../src/lessons/data'
import { GOOD } from './mistakes'

type Client = typeof import('../../src/compiler/client')
declare global { interface Window { client: Client; states: CompilerState[] } }
const URL_ = 'http://127.0.0.1:4801/compiler-test.html'
const HTML = `<!doctype html><script type="module">import * as client from '/src/compiler/client.ts';import { compiler } from '/src/app/store.ts';window.states=[];compiler.subscribe(s=>states.push(s));window.client=client</script>`
const BLINK = 'void setup() {\n  pinMode(LED_BUILTIN, OUTPUT);\n}\n\nvoid loop() {\n  digitalWrite(LED_BUILTIN, HIGH);\n  delay(1000);\n  digitalWrite(LED_BUILTIN, LOW);\n  delay(1000);\n}\n'
const SENSOR = '#include <Servo.h>\n#include <DHT.h>\nServo arm;\nDHT dht(2, DHT11);\nvoid setup() {\n  Serial.begin(9600);\n  arm.attach(9);\n  dht.begin();\n}\nvoid loop() {\n  float t = dht.readTemperature();\n  arm.write(map(t, 0, 50, 0, 180));\n  Serial.println(t);\n  delay(2000);\n}\n'
let server: ViteDevServer, browser: Browser

const open = async () => {
  const context = await browser.newContext(), page = await context.newPage()
  await page.route(URL_, r => r.fulfill({ contentType: 'text/html', body: HTML })); await page.goto(URL_); await page.waitForFunction(() => window.client); return page
}
const run = (page: Page, code: string) => page.evaluate(async c => { const t = performance.now(), r = await window.client.compile(c); return { ms: performance.now() - t, r: r.ok ? { ok: true as const, size: r.program.bytes.length, ram: r.program.ramUsed, lines: r.program.lines } : r } }, code)
const ready = (page: Page) => page.evaluate(() => { window.client.preloadCompiler(); return new Promise<void>(d => { const t = setInterval(() => { if (window.states.at(-1)!.phase === 'ready') { clearInterval(t); d() } }, 5) }) })

beforeAll(async () => {
  server = await createServer({ server: { port: 4801, strictPort: true, hmr: false }, logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } }); await server.listen()
  browser = await chromium.launch({ channel: 'msedge', headless: true })
}, 60_000)
afterAll(async () => { await browser?.close(); await server?.close() })

describe('compiler in the browser', { timeout: 90_000 }, () => {
  it('Blink, Servo and DHT, a mistake', async () => {
    const page = await open(), t = Date.now(); await ready(page); const load = Date.now() - t
    const states = await page.evaluate(() => window.states), loading = states.filter(s => s.phase === 'loading')
    expect(loading.length).toBeGreaterThan(5); expect(loading.every((s, i) => !i || s.loaded >= loading[i - 1].loaded)).toBe(true); expect(loading.at(-1)).toEqual({ phase: 'loading', loaded: TOTAL, total: TOTAL })
    const blink = await run(page, BLINK), again = await run(page, BLINK + '//'), sensor = await run(page, SENSOR), sensor2 = await run(page, SENSOR)
    expect(blink.r).toMatchObject({ ok: true, ram: 9 }); expect(sensor.r).toMatchObject({ ok: true })
    expect((await run(page, GOOD.replace('delay(100);', 'delay(100)'))).r).toMatchObject({ ok: false, problems: [{ line: 18 }] })
    console.log(`load ${load} ms, Blink ${Math.round(blink.ms)} then ${Math.round(again.ms)} ms, Servo+DHT ${Math.round(sensor.ms)} then ${Math.round(sensor2.ms)} ms`)
  })
  it('the same code for an ESP32, step by step', async () => {
    const page = await open(); await ready(page)
    const got = await page.evaluate(async code => { const steps: string[] = [], r = await window.client.compile(code, 'esp32', s => steps.push(s)); return { ok: r.ok, steps } }, BLINK.replaceAll('LED_BUILTIN', '2'))
    expect(got).toEqual({ ok: true, steps: ['check', 'build', 'join'] })
    expect((await page.evaluate(async () => { const r = await window.client.compile('#include <Servo.h>\nvoid setup() {}\nvoid loop() {}\n', 'esp32'); return r.ok }))).toBe(false)
  })
  it('20 edits in a row', async () => {
    const page = await open(); await ready(page); const times: number[] = []
    for (let i = 0; i < 20; i++) { const x = await run(page, GOOD.replace('delay(100)', `delay(${100 + i})`)); expect(x.r.ok).toBe(true); times.push(Math.round(x.ms)) }
    console.log(`20 edits: ${[...times].sort((a, b) => a - b)[10]} ms typical, ${Math.max(...times)} ms slowest`)
    expect(Math.max(...times)).toBeLessThan(2000)
  })
  it('20 edits without waiting: all get the newest answer', async () => {
    const page = await open(); await ready(page)
    const sizes = await page.evaluate(async good => { const all = Array.from({ length: 20 }, (_, i) => window.client.compile(i < 19 ? `${good}\nthis is wrong` : good)); return (await Promise.all(all)).map((r: CompileResult) => r.ok) }, GOOD)
    expect(sizes).toEqual(Array(20).fill(true))
  })
  it('unedited lesson code runs before the compiler arrives; a failed download can be retried', async () => {
    const page = await open(); let broken = true
    await page.context().route('**/cc1plus.wasm', r => broken ? r.abort() : r.continue())
    expect((await run(page, LESSONS[0].start.code[0].text)).r.ok).toBe(true); expect(await page.evaluate(() => window.states.length)).toBe(1)
    expect((await run(page, GOOD)).r).toMatchObject({ ok: false, problems: [{ title: 'The Arduino compiler has not arrived.' }] })
    expect(await page.evaluate(() => window.states.at(-1)!.phase)).toBe('failed')
    broken = false; expect((await run(page, GOOD)).r.ok).toBe(true)
  })
})
it('downloads at most 6.5 MB when the server compresses', () => {
  const scripts = ['compiler.js', 'preprocess.js', 'cc1plus.mjs', 'as.mjs', 'ld.mjs', 'objcopy.mjs', 'ctags.mjs']
  const total = [...scripts, ...Object.keys(FILES)].reduce((n, f) => { const d = readFileSync(`public/compiler/v1/${f}`); return n + (f.endsWith('.gz') ? d.length : gzipSync(d, { level: 6 }).length) }, 0)
  console.log(`gzip -6: ${total} bytes`); expect(total).toBeLessThan(6_500_000)
})
