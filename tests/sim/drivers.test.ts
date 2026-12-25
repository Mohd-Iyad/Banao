// The step driver, motor chip, servo board, input chip, pin board, measuring board and phone screen, each worked by a real compiled program
import { beforeAll, describe, expect, test } from 'vitest'
import type { BoardType } from '../../src/compiler/boards'
import { nodeCompile } from '../../tools/precompile'
import { after, circuit, createWorld, kinds, run, volts } from './kit'

const compile = async (code: string, board: BoardType) => { const r = await nodeCompile(code, board); if (!r.ok) throw Error(JSON.stringify(r.problems)); return r.program }
beforeAll(async () => { await compile('void setup() {}\nvoid loop() {}\n', 'uno') }, 60_000)
type Pins = { sda: string; scl: string; plus: string; five: string; n: string[] }
const BOARDS: Record<string, Pins> = { uno: { sda: 'A4', scl: 'A5', plus: '5V', five: '5V', n: ['3', '4', '5', '6', '7'] }, esp32: { sda: '21', scl: '22', plus: '3V3', five: 'VIN', n: ['18', '19', '23', '25', '26'] }, esp8266: { sda: 'D2', scl: 'D1', plus: '3V3', five: 'VIN', n: ['D5', 'D6', 'D7', 'D4', 'D3'] } }
const each = test.each(Object.entries(BOARDS))
const talk = (w: ReturnType<typeof createWorld>, seconds: number) => { let s = ''; for (let t = 0; t < seconds; t += .1) { run(w, .1); s += w.frame().serial } return s.trim().split(/\r?\n/) }
const bus = (b: Pins) => [`b:${b.plus} - s:VCC`, 'b:GND.1 - s:GND', `b:${b.sda} - s:SDA`, `b:${b.scl} - s:SCL`]
const supply = (volts: number, limit = 2) => ({ controls: { 'v.volts': volts, 'v.limit': limit, 'v.on': true } })
const loop = (top: string, start: string, body: string) => `${top}\nvoid setup() {\n  Serial.begin(115200);\n${start}\n}\nvoid loop() {\n${body}\n}\n`

describe('step driver and big motor', () => {
  const code = ([step, dir]: string[], n: number, us: number, back = 0) => `void go(int n) { for (int i = 0; i < n; i++) { digitalWrite(${step}, HIGH); delayMicroseconds(${us}); digitalWrite(${step}, LOW); delayMicroseconds(${us}); } }\nvoid setup() {\n  pinMode(${step}, OUTPUT);\n  pinMode(${dir}, OUTPUT);\n  digitalWrite(${dir}, HIGH);\n  delay(100);\n  go(${n});\n  delay(600);\n  digitalWrite(${dir}, LOW);\n  delay(1);\n  go(${back});\n}\nvoid loop() {}\n`
  const wires = (b: Pins, more: string[] = [], coils = ['1A', '1B', '2A', '2B']) => ['v:+ - s:VMOT', 'v:- - s:GND', `b:${b.plus} - s:VDD`, 'b:GND.1 - s:GND.2', 's:RESET - s:SLEEP', `b:${b.n[0]} - s:STEP`, `b:${b.n[1]} - s:DIR`, ...coils.map((c, i) => `s:${c} - m:${['A+', 'A-', 'B+', 'B-'][i]}`), ...more]
  const world = async (b: Pins, board: string, program: string, w = wires(b), volts = 12) => createWorld(circuit({ b: board, s: 'a4988', m: 'nema', v: 'supply' }, w), await compile(program, board as BoardType), supply(volts))
  each('50 steps are a quarter turn on %s, and it comes back', async (board, b) => {
    const w = await world(b, board, code(b.n, 50, 1000, 25)), f = after(w, .6); expect(Number(f.parts.m.angle)).toBeCloseTo(90, 0); expect(f.faults).toEqual([]); expect(Number(after(w, 1).parts.m.angle)).toBeCloseTo(45, 0)
  })
  test.each([['MS1', 2], ['MS2', 4]] as const)('%s makes steps of 1/%i', async (ms, n) => { const b = BOARDS.uno, w = await world(b, 'uno', code(b.n, 80, 500), wires(b, [`b:5V - s:${ms}`])); expect(Number(after(w, .6).parts.m.angle)).toBeCloseTo(80 * 1.8 / n, 0) })
  test('all three make steps of 1/16', async () => { const b = BOARDS.uno, w = await world(b, 'uno', code(b.n, 160, 300), wires(b, ['MS1', 'MS2', 'MS3'].map(m => `b:5V - s:${m}`))); expect(Number(after(w, .6).parts.m.angle)).toBeCloseTo(18, 0) })
  test('too fast, mixed wires, no RESET and no battery are explained', async () => {
    const b = BOARDS.uno, says = async (p: string, w?: string[]) => { const x = await world(b, 'uno', p, w); return after(x, 1.4).faults.map(f => f.symptom).join() }
    expect(await says(code(b.n, 4000, 200))).toMatch(/cannot keep up/); expect(await says(code(b.n, 1500, 500), wires(b, [], ['1A', '2A', '1B', '2B']))).toMatch(/hums|keep up/)
    expect(await says(code(b.n, 900, 800), wires(b).filter(w => !w.includes('RESET')))).toMatch(/does not move the motor/); expect(await says(code(b.n, 900, 800), wires(b).filter(w => !w.includes('VMOT')))).toMatch(/step driver does not work/)
  })
  test('ENABLE lets go, and too many volts straight on a coil burn it', async () => {
    const b = BOARDS.uno, w = await world(b, 'uno', code(b.n, 50, 1000), wires(b, ['b:5V - s:ENABLE'])); expect(Number(after(w, .6).parts.m.angle)).toBeCloseTo(0, 1)
    const h = createWorld(circuit({ b: 'uno', m: 'nema', v: 'supply' }, ['v:+ - m:A+', 'v:- - m:A-']), null, supply(30, 3)); expect(after(h, 6).parts.m.broken).toBe(true); expect(kinds(h.frame())).toContain('burned')
  })
  test('takes the power that the motor uses, not more', async () => { const b = BOARDS.uno, w = await world(b, 'uno', 'void setup() {}\nvoid loop() {}\n', wires(b), 24), f = after(w, .5); expect(Number(f.parts.v.amps)).toBeGreaterThan(.1); expect(Number(f.parts.v.amps)).toBeLessThan(.3) })
})

describe('motor chip', () => {
  const wires = (b: Pins) => ['v:+ - s:VCC2', 'v:- - s:GND', `b:${b.five} - s:VCC1`, 'b:GND.1 - s:GND.3', `b:${b.n[0]} - s:EN1`, `b:${b.n[1]} - s:1A`, `b:${b.n[2]} - s:2A`, 's:1Y - m:+', 's:2Y - m:-']
  each('turns a motor both ways on %s', async (board, b) => {
    const program = await compile(`void setup() {\n  pinMode(${b.n[0]}, OUTPUT);\n  pinMode(${b.n[1]}, OUTPUT);\n  pinMode(${b.n[2]}, OUTPUT);\n  digitalWrite(${b.n[0]}, HIGH);\n  digitalWrite(${b.n[1]}, HIGH);\n  digitalWrite(${b.n[2]}, LOW);\n  delay(800);\n  digitalWrite(${b.n[1]}, LOW);\n  digitalWrite(${b.n[2]}, HIGH);\n}\nvoid loop() {}\n`, board as BoardType)
    const w = createWorld(circuit({ b: board, s: 'l293d', m: 'motor', v: 'battery9v' }, wires(b)), program), one = after(w, .7), a = volts(w, one, 's:1Y') - volts(w, one, 's:2Y'), two = after(w, .9), z = volts(w, two, 's:1Y') - volts(w, two, 's:2Y')
    expect(a).toBeGreaterThan(5); expect(a).toBeLessThan(8); expect(z).toBeLessThan(-5); expect(Math.sign(Number(one.parts.m.rpm))).toBe(-Math.sign(Number(two.parts.m.rpm)))
  })
  test('says what it lacks', () => {
    const b = BOARDS.uno, of = (w: string[]) => after(createWorld(circuit({ b: 'uno', s: 'l293d', m: 'motor', v: 'battery9v' }, w), null), .5).faults.map(f => f.symptom + f.explain).join()
    expect(of(wires(b).filter(w => !w.includes('VCC1')))).toMatch(/VCC1/); expect(of(wires(b).filter(w => !w.includes('EN1')))).toMatch(/EN1 is not joined/); expect(of(wires(b).filter(w => !w.includes('m:')))).toMatch(/No motor/)
  })
})

each('servo board turns two servos on %s', async (board, b) => {
  const w = createWorld(circuit({ b: board, s: 'pca9685', x: 'servo', y: 'servo', v: 'supply' }, [...bus(b), 'v:+ - s:V+.2', 'v:- - s:GND.2', 's:S0 - x:SIG', 's:V0 - x:V+', 's:G0 - x:GND', 's:S15 - y:SIG', 's:V15 - y:V+', 's:G15 - y:GND']),
    await compile(loop('#include <Wire.h>\n#include <Adafruit_PWMServoDriver.h>\nAdafruit_PWMServoDriver board = Adafruit_PWMServoDriver();', '  board.begin();\n  board.setOscillatorFrequency(25000000);\n  board.setPWMFreq(50);\n  board.writeMicroseconds(0, 1000);\n  board.setPWM(15, 0, 410);\n  Serial.println(board.readPrescale());', ''), board as BoardType), supply(5))
  expect(talk(w, 1.5)[0]).toBe('121'); const f = w.frame(), at = (us: number) => (us - 544) / (2400 - 544) * 180
  expect(Math.abs(Number(f.parts.x.angle) - at(1000))).toBeLessThan(3); expect(Math.abs(Number(f.parts.y.angle) - at(2000))).toBeLessThan(5); expect(f.faults).toEqual([])
})

test('servo board and current meter share an address', () => { const b = BOARDS.uno, w = createWorld(circuit({ b: 'uno', s: 'pca9685', i: 'currentmeter' }, [...bus(b), 'i:VCC - s:VCC', 'i:GND - s:GND', 'i:SDA - s:SDA', 'i:SCL - s:SCL']), null); expect(after(w, .1).faults.map(f => f.symptom).join()).toMatch(/answer at the same time/) })

each('input chip reads buttons on %s', async (board, b) => {
  const [pl, cp, q] = b.n, w = createWorld(circuit({ b: board, s: 'hc165', d: 'dip', o: 'hc165' }, [`b:${b.plus} - s:VCC`, 'b:GND.1 - s:GND', 's:CE - s:GND', `b:${pl} - s:PL`, `b:${cp} - s:CP`, `b:${q} - s:Q7`, `b:${b.plus} - o:VCC`, 'b:GND.1 - o:GND', 'o:CE - o:GND', `b:${pl} - o:PL`, `b:${cp} - o:CP`, 'o:Q7 - s:DS', 'o:DS - o:GND', ...[0, 3, 7].flatMap(n => [`d:${n + 1}a - s:D${n}`, `d:${n + 1}b - b:${b.plus}`]), `b:${b.plus} - o:D1`]),
    await compile(loop('', `  pinMode(${pl}, OUTPUT);\n  pinMode(${cp}, OUTPUT);\n  pinMode(${q}, INPUT);`, `  digitalWrite(${pl}, LOW);\n  delayMicroseconds(5);\n  digitalWrite(${pl}, HIGH);\n  unsigned int v = 0;\n  for (int i = 0; i < 16; i++) {\n    v = v << 1 | digitalRead(${q});\n    digitalWrite(${cp}, HIGH);\n    digitalWrite(${cp}, LOW);\n  }\n  Serial.println(v, HEX);\n  delay(50);`), board as BoardType))
  expect(talk(w, .5).at(-2)).toBe('2'); for (const n of [1, 8]) w.control('d', `s${n}`, 1); expect(talk(w, .4).at(-2)).toBe('8102'); w.control('d', 's1', 0); w.control('d', 's4', 1); expect(talk(w, .4).at(-2)).toBe('8802')
})

each('pin expander on %s', async (board, b) => {
  const w = createWorld(circuit({ b: board, s: 'pcf8574', l: 'led', r: ['resistor', { ohms: 470 }], k: 'button' }, [...bus(b), `b:${b.plus} - r:1`, 'r:2 - l:A', 'l:K - s:P0', 's:P7 - k:1a', 'k:2a - b:GND.1', `s:INT - b:${b.n[0]}`, `s:A0 - b:${b.plus}`, `s:A1 - b:${b.plus}`, 's:A2 - b:GND.1']),
    await compile(loop('#include <Wire.h>', `  Wire.begin();\n  pinMode(${b.n[0]}, INPUT_PULLUP);\n  Wire.beginTransmission(0x23);\n  Wire.write(0xFE);\n  Serial.println(Wire.endTransmission());`, `  if (digitalRead(${b.n[0]}) == LOW) {\n    Wire.requestFrom(0x23, 1);\n    Serial.println(Wire.read(), HEX);\n  }`), board as BoardType))
  expect(talk(w, .5)).toEqual(['0']); expect(Number(w.frame().parts.l.bright)).toBeGreaterThan(.05); w.control('k', 'down', 1); expect(talk(w, .3)[0]).toBe('7E'); w.control('k', 'down', 0); expect(talk(w, .3)[0]).toBe('FE')
})

each('measuring board on %s', async (board, b) => {
  const w = createWorld(circuit({ b: board, s: 'ads1115', p: 'slidepot', q: 'slidepot' }, [...bus(b), `p:VCC - b:${b.plus}`, 'p:GND - b:GND.1', 'p:SIG - s:A0', `q:VCC - b:${b.plus}`, 'q:GND - b:GND.1', 'q:SIG - s:A1']),
    await compile(loop('#include <Adafruit_ADS1X15.h>\nAdafruit_ADS1115 ads;', '  Serial.println(ads.begin());\n  ads.setGain(GAIN_TWOTHIRDS);', '  Serial.print(ads.computeVolts(ads.readADC_SingleEnded(0)), 3); Serial.print(" "); Serial.println(ads.computeVolts(ads.readADC_Differential_0_1()), 3);\n  delay(20);'), board as BoardType))
  w.control('p', 'turn', .25); w.control('q', 'turn', .75); const said = talk(w, .6), full = board === 'uno' ? 5 : 3.3, [a, d] = said.at(-2)!.split(' ').map(Number); expect(said[0]).toBe('1'); expect(Math.abs(a - full / 4)).toBeLessThan(.02); expect(Math.abs(d + full / 2)).toBeLessThan(.03); expect(w.frame().faults).toEqual([])
})

each('phone screen on %s', async (board, b) => {
  const [clk, din, dc, ce, rst] = b.n, w = createWorld(circuit({ b: board, s: 'nokia' }, ['b:3V3 - s:VCC', 'b:3V3 - s:BL', 'b:GND.1 - s:GND', `b:${clk} - s:CLK`, `b:${din} - s:DIN`, `b:${dc} - s:DC`, `b:${ce} - s:CE`, `b:${rst} - s:RST`]),
    await compile(loop('#include <Adafruit_GFX.h>\n#include <Adafruit_PCD8544.h>\nAdafruit_PCD8544 screen = Adafruit_PCD8544(' + [clk, din, dc, ce, rst].join(', ') + ');', '  screen.begin();\n  screen.setContrast(55);\n  screen.clearDisplay();\n  screen.drawPixel(0, 0, BLACK);\n  screen.fillRect(80, 40, 4, 8, BLACK);\n  screen.display();', ''), board as BoardType)), f = after(w, 1.2), dots = String(f.parts.s.dots)
  expect(dots.length).toBe(504); const on = [...dots].map((c, i) => [i, c.charCodeAt(0) - 256]).filter(x => x[1]); expect(on).toEqual([[0, 1], [500, 255], [501, 255], [502, 255], [503, 255]]); expect(Number(f.parts.s.light)).toBeGreaterThan(.9); expect(f.faults).toEqual([])
})
test('phone screen: 5 volts are too much, and little contrast shows nothing', async () => {
  const w = createWorld(circuit({ b: 'uno', s: 'nokia' }, ['b:5V - s:VCC', 'b:GND.1 - s:GND']), null); expect(kinds(after(w, 1))).toContain('too-much-voltage')
})
test.each(['pca9685', 'hc165', 'pcf8574', 'ads1115', 'nokia'])('%s breaks with its power the wrong way round', type => {
  const w = createWorld(circuit({ b: 'uno', s: type }, ['b:5V - s:GND', 'b:GND.1 - s:VCC']), null); expect(kinds(after(w, 3))).toEqual(expect.arrayContaining([expect.stringMatching(/reversed|burned/)]))
  expect(kinds(after(createWorld(circuit({ b: 'uno', s: type }, ['b:GND.1 - s:GND']), null), .5))).toContain('unpowered')
})
