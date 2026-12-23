// The parts added with the ESP boards, each worked by a real compiled program
import { beforeAll, describe, expect, test } from 'vitest'
import type { BoardType } from '../../src/compiler/boards'
import { nodeCompile } from '../../tools/precompile'
import { after, circuit, createWorld, kinds, run, volts } from './kit'

const compile = async (code: string, board: BoardType) => { const r = await nodeCompile(code, board); if (!r.ok) throw Error(JSON.stringify(r.problems)); return r.program }
const LCD = (more: string) => `#include <Wire.h>\n#include <LiquidCrystal_I2C.h>\nLiquidCrystal_I2C lcd(0x27, 16, 2);\nbyte heart[8] = {0, 10, 31, 31, 14, 4, 0, 0};\nvoid setup() {\n  lcd.init();\n  lcd.backlight();\n  lcd.createChar(1, heart);\n  lcd.setCursor(0, 0);\n  lcd.print("Hello 12");\n  lcd.setCursor(3, 1);\n  lcd.write(byte(1));\n${more}}\nvoid loop() {}\n`
beforeAll(async () => { await compile('void setup() {}\nvoid loop() {}\n', 'uno') }, 60_000)

describe('screen', () => {
  const wires = { uno: ['A4', 'A5', '5V'], esp32: ['21', '22', 'VIN'], esp8266: ['D2', 'D1', 'VIN'] }
  test.each(Object.entries(wires))('%s writes on it', async (board, [sda, scl, plus]) => {
    const p = circuit({ b: board, s: 'lcd1602' }, [`b:${sda} - s:SDA`, `b:${scl} - s:SCL`, `b:${plus} - s:VCC`, 'b:GND.1 - s:GND'])
    const w = createWorld(p, await compile(LCD(''), board as BoardType)), f = after(w, 0.6), s = f.parts.s
    expect(String(s.text)).toBe('Hello 12'.padEnd(16) + '   \ue001'.padEnd(16)); expect(s.light).toBe(true)
    expect(String(s.glyphs).slice(8, 16)).toBe('0avve400'); expect(f.faults).toEqual([])
  })
  test('swapped bus wires, or no power, leave it empty', async () => {
    const program = await compile(LCD(''), 'uno')
    const swapped = after(createWorld(circuit({ b: 'uno', s: 'lcd1602' }, ['b:A5 - s:SDA', 'b:A4 - s:SCL', 'b:5V - s:VCC', 'b:GND.1 - s:GND']), program), 0.5)
    expect(swapped.parts.s).toMatchObject({ text: '', light: false })
    const weak = after(createWorld(circuit({ b: 'uno', s: 'lcd1602' }, ['b:A4 - s:SDA', 'b:A5 - s:SCL', 'b:3V3 - s:VCC', 'b:GND.1 - s:GND']), program), 0.5)
    expect(weak.parts.s.text).toBe(''); expect(kinds(weak)).toContain('unpowered')
  })
  test('clear, scroll and switching the light off work', async () => {
    const w = createWorld(circuit({ b: 'uno', s: 'lcd1602' }, ['b:A4 - s:SDA', 'b:A5 - s:SCL', 'b:5V - s:VCC', 'b:GND.1 - s:GND']), await compile(LCD('  lcd.clear();\n  lcd.print("abc");\n  lcd.scrollDisplayRight();\n  lcd.noBacklight();\n'), 'uno'))
    expect(after(w, 0.5).parts.s).toMatchObject({ text: ' abc'.padEnd(32), light: false })
  })
})

test('number display shows the bars that get electricity', async () => {
  const program = await compile('void setup() {\n  pinMode(2, OUTPUT);\n  pinMode(3, OUTPUT);\n  digitalWrite(2, HIGH);\n}\nvoid loop() {}\n', 'uno')
  const f = after(createWorld(circuit({ b: 'uno', d: 'sevenseg', r1: ['resistor', { ohms: 220 }], r2: ['resistor', { ohms: 220 }] }, ['b:2 - r1:1', 'r1:2 - d:B', 'b:3 - r2:1', 'r2:2 - d:C', 'd:COM.2 - b:GND.1']), program), 0.3)
  expect(f.parts.d.b).toBeGreaterThan(0.6); expect(f.parts.d.c).toBe(0); expect(f.parts.d.a).toBe(0); expect(f.faults).toEqual([])
})

test('slide switch joins the middle leg to one side', () => {
  const w = createWorld(circuit({ b: 'uno', s: 'switch', r: ['resistor', { ohms: 1000 }] }, ['b:5V - s:3', 's:2 - r:1', 'r:2 - b:GND.1']), null)
  expect(volts(w, after(w, 0.1), 's:2')).toBeCloseTo(0, 1); w.control('s', 'right', true); expect(volts(w, after(w, 0.1), 's:2')).toBeCloseTo(5, 1)
})

const READ = (pin: string) => `void setup() { Serial.begin(115200); }\nvoid loop() { Serial.println(analogRead(${pin})); delay(50); }\n`
const last = (s: string) => +s.trim().split('\n').at(-1)!
test('soil, gas and temperature sensors give the numbers they should', async () => {
  const uno = await compile(READ('A0'), 'uno'), esp = await compile(READ('34'), 'esp32')
  const read = (type: string, out: string, board: string, plus: string, control: string, value: number) => { const w = createWorld(circuit({ b: board, s: type }, [`b:${plus} - s:VCC`, 'b:GND.1 - s:GND', `s:${out} - b:${board === 'uno' ? 'A0' : '34'}`]), board === 'uno' ? uno : esp, { controls: { [`s.${control}`]: value } }); return last(after(w, 0.5, 0.2).serial) }
  expect(read('lm35', 'OUT', 'uno', '5V', 'temp', 25) * 5 / 1024 * 100).toBeCloseTo(25, 0)
  expect(read('lm35', 'OUT', 'esp32', 'VIN', 'temp', 25) * 3.3 / 4096 * 100).toBeCloseTo(25, 0)
  expect(read('soil', 'AO', 'esp32', '3V3', 'wet', 0)).toBeGreaterThan(read('soil', 'AO', 'esp32', '3V3', 'wet', 1) + 1500)
  expect(read('gas', 'AO', 'uno', '5V', 'gas', 1)).toBeGreaterThan(read('gas', 'AO', 'uno', '5V', 'gas', 0) + 700)
})

test('motion sensor stays on for three seconds after the last movement', () => {
  const w = createWorld(circuit({ b: 'uno', s: 'pir' }, ['b:5V - s:VCC', 'b:GND.1 - s:GND', 's:OUT - b:2']), null), out = () => volts(w, after(w, 0.2), 's:OUT')
  expect(out()).toBeLessThan(0.1); w.control('s', 'move', true); expect(out()).toBeGreaterThan(3); w.control('s', 'move', false); run(w, 2); expect(out()).toBeGreaterThan(3); run(w, 1.2); expect(out()).toBeLessThan(0.1)
})

test('a buzzer that beeps by itself only needs power', () => {
  const w = createWorld(circuit({ b: 'uno', z: ['buzzer', { kind: 'active' }] }, ['b:5V - z:+', 'b:GND.1 - z:-']), null)
  expect(Number(after(w, 0.2).parts.z.hz)).toBeGreaterThan(1000)
})

test('motor driver turns a motor both ways, and stops it', async () => {
  const program = await compile('void setup() {\n  pinMode(7, OUTPUT);\n  pinMode(8, OUTPUT);\n}\nvoid loop() {\n  digitalWrite(7, HIGH);\n  digitalWrite(8, LOW);\n  delay(1000);\n  digitalWrite(7, LOW);\n  delay(1000);\n  digitalWrite(8, HIGH);\n  delay(1000);\n}\n', 'uno')
  const w = createWorld(circuit({ b: 'uno', d: 'l298n', m: 'motor', bat: 'battery9v' }, ['bat:+ - d:12V', 'bat:- - d:GND', 'd:GND - b:GND.1', 'b:7 - d:IN1', 'b:8 - d:IN2', 'd:OUT1 - m:+', 'd:OUT2 - m:-']), program)
  const f = after(w, 0.9), fast = Number(f.parts.m.rpm); expect(fast).toBeGreaterThan(1000); expect(f.parts.d.on).toBe(true); expect(f.faults).toEqual([])
  expect(Math.abs(Number(after(w, 1.0).parts.m.rpm))).toBeLessThan(fast / 3); expect(Number(after(w, 1.0).parts.m.rpm)).toBeLessThan(-1000)
})

describe('ESP boards in a circuit', () => {
  test('a pin gives 3.3 V, and the light on the ESP8266 is on when its pin is LOW', async () => {
    const code = (pin: string) => `void setup() {\n  pinMode(${pin}, OUTPUT);\n  digitalWrite(${pin}, HIGH);\n}\nvoid loop() {}\n`
    const a = createWorld(circuit({ b: 'esp32', r: ['resistor', { ohms: 1000 }] }, ['b:2 - r:1', 'r:2 - b:GND.1']), await compile(code('2'), 'esp32')), f = after(a, 0.3)
    expect(volts(a, f, 'b:2')).toBeCloseTo(3.2, 1); expect(f.parts.b.L).toBeGreaterThan(0.9)
    expect(after(createWorld(circuit({ b: 'esp8266' }, []), await compile(code('D4'), 'esp8266')), 0.3).parts.b.L).toBe(0)
    expect(after(createWorld(circuit({ b: 'esp8266' }, []), await compile(code('D4').replace('HIGH', 'LOW'), 'esp8266')), 0.3).parts.b.L).toBe(1)
  })
  test('5 V from ECHO is reported, and two resistors solve it', async () => {
    const program = await compile('void setup() {\n  pinMode(5, OUTPUT);\n  pinMode(18, INPUT);\n  Serial.begin(115200);\n}\nvoid loop() {\n  digitalWrite(5, LOW);\n  delayMicroseconds(2);\n  digitalWrite(5, HIGH);\n  delayMicroseconds(10);\n  digitalWrite(5, LOW);\n  long t = pulseIn(18, HIGH);\n  Serial.println(t * 0.0343 / 2);\n  delay(60);\n}\n', 'esp32')
    const common = ['b:VIN - s:VCC', 'b:GND.1 - s:GND', 'b:5 - s:TRIG'], opts = { controls: { 's.cm': 50 } }
    const bad = after(createWorld(circuit({ b: 'esp32', s: 'hcsr04' }, [...common, 's:ECHO - b:18']), program, opts), 1, 0.4)
    expect(bad.faults.find(f => f.kind === 'too-much-voltage')?.explain).toContain('2 kΩ')
    const good = after(createWorld(circuit({ b: 'esp32', s: 'hcsr04', r1: ['resistor', { ohms: 1000 }], r2: ['resistor', { ohms: 2000 }] }, [...common, 's:ECHO - r1:1', 'r1:2 - b:18', 'r1:2 - r2:1', 'r2:2 - b:GND.1']), program, opts), 1, 0.4)
    expect(good.faults).toEqual([]); expect(last(good.serial)).toBeGreaterThan(48); expect(last(good.serial)).toBeLessThan(52)
  })
  test('pins that choose how the board starts', async () => {
    const f = after(createWorld(circuit({ b: 'esp8266' }, ['b:D3 - b:GND.1']), await compile('void setup() { Serial.begin(115200); }\nvoid loop() { Serial.println("x"); delay(50); }\n', 'esp8266')), 0.6, 0.5)
    expect(kinds(f)).toContain('start-pin'); expect(f.serial).toBe('')
  })
  test('listen-only pins and pins that cannot measure are reported', async () => {
    const f = after(createWorld(circuit({ b: 'esp32' }, []), await compile('void setup() { pinMode(34, OUTPUT); }\nvoid loop() { digitalWrite(34, HIGH); analogRead(18); delay(20); }\n', 'esp32')), 0.4)
    expect(f.faults.filter(x => x.kind === 'wrong-pin').map(x => x.at.ref).sort()).toEqual(['b:18', 'b:34'])
  })
  test('a short circuit of 3V3 switches the board off, and 9 V on VIN runs it', () => {
    expect(kinds(after(createWorld(circuit({ b: 'esp32' }, ['b:3V3 - b:GND.1']), null), 0.3))).toContain('short')
    const f = after(createWorld(circuit({ b: 'esp32', bat: 'battery9v' }, ['b:VIN - bat:+', 'b:GND.1 - bat:-']), null), 0.5); expect(f.parts.b).toMatchObject({ on: true, broken: false }); expect(f.faults).toEqual([])
  })
})

describe('the OLED screen', () => {
  const OLED = (more: string) => `#include <SPI.h>\n#include <Wire.h>\n#include <Adafruit_GFX.h>\n#include <Adafruit_SSD1306.h>\n#define SCREEN_WIDTH 128\nAdafruit_SSD1306 display(SCREEN_WIDTH, 64, &Wire, -1);\nvoid setup() {\n  if (!display.begin(SSD1306_SWITCHCAPVCC, 0x3C)) { for (;;); }\n  display.clearDisplay();\n  display.setTextColor(SSD1306_WHITE);\n${more}  display.display();\n}\nvoid loop() {}\n`
  const lit = (s: unknown, x: number, y: number) => (String(s).charCodeAt((y >> 3) * 128 + x) >> (y & 7) & 1) === 1
  const BOARDS = [['uno', 'A4', 'A5', '5V'], ['esp32', '21', '22', '3V3'], ['esp8266', 'D2', 'D1', '3V3']] as const
  test.each(BOARDS)('shows text and shapes on %s', async (board, sda, scl, plus) => {
    const w = createWorld(circuit({ b: board, s: 'oled' }, [`b:${sda} - s:SDA`, `b:${scl} - s:SCL`, `b:${plus} - s:VCC`, 'b:GND.1 - s:GND']), await compile(OLED('  display.drawPixel(127, 63, SSD1306_WHITE);\n  display.drawRect(10, 20, 30, 12, SSD1306_WHITE);\n  display.fillCircle(80, 40, 6, SSD1306_WHITE);\n  display.setCursor(0, 0);\n  display.print("I");\n'), board))
    const f = after(w, 0.6), d = f.parts.s.dots; expect(f.faults).toEqual([]); expect(String(d).length).toBe(1024)
    expect([lit(d, 127, 63), lit(d, 10, 20), lit(d, 39, 31), lit(d, 11, 21), lit(d, 80, 40), lit(d, 74, 40), lit(d, 86, 40), lit(d, 80, 34), lit(d, 73, 40), lit(d, 126, 63)]).toEqual([true, true, true, false, true, true, true, true, false, false])
    expect([lit(d, 2, 0), lit(d, 2, 6), lit(d, 5, 3)]).toEqual([true, true, false])
  })
  test('stays black with swapped wires, a wrong address or no power', async () => {
    const good = ['b:A4 - s:SDA', 'b:A5 - s:SCL', 'b:5V - s:VCC', 'b:GND.1 - s:GND'], code = OLED('  display.fillScreen(SSD1306_WHITE);\n'), run = async (wires: string[], text = code) => after(createWorld(circuit({ b: 'uno', s: 'oled' }, wires), await compile(text, 'uno')), 0.6).parts.s.dots
    expect(String(await run(good)).length).toBe(1024); expect(await run(['b:A5 - s:SDA', 'b:A4 - s:SCL', ...good.slice(2)])).toBe('')
    expect(await run(good, code.replace('0x3C', '0x3D'))).toBe(''); expect(await run([...good.slice(0, 2), good[3]])).toBe('')
  })
})
