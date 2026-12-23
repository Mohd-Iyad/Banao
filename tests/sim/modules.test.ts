// Keypad, remote control, 16-pin screen, colour lights, dot display, stepper motor and Bluetooth, each with the library people use for it
import { beforeAll, describe, expect, test } from 'vitest'
import type { BoardType } from '../../src/compiler/boards'
import { nodeCompile } from '../../tools/precompile'
import { after, circuit, createWorld, kinds, run } from './kit'

const compile = async (code: string, board: BoardType = 'uno') => { const r = await nodeCompile(code, board); if (!r.ok) throw Error(JSON.stringify(r.problems)); return r.program }
beforeAll(async () => { await compile('void setup() {}\nvoid loop() {}\n') }, 60_000)
const FIVE: Record<string, string> = { uno: '5V', esp32: 'VIN', esp8266: 'VIN' }, GOOD: Record<string, string> = { uno: '5V', esp32: '3V3', esp8266: '3V3' }
const make = async (board: string, type: string, wires: Record<string, string>, code: string) => createWorld(circuit({ b: board, s: type }, Object.entries(wires).map(([a, b]) => `b:${b} - s:${a}`)), await compile(code, board as BoardType))

describe('keypad', () => {
  const code = (rows: string, cols: string) => `#include <Keypad.h>\nconst byte ROWS = 4;\nconst byte COLS = 4;\nchar keys[ROWS][COLS] = {\n  {'1', '2', '3', 'A'},\n  {'4', '5', '6', 'B'},\n  {'7', '8', '9', 'C'},\n  {'*', '0', '#', 'D'}\n};\nbyte rowPins[ROWS] = {${rows}};\nbyte colPins[COLS] = {${cols}};\nKeypad keypad = Keypad(makeKeymap(keys), rowPins, colPins, ROWS, COLS);\nvoid setup() { Serial.begin(115200); }\nvoid loop() { char key = keypad.getKey(); if (key) Serial.print(key); }\n`
  test.each([['uno', [9, 8, 7, 6], [5, 4, 3, 2]], ['esp32', [19, 18, 5, 17], [16, 4, 25, 26]], ['esp8266', ['D1', 'D2', 'D3', 'D4'], ['D5', 'D6', 'D7', 'D0']]])('%s reads all 16 keys', async (board, r, c) => {
    const w = await make(board, 'keypad', Object.fromEntries([...r.map((p, i) => [`R${i + 1}`, String(p)]), ...c.map((p, i) => [`C${i + 1}`, String(p)])]), code(r.join(), c.join()))
    run(w, 0.1); for (const k of '123A456B789C*0#D') { const id = `k${k === '*' ? 'Star' : k === '#' ? 'Hash' : k}`; w.control('s', id, true); run(w, 0.06); w.control('s', id, false); run(w, 0.06) }
    const f = w.frame(); expect(f.serial).toBe('123A456B789C*0#D'); expect(f.faults).toEqual([])
  })
})

describe('remote control', () => {
  const now = (pin: string) => `#include <IRremote.h>\nvoid setup() { Serial.begin(115200); IrReceiver.begin(${pin}, ENABLE_LED_FEEDBACK); }\nvoid loop() { if (IrReceiver.decode()) { if (IrReceiver.decodedIRData.flags & IRDATA_FLAGS_IS_REPEAT) Serial.print("again "); else { Serial.print(IrReceiver.decodedIRData.command, HEX); Serial.print(" "); } IrReceiver.resume(); } }\n`
  test.each([['uno', '11'], ['esp32', '15'], ['esp8266', 'D5']])('%s knows the buttons', async (board, pin) => {
    const w = await make(board, 'remote', { OUT: pin, GND: 'GND.1', VCC: GOOD[board] }, now(pin)); run(w, 0.1)
    for (const k of ['k1', 'kOK', 'kDown']) { w.control('s', k, true); run(w, 0.05); w.control('s', k, false); run(w, 0.2) }
    const f = w.frame(); expect(f.serial).toBe('45 1C 52 '); expect(f.faults).toEqual([])
    w.control('s', 'k5', true); run(w, 0.36); w.control('s', 'k5', false); run(w, 0.2); expect(w.frame().serial).toBe('40 again again again ')
  })
  test('the old way to ask gives the old numbers', async () => {
    const w = await make('uno', 'remote', { OUT: '11', GND: 'GND.1', VCC: '5V' }, '#include <IRremote.h>\nIRrecv irrecv(11);\ndecode_results results;\nvoid setup() { Serial.begin(9600); irrecv.enableIRIn(); }\nvoid loop() { if (irrecv.decode(&results)) { Serial.println(results.value, HEX); irrecv.resume(); } }\n')
    run(w, 0.1); w.control('s', 'k1', true); run(w, 0.05); w.control('s', 'k1', false); expect(after(w, 0.2, 0.2).serial).toBe('FFA25D\r\n')
  })
})

describe('screen with 16 pins', () => {
  const code = (pins: string) => `#include <LiquidCrystal.h>\nLiquidCrystal lcd(${pins});\nbyte heart[8] = {0, 10, 31, 31, 14, 4, 0, 0};\nvoid setup() {\n  lcd.createChar(1, heart);\n  lcd.begin(16, 2);\n  lcd.createChar(1, heart);\n  lcd.setCursor(0, 0);\n  lcd.print("Hello 12");\n  lcd.setCursor(3, 1);\n  lcd.write(byte(1));\n}\nvoid loop() {}\n`
  const base = (board: string) => ({ VSS: 'GND.1', VDD: FIVE[board], V0: 'GND.2', RW: 'GND.2', K: 'GND.2' }), four = (e: string[]) => ({ RS: e[0], E: e[1], D4: e[2], D5: e[3], D6: e[4], D7: e[5] })
  test.each([['uno', ['12', '11', '5', '4', '3', '2']], ['esp32', ['19', '23', '18', '17', '16', '15']], ['esp8266', ['D1', 'D2', 'D5', 'D6', 'D7', 'D3']]])('%s writes on it with 6 wires', async (board, e) => {
    const f = after(await make(board, 'lcd16', { ...base(board), ...four(e) }, code(e.join(', '))), 0.4)
    expect(String(f.parts.s.text)).toBe('Hello 12'.padEnd(16) + '   \ue001'.padEnd(16)); expect(String(f.parts.s.glyphs).slice(8, 16)).toBe('0avve400'); expect(f.parts.s.ink).toBe(1); expect(f.faults).toEqual([])
  })
  test('8 data wires work too', async () => {
    const d = ['2', '3', '4', '5', '6', '7', '8', '9'], f = after(await make('uno', 'lcd16', { ...base('uno'), RS: '12', E: '11', ...Object.fromEntries(d.map((p, i) => [`D${i}`, p])) }, code(['12', '11', ...d].join())), 0.4)
    expect(String(f.parts.s.text)).toContain('Hello 12')
  })
  test('without contrast, or with RW left empty, it says why nothing shows', async () => {
    const e = ['12', '11', '5', '4', '3', '2'], { V0: _, ...pale } = base('uno'), a = after(await make('uno', 'lcd16', { ...pale, ...four(e) }, code(e.join())), 0.4)
    expect(a.parts.s.ink).toBe(0); expect(a.faults.map(x => x.at.ref)).toContain('s:V0')
    const { RW: __, ...deaf } = base('uno'), b = after(await make('uno', 'lcd16', { ...deaf, ...four(e) }, code(e.join())), 0.4)
    expect(b.parts.s.text).toBe('█'.repeat(16)); expect(b.faults.map(x => x.at.ref)).toContain('s:RW')
  })
  test('its light needs A and K', () => {
    const w = createWorld(circuit({ b: 'uno', s: 'lcd16', r: ['resistor', { ohms: 220 }] }, ['b:5V - r:1', 'r:2 - s:A', 's:K - b:GND.1']), null); expect(after(w, 0.2).parts.s.light).toBeGreaterThan(0.2)
  })
})

describe('colour lights', () => {
  const code = (pin: string, n = 8) => `#include <Adafruit_NeoPixel.h>\nAdafruit_NeoPixel strip(${n}, ${pin}, NEO_GRB + NEO_KHZ800);\nvoid setup() {\n  strip.begin();\n  for (int i = 0; i < strip.numPixels(); i++) strip.setPixelColor(i, strip.Color(10 * i, 255 - i, 85));\n  strip.show();\n}\nvoid loop() {}\n`
  const want = (from: number) => Array.from({ length: 8 }, (_, k) => [10 * (from + k), 255 - from - k, 85].map(v => v.toString(16).padStart(2, '0')).join('')).join('')
  test.each([['uno', '6'], ['uno', '12'], ['uno', 'A0'], ['esp32', '13'], ['esp8266', 'D2']])('%s sets every colour, pin %s', async (board, pin) => {
    const f = after(await make(board, 'neopixel', { DIN: pin, GND: 'GND.1', '5V': FIVE[board] }, code(pin)), 0.2); expect(f.parts.s.rgb).toBe(want(0)); expect(f.faults).toEqual([])
  })
  test('a second stick gets the colours after the first eight', async () => {
    const p = circuit({ b: 'uno', s: 'neopixel', t: 'neopixel' }, ['b:6 - s:DIN', 'b:GND.1 - s:GND', 'b:5V - s:5V', 's:DOUT - t:DIN', 's:GND.2 - t:GND', 's:5V.2 - t:5V']), f = after(createWorld(p, await compile(code('6', 16))), 0.2)
    expect([f.parts.s.rgb, f.parts.t.rgb]).toEqual([want(0), want(8)])
  })
})

describe('dot display', () => {
  const pins: Record<string, string[]> = { uno: ['12', '11', '10'], esp32: ['23', '18', '5'], esp8266: ['D7', 'D5', 'D8'] }, wires = (b: string) => ({ VCC: FIVE[b], GND: 'GND.1', DIN: pins[b][0], CLK: pins[b][1], CS: pins[b][2] })
  test.each(Object.keys(pins))('%s draws with LedControl', async board => {
    const f = after(await make(board, 'matrix', wires(board), `#include <LedControl.h>\nLedControl lc = LedControl(${pins[board].join()}, 1);\nvoid setup() {\n  lc.shutdown(0, false);\n  lc.setIntensity(0, 8);\n  lc.clearDisplay(0);\n  lc.setRow(0, 0, B10000001);\n  lc.setLed(0, 7, 1, true);\n  lc.setColumn(0, 3, B00110000);\n}\nvoid loop() {}\n`), 0.3)
    expect(f.parts.s.rows).toBe('8100101000000040'); expect(f.parts.s.bright).toBeCloseTo(17 / 32); expect(f.faults).toEqual([])
  })
  test.each(['uno', 'esp32', 'esp8266'])('%s talks to it with SPI', async board => {
    const p = board === 'uno' ? ['11', '13', '10'] : pins[board], cs = p[2]
    const f = after(await make(board, 'matrix', { ...wires(board), DIN: p[0], CLK: p[1] }, `#include <SPI.h>\nvoid put(byte a, byte v) {\n  digitalWrite(${cs}, LOW);\n  SPI.transfer(a);\n  SPI.transfer(v);\n  digitalWrite(${cs}, HIGH);\n}\nvoid setup() {\n  pinMode(${cs}, OUTPUT);\n  digitalWrite(${cs}, HIGH);\n  SPI.begin();\n  put(12, 1);\n  put(11, 7);\n  for (int i = 0; i < 8; i++) put(i + 1, 1 << i);\n}\nvoid loop() {}\n`), 0.3)
    expect(f.parts.s.rows).toBe('0102040810204080')
  })
})

describe('stepper motor', () => {
  const wires = (b: string, p: string[]) => ({ VCC: FIVE[b], GND: 'GND.1', ...Object.fromEntries(p.map((x, i) => [`IN${i + 1}`, x])) })
  const code = (p: string[], rpm: number, steps: number) => `#include <Stepper.h>\nStepper motor(2048, ${[p[0], p[2], p[1], p[3]].join()});\nvoid setup() { Serial.begin(115200); motor.setSpeed(${rpm}); motor.step(${steps}); Serial.print("there"); }\nvoid loop() {}\n`
  test.each([['uno', ['8', '9', '10', '11']], ['esp32', ['19', '18', '5', '17']], ['esp8266', ['D1', 'D2', 'D5', 'D6']]])('%s turns it a quarter, and back', async (board, p) => {
    const w = await make(board, 'stepper', wires(board, p), code(p, 12, 512)), f = after(w, 1.5, 1.5); expect(f.serial).toBe('there'); expect(Number(f.parts.s.angle)).toBeCloseTo(90, 0); expect(f.faults).toEqual([])
    const back = after(await make(board, 'stepper', wires(board, p), code(p, 12, -512)), 1.5); expect(Number(back.parts.s.angle)).toBeCloseTo(-90, 0)
  })
  test('coils in the wrong order only hum, and too fast is too fast', async () => {
    const p = ['8', '9', '10', '11'], hum = after(await make('uno', 'stepper', wires('uno', p), code(['8', '10', '9', '11'], 12, 2048)), 1.5)
    expect(Math.abs(Number(hum.parts.s.angle))).toBeLessThan(2); expect(hum.faults.map(x => x.explain).join()).toContain('IN1, IN3, IN2, IN4')
    const fast = after(await make('uno', 'stepper', wires('uno', p), code(p, 30, 2048)), 1.5); expect(fast.faults.map(x => x.symptom)).toContain('The stepper motor cannot keep up.')
  })
  test('without power it stands still and says so', async () => {
    const p = ['8', '9', '10', '11'], { VCC: _, ...none } = wires('uno', p), f = after(await make('uno', 'stepper', none, code(p, 12, 512)), 0.5); expect(Math.abs(Number(f.parts.s.angle))).toBeLessThan(1); expect(kinds(f)).toContain('unpowered')
  })
})

describe('Bluetooth module', () => {
  const code = (rx: string, tx: string) => `#include <SoftwareSerial.h>\nSoftwareSerial BT(${rx}, ${tx});\nvoid setup() { Serial.begin(115200); BT.begin(9600); BT.println("Ready"); }\nvoid loop() { if (BT.available()) { char c = BT.read(); Serial.print(c); BT.print("Got "); BT.println(c); } }\n`
  const say = async (board: string, rx: string, tx: string, text: string) => {
    const w = await make(board, 'bluetooth', { VCC: FIVE[board], GND: 'GND.1', TXD: rx, RXD: tx }, text), f = after(w, 0.2); expect(f.parts.s.said).toBe('Ready'.padEnd(8)); expect(f.faults).toEqual([])
    let heard = ''; for (const k of 'F1LRSB0') { w.control('s', `k${k}`, true); run(w, 0.05); w.control('s', `k${k}`, false); run(w, 0.05); heard += w.frame().serial }
    expect(heard).toBe('F1LRSB0'); expect(w.frame().parts.s.said).toBe('Got B'.padEnd(8) + 'Got 0'.padEnd(8))
  }
  test.each([['uno', '10', '11'], ['uno', '2', '3'], ['uno', 'A0', 'A1'], ['esp32', '16', '17'], ['esp8266', 'D5', 'D6']])('%s talks with the phone on pins %s and %s', (b, rx, tx) => say(b, rx, tx, code(rx, tx)))
  test('a line that is LOW while the board starts is not a letter', async () => {
    const p = circuit({ b: 'uno', s: 'bluetooth', r1: ['resistor', { ohms: 1000 }], r2: ['resistor', { ohms: 2000 }] }, ['b:5V - s:VCC', 'b:GND.1 - s:GND', 'b:10 - s:TXD', 'b:11 - r1:1', 'r1:2 - s:RXD', 'r2:1 - s:RXD', 'r2:2 - b:GND.1'])
    expect(after(createWorld(p, await compile(code('10', '11').replace('BT.begin', 'delay(20); BT.begin'))), 0.2).parts.s.said).toBe('Ready'.padEnd(8))
  })
  test('Serial2 of the ESP32', () => say('esp32', '16', '17', code('16', '17').replace(/#include.*\n.*\n/, '').replaceAll('BT', 'Serial2')))
  test('at the wrong speed the phone gets nonsense', async () => { const w = await make('uno', 'bluetooth', { VCC: '5V', GND: 'GND.1', TXD: '10', RXD: '11' }, code('10', '11').replace('9600', '19200')); expect(String(after(w, 0.2).parts.s.said)).not.toContain('Ready') })
})
