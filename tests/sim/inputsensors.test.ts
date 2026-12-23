// The turning knob, DHT22, touch, sound, flame and rain, with real programs on the boards
import { beforeAll, describe, expect, test } from 'vitest'
import { nodeCompile } from '../../tools/precompile'
import { after, circuit, createWorld, kinds, run } from './kit'

const compile = async (code: string, board: Board) => { const r = await nodeCompile(code, board); if (!r.ok) throw Error(JSON.stringify(r.problems)); return r.program }
beforeAll(async () => { await compile('void setup() {}\nvoid loop() {}\n', 'uno') }, 60_000)
type Board = 'uno' | 'esp32' | 'esp8266'
const BOARDS = ['uno', 'esp32', 'esp8266'] as const, GOOD: Record<string, string> = { uno: '5V', esp32: '3V3', esp8266: '3V3' }, TOP: Record<string, number> = { uno: 1023, esp32: 4095, esp8266: 1023 }
const PIN: Record<string, string[]> = { uno: ['2', '3', '4', 'A0'], esp32: ['18', '19', '21', '34'], esp8266: ['D5', 'D6', 'D7', 'A0'] }
const make = async (board: Board, type: string, wires: Record<string, string>, code: string) => createWorld(circuit({ b: board, s: type }, Object.entries(wires).map(([a, b]) => `b:${b} - s:${a}`)), await compile(code, board))
type W = Awaited<ReturnType<typeof make>>
const last = (w: W, s = 0.3) => { run(w, s); w.frame(); const f = after(w, 0.15); return f.serial.trim().split('\r\n').at(-1)!.split(' ').map(Number) }
const press = (w: W, id: string, s = 0.1) => { w.control('s', id, true); run(w, s); w.control('s', id, false); run(w, 0.1) }

describe('turning knob', () => {
  const wires = (b: Board) => ({ VCC: GOOD[b], GND: 'GND.1', CLK: PIN[b][0], DT: PIN[b][1], SW: PIN[b][2] })
  const library = (b: Board, order = [1, 0]) => `#include <Encoder.h>\nEncoder knob(${order.map(i => PIN[b][i]).join()});\nvoid setup() { Serial.begin(115200); pinMode(${PIN[b][2]}, INPUT_PULLUP); }\nvoid loop() { Serial.print(knob.read()); Serial.print(" "); Serial.println(digitalRead(${PIN[b][2]})); delay(50); }\n`
  test.each(BOARDS)('%s counts 4 for each click with the library', async b => {
    const w = await make(b, 'encoder', wires(b), library(b)); expect(last(w)).toEqual([0, 1])
    for (let i = 0; i < 5; i++) press(w, 'right'); expect(last(w)).toEqual([20, 1])
    for (let i = 0; i < 7; i++) press(w, 'left'); expect(last(w)).toEqual([-8, 1])
    w.control('s', 'down', true); expect(last(w)).toEqual([-8, 0]); const f = w.frame(); expect(f.faults).toEqual([]); expect(f.parts.s.pos).toBe(-2)
  })
  test('with CLK first it counts the other way, as the real library', async () => { const w = await make('uno', 'encoder', wires('uno'), library('uno', [0, 1])); run(w, 0.2); press(w, 'right'); expect(last(w)[0]).toBe(-4) })
  test('pins that cannot interrupt also count, while the program looks often', async () => {
    const w = await make('uno', 'encoder', { VCC: '5V', GND: 'GND.1', CLK: '7', DT: '8' }, '#include <Encoder.h>\nEncoder knob(8, 7);\nlong t;\nvoid setup() { Serial.begin(115200); knob.write(100); }\nvoid loop() { long n = knob.read(); if (millis() - t > 50) { t = millis(); Serial.println(n); } }\n')
    run(w, 0.2); press(w, 'right'); press(w, 'right'); expect(last(w)[0]).toBe(108)
  })
  test('the way of many lessons works too: look at DT when CLK falls', async () => {
    const w = await make('uno', 'encoder', wires('uno'), 'int n = 0, was = HIGH;\nvoid setup() { Serial.begin(115200); pinMode(2, INPUT); pinMode(3, INPUT); }\nvoid loop() { int c = digitalRead(2); if (c != was && c == LOW) { if (digitalRead(3) != c) n++; else n--; Serial.println(n); } was = c; }\n')
    run(w, 0.2); w.frame(); press(w, 'right'); press(w, 'right'); press(w, 'right'); press(w, 'left'); expect(w.frame().serial.trim().split('\r\n')).toEqual(['1', '2', '3', '2'])
  })
  test('a held arrow goes on turning', async () => { const w = await make('uno', 'encoder', wires('uno'), library('uno')); run(w, 0.2); press(w, 'right', 1.3); expect(last(w)[0]).toBeGreaterThanOrEqual(20) })
})

describe('DHT22', () => {
  const code = (b: Board, kind = 'DHT22') => `#include <DHT.h>\nDHT dht(${PIN[b][0]}, ${kind});\nvoid setup() { Serial.begin(115200); dht.begin(); }\nvoid loop() { delay(2100); float t = dht.readTemperature(), h = dht.readHumidity(); Serial.print(t); Serial.print(" "); Serial.println(h); }\n`, wires = (b: Board) => ({ VCC: GOOD[b], GND: 'GND.1', DATA: PIN[b][0] })
  test.each(BOARDS)('%s reads tenths, and below zero', async b => {
    const w = await make(b, 'dht22', wires(b), code(b)), read = (t: number, h: number) => { w.control('s', 'temp', t); w.control('s', 'hum', h); run(w, 2.2); w.frame(); return after(w, 2.2, 2.2).serial.trim().split('\r\n').at(-1) }
    expect(read(23.7, 45.6)).toBe('23.70 45.60'); expect(read(-12.3, 99.9)).toBe('-12.30 99.90'); expect(read(-40, 0)).toBe('-40.00 0.00'); expect(w.frame().faults).toEqual([])
  }, 30_000)
  test('the DHT11 still answers as before', async () => { expect(after(await make('uno', 'dht11', wires('uno'), code('uno', 'DHT11')), 2.3, 2.3).serial).toBe('25.00 50.00\r\n') })
})

test.each(BOARDS)('%s feels a touch', async b => {
  const w = await make(b, 'touch', { VCC: GOOD[b], GND: 'GND.1', SIG: PIN[b][0] }, `void setup() { Serial.begin(115200); pinMode(${PIN[b][0]}, INPUT); }\nvoid loop() { Serial.println(digitalRead(${PIN[b][0]})); delay(20); }\n`)
  expect(last(w)).toEqual([0]); w.control('s', 'touch', true); expect(last(w)).toEqual([1]); const f = w.frame(); expect(f.parts.s.on).toBe(true); expect(f.faults).toEqual([]); w.control('s', 'touch', false); expect(last(w)).toEqual([0])
})

const both = (b: Board) => `void setup() { Serial.begin(115200); pinMode(${PIN[b][0]}, INPUT); }\nvoid loop() { int lo = 9999, hi = 0; for (int i = 0; i < 100; i++) { int v = analogRead(${PIN[b][3]}); lo = min(lo, v); hi = max(hi, v); delayMicroseconds(150); } Serial.print(lo); Serial.print(" "); Serial.print(hi); Serial.print(" "); Serial.println(digitalRead(${PIN[b][0]})); }\n`
const four = (b: Board) => ({ VCC: GOOD[b], GND: 'GND.1', DO: PIN[b][0], AO: PIN[b][3] })
test.each(BOARDS)('%s hears sound', async b => {
  const w = await make(b, 'sound', four(b), both(b)), swing = () => { const [lo, hi, d] = last(w); return [(hi - lo) / TOP[b], d, (hi + lo) / 2 / TOP[b]] }
  let v = swing(); expect(v[0]).toBeLessThan(0.02); expect(v[1]).toBe(1); expect(Math.abs(v[2] - 0.5)).toBeLessThan(0.03)
  w.control('s', 'loud', 0.3); v = swing(); expect(v[0]).toBeGreaterThan(0.15); expect(v[0]).toBeLessThan(0.35); expect(v[1]).toBe(1)
  w.control('s', 'loud', 1); v = swing(); expect(v[0]).toBeGreaterThan(0.7); expect(v[1]).toBe(0); expect(w.frame().faults).toEqual([])
  w.control('s', 'loud', 0); expect(swing()[0]).toBeLessThan(0.02)
  w.control('s', 'clap', true); run(w, 0.01); w.control('s', 'clap', false); expect(after(w, 0.03).parts.s.on).toBe(true); expect(after(w, 0.2).parts.s.on).toBe(false)
})
describe.each([['flame', 'fire'], ['rain', 'wet']])('%s sensor', (type, what) => {
  test.each(BOARDS)('%s: AO falls, and DO goes low above the level', async b => {
    const w = await make(b, type, four(b), both(b)); let v = last(w); expect(v[0]).toBeGreaterThan(TOP[b] * 0.95); expect(v[2]).toBe(1)
    w.control('s', what, 0.6); v = last(w); expect(Math.abs(v[0] / TOP[b] - 0.4)).toBeLessThan(0.03); expect(v[2]).toBe(0)
    w.control('s', 'level', 0.8); expect(last(w)[2]).toBe(1); w.control('s', what, 1); v = last(w); expect(v[1]).toBeLessThan(TOP[b] * 0.05); expect(v[2]).toBe(0); expect(w.frame().faults).toEqual([])
  })
})

test.each(['dht22', 'touch', 'sound', 'flame', 'rain'])('%s says when it has no power, and breaks the wrong way round', async type => {
  const signal = type === 'dht22' ? 'DATA' : type === 'touch' ? 'SIG' : 'DO', code = 'void setup() {}\nvoid loop() {}\n'
  expect(kinds(after(await make('uno', type, { GND: 'GND.1', [signal]: '2' }, code), 0.5))).toContain('unpowered')
  const f = after(await make('uno', type, { GND: '5V', VCC: 'GND.1', [signal]: '2' }, code), 1); expect(f.parts.s.broken).toBe(true); expect(kinds(f)).toContain('burned')
})
