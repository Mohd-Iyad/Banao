// The parts that measure, and the big screen, ring, light bar and switches, each worked by a real compiled program
import { beforeAll, describe, expect, test } from 'vitest'
import type { BoardType } from '../../src/compiler/boards'
import { MODELS } from '../../src/parts/models'
import { crc8, numberOf } from '../../src/parts/models/one-wire'
import { words } from '../../src/parts/models/gps'
import { nodeCompile } from '../../tools/precompile'
import { after, circuit, createWorld, kinds, run, volts } from './kit'

const compile = async (code: string, board: BoardType) => { const r = await nodeCompile(code, board); if (!r.ok) throw Error(JSON.stringify(r.problems)); return r.program }
beforeAll(async () => { await compile('void setup() {}\nvoid loop() {}\n', 'uno') }, 60_000)
type Pins = { sda: string; scl: string; plus: string; pin: string; ck: string; an: string; full: number }
const BOARDS: Record<string, Pins> = { uno: { sda: 'A4', scl: 'A5', plus: '5V', pin: '3', ck: '4', an: 'A0', full: 1023 }, esp32: { sda: '21', scl: '22', plus: '3V3', pin: '18', ck: '19', an: '34', full: 4095 }, esp8266: { sda: 'D2', scl: 'D1', plus: '3V3', pin: 'D5', ck: 'D6', an: 'A0', full: 1023 } }
const each = test.each(Object.entries(BOARDS))
/** Everything the program has said */
const talk = (w: ReturnType<typeof createWorld>, seconds: number) => { let s = ''; for (let t = 0; t < seconds; t += .1) { run(w, .1); s += w.frame().serial } return s.trim().split(/\r?\n/) }
const power = (b: Pins) => [`b:${b.plus} - s:VCC`, 'b:GND.1 - s:GND'], bus = (b: Pins) => [...power(b), `b:${b.sda} - s:SDA`, `b:${b.scl} - s:SCL`]
const loop = (top: string, start: string, body: string) => `${top}\nvoid setup() {\n  Serial.begin(115200);\n${start}\n}\nvoid loop() {\n${body}\n}\n`

describe('one-wire thermometer', () => {
  const code = (pin: string, more = '') => loop(`#include <OneWire.h>\n#include <DallasTemperature.h>\nOneWire wire(${pin});\nDallasTemperature t(&wire);`, `  t.begin();\n  Serial.println(t.getDeviceCount());${more}`, '  t.requestTemperatures();\n  for (int i = 0; i < 2; i++) { Serial.print(t.getTempCByIndex(i)); Serial.print(" "); }\n  Serial.println();')
  each('two of them share a wire on %s', async (board, b) => {
    const p = circuit({ b: board, s: 'ds18b20', o: 'ds18b20' }, [...power(b), `b:${b.pin} - s:DQ`, `b:${b.plus} - o:VCC`, 'b:GND.1 - o:GND', `b:${b.pin} - o:DQ`]), w = createWorld(p, await compile(code(b.pin), board as BoardType))
    w.control('s', 'temp', -10.5); w.control('o', 'temp', 101); const said = talk(w, 2)
    expect(said[0]).toBe('2'); expect(said[1].trim().split(' ').sort()).toEqual(['-10.50', '101.00'])
    w.control('s', 'temp', 40); expect(talk(w, 2.2).at(-1)!.trim().split(' ')).toContain('40.00'); expect(w.frame().faults).toEqual([])
  })
  test('a rough reading is faster, and nothing on the wire says -127', async () => {
    const b = BOARDS.uno, w = createWorld(circuit({ b: 'uno', s: 'ds18b20' }, [...power(b), 'b:3 - s:DQ']), await compile(code('3', '\n  t.setResolution(9);'), 'uno')); w.control('s', 'temp', 20.9)
    const said = talk(w, 1); expect(said.length).toBeGreaterThan(5); expect(said.at(-2)!.trim()).toBe('20.50 -127.00')
    expect(talk(createWorld(circuit({ b: 'uno', s: 'ds18b20' }, ['b:3 - s:DQ', 'b:GND.1 - s:GND']), await compile(code('3'), 'uno')), 1)[0]).toBe('0')
  })
  test('its number is its own, with the right check byte', () => { const a = numberOf('one'), b = numberOf('two'); expect(a).not.toEqual(b); expect(a[0]).toBe(0x28); expect(crc8(a)).toBe(0); expect(crc8([0x28, 0xff, 0x64, 0x1e, 0x15, 0x16, 0x04])).toBe(crc8([0x28, 0xff, 0x64, 0x1e, 0x15, 0x16, 0x04])) })
})

describe('weather sensor', () => {
  const code = (kind: string) => loop(`#include <Adafruit_${kind}.h>\nAdafruit_${kind} s;`, '  Serial.println(s.begin(0x76));', `  Serial.print(s.readTemperature()); Serial.print(" "); Serial.print(s.readPressure() / 100); ${kind === 'BME280' ? 'Serial.print(" "); Serial.print(s.readHumidity());' : ''} Serial.println(); delay(100);`)
  each('says what the sliders say on %s', async (board, b) => {
    const w = createWorld(circuit({ b: board, s: 'bme280' }, bus(b)), await compile(code('BME280'), board as BoardType))
    expect(talk(w, .6)[0]).toBe('1')
    for (const [temp, hpa, hum] of [[22, 1013, 45], [-40, 300, 0], [85, 1100, 100], [0, 870, 63]]) {
      w.control('s', 'temp', temp); w.control('s', 'hpa', hpa); w.control('s', 'hum', hum); const got = talk(w, .5).at(-2)!.split(' ').map(Number)
      expect(Math.abs(got[0] - temp), 'temp').toBeLessThan(.02); expect(Math.abs(got[1] - hpa), 'hpa').toBeLessThan(.15); expect(Math.abs(got[2] - hum), 'hum').toBeLessThan(.15)
    }
    expect(w.frame().faults).toEqual([])
  })
  test('the BMP280 is another chip, and a wrong address finds nothing', async () => {
    const b = BOARDS.uno, make = (chip: string) => circuit({ b: 'uno', s: ['bme280', { chip }] }, bus(b))
    expect(talk(createWorld(make('bmp280'), await compile(code('BMP280'), 'uno')), .6)).toEqual(expect.arrayContaining(['1', '22.00 1013.00'])); expect(talk(createWorld(make('bmp280'), await compile(code('BME280'), 'uno')), .3)[0]).toBe('0')
    expect(talk(createWorld(make('bme280'), await compile(code('BME280').replace('0x76', ''), 'uno')), .3)[0]).toBe('0')
  })
})

each('light meter on %s', async (board, b) => {
  const program = await compile(loop('#include <Wire.h>\n#include <BH1750.h>\nBH1750 near, far;', '  Wire.begin();\n  near.begin(); far.begin(BH1750::CONTINUOUS_HIGH_RES_MODE, 0x5C);\n  delay(200);', '  Serial.print(near.readLightLevel()); Serial.print(" "); Serial.println(far.readLightLevel()); delay(150);'), board as BoardType)
  const w = createWorld(circuit({ b: board, s: 'lightmeter', f: 'lightmeter' }, [...bus(b), 'f:VCC - s:VCC', 'f:GND - s:GND', 'f:SDA - s:SDA', 'f:SCL - s:SCL', 'f:ADDR - f:VCC']), program), read = (t: number) => talk(w, t).at(-2)!.split(' ').map(Number)
  w.control('s', 'lux', 300); w.control('f', 'lux', 7); let got = read(.9); expect(got[0]).toBeCloseTo(300, 0); expect(Math.abs(got[1] - 7)).toBeLessThan(.6)
  w.control('s', 'lux', 50000); got = read(.6); expect(Math.abs(got[0] - 50000)).toBeLessThan(10); expect(w.frame().faults).toEqual([])
})

each('current meter on %s', async (board, b) => {
  const w = createWorld(circuit({ b: board, s: 'currentmeter', r: ['resistor', { ohms: 100 }] }, [...bus(b), `b:${b.plus} - s:VIN+`, 's:VIN- - r:1', 'r:2 - b:GND.1']), await compile(loop('#include <Adafruit_INA219.h>\nAdafruit_INA219 m;', '  Serial.println(m.begin());', '  Serial.print(m.getBusVoltage_V()); Serial.print(" "); Serial.print(m.getCurrent_mA()); Serial.print(" "); Serial.println(m.getPower_mW()); delay(50);'), board as BoardType))
  const said = talk(w, .6), [v, ma, mw] = said.at(-2)!.split(' ').map(Number), want = b.plus === '5V' ? 5 : 3.3; expect(said[0]).toBe('1')
  expect(Math.abs(v - want)).toBeLessThan(.12); expect(Math.abs(ma - v * 10)).toBeLessThan(.6); expect(Math.abs(mw - v * ma)).toBeLessThan(3); expect(w.frame().faults).toEqual([])
})

each('scale on %s', async (board, b) => {
  const w = createWorld(circuit({ b: board, s: 'loadcell' }, [...power(b), `b:${b.pin} - s:DT`, `b:${b.ck} - s:SCK`]), await compile(loop('#include <HX711.h>\nHX711 scale;', `  scale.begin(${b.pin}, ${b.ck});\n  scale.set_scale(430);\n  scale.tare(3);`, '  Serial.println(scale.get_units(1), 1);'), board as BoardType))
  expect(Math.abs(+talk(w, 1.5).at(-2)!)).toBeLessThan(1); w.control('s', 'grams', 1250); expect(+talk(w, .8).at(-2)!).toBeCloseTo(1250, 0); expect(w.frame().faults).toEqual([])
})

each('GPS on %s', async (board, b) => {
  const port = board === 'esp32' ? '#define port Serial2' : `#include <SoftwareSerial.h>\nSoftwareSerial port(${b.pin}, ${b.ck});`
  const code = loop(`#include <TinyGPSPlus.h>\n${port}\nTinyGPSPlus gps;`, board === 'esp32' ? '  port.begin(9600, SERIAL_8N1, 16, 17);' : '  port.begin(9600);', '  while (port.available()) if (gps.encode(port.read()) && gps.satellites.isUpdated()) {\n    Serial.print(gps.location.lat(), 4); Serial.print(" "); Serial.print(gps.location.lng(), 4); Serial.print(" "); Serial.print(gps.speed.kmph()); Serial.print(" "); Serial.print(gps.satellites.value()); Serial.print(" "); Serial.print(gps.date.year()); Serial.print(" "); Serial.println(gps.failedChecksum());\n  }')
  const w = createWorld(circuit({ b: board, s: 'gps' }, [...power(b), `b:${board === 'esp32' ? 16 : b.pin} - s:TX`]), await compile(code, board as BoardType), { clock: Date.UTC(2026, 11, 25, 10, 30, 0) })
  w.control('s', 'lat', -33.86); w.control('s', 'lng', 151.21); w.control('s', 'kmh', 54); const got = talk(w, 3.6).at(-1)!.split(' ').map(Number)
  expect(got[0]).toBeCloseTo(-33.86, 3); expect(got[1]).toBeCloseTo(151.21, 3); expect(got[2]).toBeCloseTo(54, 0); expect(got.slice(3)).toEqual([8, 2026, 0])
})
test('the GPS sentences are written as they should be', () => {
  expect(words(new Date(Date.UTC(2026, 0, 5, 1, 2, 3)), true, 28.61, -77.21, 0).split('\r\n')[0]).toMatch(/^\$GPRMC,010203\.00,A,2836\.60000,N,07712\.60000,W,0\.000,0\.00,050126,,,A\*[\dA-F]{2}$/)
  expect(words(new Date(), false, 1, 1, 0)).toContain('$GPRMC,,V,')
})

const READ = (pin: string) => loop('', '', `  Serial.println(analogRead(${pin})); delay(20);`)
each('the boards with one voltage on %s', async (board, b) => {
  const program = await compile(READ(b.an), board as BoardType), of = (type: string, out: string, set: Record<string, number>) => { const w = createWorld(circuit({ b: board, s: type }, [...power(b), `s:${out} - b:${b.an}`]), program); for (const [k, v] of Object.entries(set)) w.control('s', k, v); return talk(w, .4).slice(2, -1).map(v => +v / b.full) }
  const mean = (x: number[]) => x.reduce((a, c) => a + c, 0) / x.length
  expect(mean(of('thermistor', 'AO', { temp: 25 }))).toBeCloseTo(.5, 1); expect(mean(of('thermistor', 'AO', { temp: 100 }))).toBeLessThan(.12); expect(mean(of('thermistor', 'AO', { temp: -20 }))).toBeGreaterThan(.88)
  expect(mean(of('water', 'SIG', { level: 0 }))).toBeLessThan(.03); expect(mean(of('water', 'SIG', { level: .5 }))).toBeGreaterThan(.35); expect(mean(of('water', 'SIG', { level: 1 }))).toBeGreaterThan(.6)
})
test('each beat of the heart comes at its time', async () => {
  const w = createWorld(circuit({ b: 'uno', s: 'pulse' }, [...power(BOARDS.uno), 's:SIG - b:A0']), await compile(loop('bool up = false;\nlong last = 0;', '', '  int v = analogRead(A0);\n  if (v > 680 && !up) { up = true; Serial.println(millis() - last); last = millis(); }\n  if (v < 580) up = false;\n  delay(2);'), 'uno'))
  w.control('s', 'bpm', 120); const said = talk(w, 4).slice(2).map(Number); expect(said.length).toBeGreaterThan(4); for (const v of said) expect(Math.abs(v - 500)).toBeLessThan(25)
  w.control('s', 'finger', 0); talk(w, .5); expect(talk(w, 2).join('')).toBe('')
})
test('magnet, shaking and the force pad', () => {
  const u = BOARDS.uno, m = createWorld(circuit({ b: 'uno', s: 'magnet' }, [...power(u), 's:OUT - b:3']), null), at = (w: typeof m, r: 's:OUT' | 's:DO' | 's:2') => volts(w, after(w, .2), r)
  expect(at(m, 's:OUT')).toBeGreaterThan(4.5); m.control('s', 'near', 1); expect(at(m, 's:OUT')).toBeLessThan(.2)
  const v = createWorld(circuit({ b: 'uno', s: 'vibration' }, [...power(u), 's:DO - b:3']), null); expect(at(v, 's:DO')).toBeLessThan(.2); v.control('s', 'shake', 1); const seen = new Set<boolean>(); for (let i = 0; i < 60; i++) { run(v, .003); seen.add(volts(v, v.frame(), 's:DO') > 2.5) } expect(seen.size).toBe(2); v.control('s', 'shake', 0); run(v, .1); expect(at(v, 's:DO')).toBeLessThan(.2)
  const f = createWorld(circuit({ b: 'uno', s: 'force', r: ['resistor', { ohms: 10000 }] }, ['b:5V - s:1', 's:2 - r:1', 'r:2 - b:GND.1', 's:2 - b:A0']), null); expect(at(f, 's:2')).toBeLessThan(.05); f.control('s', 'grams', 100); const soft = at(f, 's:2'); f.control('s', 'grams', 1000); expect(at(f, 's:2')).toBeGreaterThan(soft + 1)
})

each('screen with four lines on %s', async (board, b) => {
  const w = createWorld(circuit({ b: board, s: 'lcd2004' }, [`b:${board === 'uno' ? '5V' : 'VIN'} - s:VCC`, 'b:GND.1 - s:GND', `b:${b.sda} - s:SDA`, `b:${b.scl} - s:SCL`]), await compile('#include <LiquidCrystal_I2C.h>\nLiquidCrystal_I2C lcd(0x27, 20, 4);\nvoid setup() {\n  lcd.init();\n  lcd.backlight();\n  for (int i = 0; i < 4; i++) { lcd.setCursor(i, i); lcd.print("line "); lcd.print(i); }\n  lcd.setCursor(19, 3); lcd.print("X");\n}\nvoid loop() {}\n', board as BoardType)), s = String(after(w, .6).parts.s.text)
  expect(s.length).toBe(80); for (let i = 0; i < 4; i++) expect(s.slice(i * 20, i * 20 + 20)).toBe((' '.repeat(i) + 'line ' + i).padEnd(i === 3 ? 19 : 20) + (i === 3 ? 'X' : ''))
})
test('ring of 16 lights', async () => {
  const w = createWorld(circuit({ b: 'uno', s: 'neoring' }, ['b:5V - s:5V', 'b:GND.1 - s:GND', 'b:6 - s:DIN']), await compile('#include <Adafruit_NeoPixel.h>\nAdafruit_NeoPixel ring(16, 6, NEO_GRB + NEO_KHZ800);\nvoid setup() { ring.begin(); ring.setPixelColor(0, 255, 0, 0); ring.setPixelColor(15, 0, 0, 64); ring.show(); }\nvoid loop() {}\n', 'uno')), s = String(after(w, .3).parts.s.rgb)
  expect(s).toBe('ff0000' + '0'.repeat(14 * 6) + '000040')
})
test('light bar, slider and small switches', () => {
  const g = createWorld(circuit({ b: 'uno', s: 'ledbar', r: ['resistor', { ohms: 220 }], q: ['resistor', { ohms: 1 }] }, ['b:5V - s:A3', 's:K3 - r:1', 'r:2 - b:GND.1', 'b:5V - s:A9', 's:K9 - q:1', 'q:2 - b:GND.1']), null), f = after(g, .3)
  expect(f.parts.s.b3).toBeGreaterThan(.8); expect(f.parts.s.b1).toBe(0); expect(after(g, 2).parts.s).toMatchObject({ b9: 0, broken: true }); expect(kinds(g.frame())).toContain('burned')
  const d = createWorld(circuit({ b: 'uno', s: 'dip', r: ['resistor', { ohms: 1000 }] }, ['b:5V - s:4b', 's:4a - r:1', 'r:2 - b:GND.1']), null); expect(volts(d, after(d, .1), 's:4a')).toBeLessThan(.1); d.control('s', 's4', 1); expect(volts(d, after(d, .1), 's:4a')).toBeGreaterThan(4.9)
  const p = createWorld(circuit({ b: 'uno', s: 'slidepot' }, ['b:5V - s:VCC', 'b:GND.1 - s:GND']), null); p.control('s', 'turn', .25); expect(volts(p, after(p, .1), 's:SIG')).toBeCloseTo(1.25, 1)
})

const WITH_POWER = ['ds18b20', 'bme280', 'lightmeter', 'currentmeter', 'thermistor', 'magnet', 'pulse', 'water', 'vibration', 'gps', 'loadcell', 'lcd2004']
test.each(WITH_POWER)('%s breaks with its power the wrong way round, and can be replaced', type => {
  expect(MODELS[type]).toBeDefined()
  const w = createWorld(circuit({ b: 'uno', s: type }, ['b:5V - s:GND', 'b:GND.1 - s:VCC']), null), f = after(w, 3); expect(kinds(f)).toEqual(expect.arrayContaining([expect.stringMatching(/reversed|burned/)]))
  const none = after(createWorld(circuit({ b: 'uno', s: type }, ['b:GND.1 - s:GND']), null), .5); expect(kinds(none)).toContain('unpowered'); expect(none.parts.s.broken).toBeFalsy()
})
