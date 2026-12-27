import { expect, test, vi } from 'vitest'
import { PARTS } from '../../src/parts'
import { legsAt } from '../../src/model/geometry'
import { buildNets } from '../../src/model/nets'
import { emptyProject, type Project, type Pt } from '../../src/model/types'
import { SPECS } from '../../src/sim/board/specs'
import { UNO, UNO_PINS } from '../../src/parts/uno-layout'

const to = (n: number, pre = '', from = 1) => Array.from({ length: n - from + 1 }, (_, i) => pre + (i + from))
/** The legs of every chip with four gates of two inputs, from 1 to 14 */
const QUAD = ['1A', '1B', '1Y', '2A', '2B', '2Y', 'GND', '3Y', '3A', '3B', '4Y', '4A', '4B', 'VCC']
const PLAN: Record<string, string[]> = {
  uno: [...to(13, '', 0), ...to(5, 'A', 0), '5V', '3V3', 'VIN', 'GND.1', 'GND.2', 'GND.3', 'AREF', 'IOREF', 'RESET'],
  nano: [...to(13, '', 0), ...to(7, 'A', 0), '5V', '3V3', 'VIN', 'GND.1', 'GND.2', 'AREF', 'RESET', 'RESET.2'],
  mega: [...to(53, '', 0), ...to(15, 'A', 0), '5V', '5V.2', '5V.3', '3V3', 'VIN', ...to(5, 'GND.'), 'AREF', 'IOREF', 'RESET'],
  breadboard: [...[...'abcdefghij'].flatMap(r => to(30, r)), ...['tp', 'tn', 'bn', 'bp'].flatMap(r => to(25, r))],
  led: ['A', 'K'], rgbled: ['R', 'K', 'G', 'B'], resistor: ['1', '2'], capacitor: ['1', '2'], inductor: ['1', '2'], diode: ['A', 'K'], ecap: ['+', '-'],
  button: ['1a', '1b', '2a', '2b'], potentiometer: ['VCC', 'SIG', 'GND'], ldr: ['VCC', 'GND', 'DO', 'AO'], ir: ['VCC', 'GND', 'OUT'],
  buzzer: ['+', '-'], speaker: ['LRC', 'BCLK', 'DIN', 'GAIN', 'SD', 'GND', 'VIN'], servo: ['GND', 'V+', 'SIG'], hcsr04: ['VCC', 'TRIG', 'ECHO', 'GND'], dht11: ['VCC', 'DATA', 'GND'],
  battery9v: ['+', '-'], motor: ['+', '-'], supply: ['+', '-'], siggen: ['+', '-'], wordgen: ['VCC', 'GND', 'D7', 'D6', 'D5', 'D4', 'D3', 'D2', 'D1', 'D0', 'CLK'], npn: ['C', 'B', 'E'], pnp: ['C', 'B', 'E'], nmos: ['G', 'D', 'S'], pmos: ['G', 'D', 'S'],
  opamp: ['1OUT', '1IN-', '1IN+', 'V-', '2IN+', '2IN-', '2OUT', 'V+'], relay: ['VCC', 'GND', 'IN', 'COM', 'NO', 'NC'],
  esp32: ['VIN', '3V3', 'EN', 'GND.1', 'GND.2', ...['1', '2', '3', '4', '5', '12', '13', '14', '15', '16', '17', '18', '19', '21', '22', '23', '25', '26', '27', '32', '33', '34', '35', '36', '39']],
  esp8266: [...to(8, 'D', 0), 'A0', 'RX', 'TX', 'VIN', '3V3', '3V3.2', '3V3.3', ...to(4, 'GND.'), 'EN', 'RST', 'CLK', 'CMD', ...to(3, 'SD', 0), 'RSV.1', 'RSV.2'],
  esp32s3: [...to(21, '', 0), ...to(42, '', 35), ...to(48, '', 43), 'VIN', '3V3', '3V3.2', 'RST', ...to(4, 'GND.')], esp32c3: [...to(10, '', 0), ...to(21, '', 18), 'VIN', 'VIN.2', '3V3', '3V3.2', 'RST', ...to(10, 'GND.')],
  lcd1602: ['GND', 'VCC', 'SDA', 'SCL'], oled: ['GND', 'VCC', 'SCL', 'SDA'], sevenseg: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'DP', 'COM.1', 'COM.2'], switch: ['1', '2', '3'],
  pir: ['VCC', 'OUT', 'GND'], soil: ['GND', 'VCC', 'AO'], gas: ['VCC', 'GND', 'DO', 'AO'], lm35: ['VCC', 'OUT', 'GND'],
  l298n: ['12V', 'GND', '5V', 'ENA', 'IN1', 'IN2', 'IN3', 'IN4', 'ENB', 'OUT1', 'OUT2', 'OUT3', 'OUT4'],
  keypad: [...to(4, 'R'), ...to(4, 'C')], remote: ['OUT', 'GND', 'VCC'], lcd16: ['VSS', 'VDD', 'V0', 'RS', 'RW', 'E', ...to(7, 'D', 0), 'A', 'K'], neopixel: ['GND', 'DIN', '5V', 'GND.2', 'DOUT', '5V.2'],
  matrix: ['VCC', 'GND', 'DIN', 'CS', 'CLK'], stepper: [...to(4, 'IN'), 'GND', 'VCC'], bluetooth: ['EN', 'VCC', 'GND', 'TXD', 'RXD', 'STATE'],
  joystick: ['GND', '5V', 'VRx', 'VRy', 'SW'], fourdigit: ['CLK', 'DIO', 'VCC', 'GND'], rtc: ['32K', 'SQW', 'SCL', 'SDA', 'VCC', 'GND'], rfid: ['SDA', 'SCK', 'MOSI', 'MISO', 'IRQ', 'GND', 'RST', '3V3'],
  hc595: ['QB', 'QC', 'QD', 'QE', 'QF', 'QG', 'QH', 'GND', 'QHS', 'SRCLR', 'SRCLK', 'RCLK', 'OE', 'SER', 'QA', 'VCC'], sdcard: ['GND', 'VCC', 'MISO', 'MOSI', 'SCK', 'CS'],
  encoder: ['CLK', 'DT', 'SW', 'VCC', 'GND'], dht22: ['VCC', 'DATA', 'GND'], touch: ['GND', 'SIG', 'VCC'], sound: ['VCC', 'GND', 'DO', 'AO'], flame: ['VCC', 'GND', 'DO', 'AO'], rain: ['VCC', 'GND', 'DO', 'AO'],
  timer555: ['GND', 'TRIG', 'OUT', 'RESET', 'CTRL', 'THR', 'DIS', 'VCC'], hc04: ['1A', '1Y', '2A', '2Y', '3A', '3Y', 'GND', '4Y', '4A', '5Y', '5A', '6Y', '6A', 'VCC'],
  hc02: ['1Y', '1A', '1B', '2Y', '2A', '2B', 'GND', '3A', '3B', '3Y', '4A', '4B', '4Y', 'VCC'],
  hc74: ['1CLR', '1D', '1CLK', '1PRE', '1Q', '1NQ', 'GND', '2NQ', '2Q', '2PRE', '2CLK', '2D', '2CLR', 'VCC'],
  hc73: ['1CLK', '1CLR', '1K', 'VCC', '2CLK', '2CLR', '2J', '2NQ', '2Q', '2K', 'GND', '1Q', '1NQ', '1J'],
  hc161: ['CLR', 'CLK', 'A', 'B', 'C', 'D', 'ENP', 'GND', 'LOAD', 'ENT', 'QD', 'QC', 'QB', 'QA', 'RCO', 'VCC'],
  hc283: ['S1', 'B1', 'A1', 'S0', 'A0', 'B0', 'CIN', 'GND', 'COUT', 'S3', 'B3', 'A3', 'S2', 'A2', 'B2', 'VCC'],
  cd4017: ['Q5', 'Q1', 'Q0', 'Q2', 'Q6', 'Q7', 'Q3', 'GND', 'Q8', 'Q4', 'Q9', 'CO', 'INH', 'CLK', 'RST', 'VCC'],
  cd4511: ['B', 'C', 'LT', 'BL', 'LE', 'D', 'A', 'GND', 'QE', 'QD', 'QC', 'QB', 'QA', 'QG', 'QF', 'VCC'],
  pcf8574: ['A0', 'A1', 'A2', 'P0', 'P1', 'P2', 'P3', 'GND', 'P4', 'P5', 'P6', 'P7', 'INT', 'SCL', 'SDA', 'VCC'],
  hilo: ['VCC', 'GND', 'OUT'], clock: ['VCC', 'GND', 'OUT'], switches8: ['VCC', 'GND', ...to(7, 'D', 0)], ledbar: [...to(10, 'A'), ...to(10, 'K')],
  breadboard63: [...[...'abcdefghij'].flatMap(r => to(63, r)), ...['tp', 'tn', 'bn', 'bp'].flatMap(r => to(50, r))],
  hc08: QUAD, hc32: QUAD, hc00: QUAD, hc86: QUAD, zener: ['A', 'K'], reg7805: ['IN', 'GND', 'OUT'], lm317: ['ADJ', 'OUT', 'IN'],
  tilt: ['VCC', 'GND', 'SCL', 'SDA', 'XDA', 'XCL', 'AD0', 'INT'],
  ds18b20: ['DQ', 'VCC', 'GND'], bme280: ['VCC', 'GND', 'SCL', 'SDA'], lightmeter: ['VCC', 'GND', 'SCL', 'SDA', 'ADDR'], currentmeter: ['VCC', 'GND', 'SCL', 'SDA', 'VIN-', 'VIN+'], thermistor: ['AO', 'VCC', 'GND'], magnet: ['OUT', 'VCC', 'GND'], pulse: ['SIG', 'VCC', 'GND'], water: ['SIG', 'VCC', 'GND'], vibration: ['VCC', 'GND', 'DO'], force: ['1', '2'], gps: ['VCC', 'RX', 'TX', 'GND'],
  loadcell: ['GND', 'DT', 'SCK', 'VCC'], slidepot: ['GND', 'SIG', 'VCC'], dip: [...to(8, '').map(n => n + 'a'), ...to(8, '').map(n => n + 'b')], lcd2004: ['GND', 'VCC', 'SDA', 'SCL'], neoring: ['GND', 'DIN', '5V', 'DOUT'],
  nema: ['A+', 'A-', 'B+', 'B-'], a4988: ['ENABLE', 'MS1', 'MS2', 'MS3', 'RESET', 'SLEEP', 'STEP', 'DIR', 'VMOT', 'GND', '2B', '2A', '1A', '1B', 'VDD', 'GND.2'], l293d: ['EN1', '1A', '1Y', 'GND', 'GND.2', '2Y', '2A', 'VCC2', 'EN2', '3A', '3Y', 'GND.3', 'GND.4', '4Y', '4A', 'VCC1'],
  hc165: ['PL', 'CP', 'D4', 'D5', 'D6', 'D7', 'Q7N', 'GND', 'Q7', 'DS', 'D0', 'D1', 'D2', 'D3', 'CE', 'VCC'], ads1115: ['VCC', 'GND', 'SCL', 'SDA', 'ADDR', 'ALRT', 'A0', 'A1', 'A2', 'A3'],
  pca9685: ['GND', 'OE', 'SCL', 'SDA', 'VCC', 'V+', 'V+.2', 'GND.2', ...['S', 'V', 'G'].flatMap(l => Array.from({ length: 16 }, (_, i) => l + i))], nokia: ['RST', 'CE', 'DC', 'DIN', 'CLK', 'VCC', 'BL', 'GND'],
}
const all = Object.values(PARTS), bread = PARTS.breadboard, holeAt = (id: string) => bread.pins.find(p => p.id === id)!.at
const table = (): Project => ({ ...emptyProject(), parts: [{ id: 'bb', type: 'breadboard', at: [0, 0], rot: 0 }] })

test('every type and pin id in the plan exists exactly once', () => {
  expect(Object.keys(PARTS).sort()).toEqual(Object.keys(PLAN).sort())
  for (const d of all) expect(d.pins.map(p => p.id).sort(), d.type).toEqual([...PLAN[d.type]].sort())
})

test('pins, anchors and grab areas are inside the drawing, and no two pins share a place', () => {
  for (const d of all) {
    const inside = ([x, y]: Pt) => x >= 0 && y >= 0 && x <= d.size[0] && y <= d.size[1]
    for (const p of d.pins) expect(inside(p.at), `${d.type} ${p.id}`).toBe(true)
    for (const g of d.grab ?? []) { expect(inside(g.at)).toBe(true); expect(d.controls.map(c => c.id)).toContain(g.control) }
    expect(new Set(d.pins.map(p => p.at.join())).size, d.type).toBe(d.pins.length)
    if (d.mount !== 'base') expect(d.anchor, d.type).toEqual(d.pins[0].at)
  }
})

test('legs are whole holes apart', () => {
  for (const d of all.filter(d => d.mount !== 'base')) for (const p of d.pins) for (const i of [0, 1])
    expect(Number.isInteger(p.at[i] - d.anchor[i]), `${d.type} ${p.id}`).toBe(true)
})

// A sensible place for each, and the holes the legs should fill there
const QUAD_HOLES: [string, Record<string, string>] = ['e10', { '1A': 'e10', '1B': 'e11', '1Y': 'e12', '2A': 'e13', '2B': 'e14', '2Y': 'e15', GND: 'e16', '3Y': 'f16', '3A': 'f15', '3B': 'f14', '4Y': 'f13', '4A': 'f12', '4B': 'f11', VCC: 'f10' }]
const PLACES: Record<string, [first: string, holes: Record<string, string>]> = {
  nano: ['h3', Object.fromEntries(PARTS.nano.pins.map((q, i) => [q.id, `${i < 15 ? 'h' : 'd'}${i % 15 + 3}`]))],
  led: ['a10', { A: 'a10', K: 'a11' }], rgbled: ['a10', { R: 'a10', K: 'a11', G: 'a12', B: 'a13' }],
  button: ['f10', { '1a': 'f10', '1b': 'e10', '2a': 'f12', '2b': 'e12' }], potentiometer: ['a10', { GND: 'a10', SIG: 'a12', VCC: 'a14' }],
  ldr: ['a5', { VCC: 'a5', GND: 'a6', DO: 'a7', AO: 'a8' }], ir: ['a5', { VCC: 'a5', GND: 'a6', OUT: 'a7' }],
  hcsr04: ['a10', { VCC: 'a10', TRIG: 'a11', ECHO: 'a12', GND: 'a13' }], dht11: ['a5', { VCC: 'a5', DATA: 'a6', GND: 'a7' }],
  speaker: ['a5', { LRC: 'a5', BCLK: 'a6', DIN: 'a7', GAIN: 'a8', SD: 'a9', GND: 'a10', VIN: 'a11' }],
  buzzer: ['a5', { '+': 'a5', '-': 'a8' }], ecap: ['a5', { '+': 'a5', '-': 'a6' }],
  npn: ['a5', { C: 'a5', B: 'a6', E: 'a7' }], pnp: ['a5', { C: 'a5', B: 'a6', E: 'a7' }], nmos: ['a5', { G: 'a5', D: 'a6', S: 'a7' }], pmos: ['a5', { G: 'a5', D: 'a6', S: 'a7' }],
  // Eight chips with their legs in the order of the maker: along row e, and back along row f
  ...Object.fromEntries(['hc02', 'hc74', 'hc73', 'hc161', 'hc283', 'cd4017', 'cd4511', 'pcf8574'].map((t): [string, [string, Record<string, string>]] => { const ids = PLAN[t], n = ids.length / 2; return [t, ['e10', Object.fromEntries(ids.map((q, i) => [q, i < n ? `e${10 + i}` : `f${10 + 2 * n - 1 - i}`]))]] })),
  ledbar: ['e10', Object.fromEntries(to(10, '').flatMap(n => [[`A${n}`, `e${+n + 9}`], [`K${n}`, `f${+n + 9}`]]))],
  hilo: ['a5', { VCC: 'a5', GND: 'a6', OUT: 'a7' }], clock: ['a5', { VCC: 'a5', GND: 'a6', OUT: 'a7' }],
  switches8: ['a5', Object.fromEntries(['VCC', 'GND', 'D7', 'D6', 'D5', 'D4', 'D3', 'D2', 'D1', 'D0'].map((q, i) => [q, `a${5 + i}`]))],
  hc595: ['e10', { QB: 'e10', QC: 'e11', QD: 'e12', QE: 'e13', QF: 'e14', QG: 'e15', QH: 'e16', GND: 'e17', QHS: 'f17', SRCLR: 'f16', SRCLK: 'f15', RCLK: 'f14', OE: 'f13', SER: 'f12', QA: 'f11', VCC: 'f10' }],
  timer555: ['e10', { GND: 'e10', TRIG: 'e11', OUT: 'e12', RESET: 'e13', CTRL: 'f13', THR: 'f12', DIS: 'f11', VCC: 'f10' }], hc04: ['e10', { '1A': 'e10', '1Y': 'e11', '2A': 'e12', '2Y': 'e13', '3A': 'e14', '3Y': 'e15', GND: 'e16', '4Y': 'f16', '4A': 'f15', '5Y': 'f14', '5A': 'f13', '6Y': 'f12', '6A': 'f11', VCC: 'f10' }],
  hc08: QUAD_HOLES, hc32: QUAD_HOLES, hc00: QUAD_HOLES, hc86: QUAD_HOLES,
  reg7805: ['a5', { IN: 'a5', GND: 'a6', OUT: 'a7' }], lm317: ['a5', { ADJ: 'a5', OUT: 'a6', IN: 'a7' }],
  opamp: ['e10', { '1OUT': 'e10', '1IN-': 'e11', '1IN+': 'e12', 'V-': 'e13', '2IN+': 'f13', '2IN-': 'f12', '2OUT': 'f11', 'V+': 'f10' }],
  sevenseg: ['d10', { E: 'd10', D: 'd11', 'COM.1': 'd12', C: 'd13', DP: 'd14', G: 'h10', F: 'h11', 'COM.2': 'h12', A: 'h13', B: 'h14' }],
  switch: ['a5', { 1: 'a5', 2: 'a6', 3: 'a7' }], pir: ['a5', { VCC: 'a5', OUT: 'a6', GND: 'a7' }], soil: ['a5', { GND: 'a5', VCC: 'a6', AO: 'a7' }],
  gas: ['a5', { VCC: 'a5', GND: 'a6', DO: 'a7', AO: 'a8' }], lm35: ['a5', { VCC: 'a5', OUT: 'a6', GND: 'a7' }],
  encoder: ['a5', { CLK: 'a5', DT: 'a6', SW: 'a7', VCC: 'a8', GND: 'a9' }], dht22: ['a5', { VCC: 'a5', DATA: 'a6', GND: 'a7' }], touch: ['a5', { GND: 'a5', SIG: 'a6', VCC: 'a7' }],
  sound: ['a5', { VCC: 'a5', GND: 'a6', DO: 'a7', AO: 'a8' }], flame: ['a5', { VCC: 'a5', GND: 'a6', DO: 'a7', AO: 'a8' }], rain: ['a5', { VCC: 'a5', GND: 'a6', DO: 'a7', AO: 'a8' }],
  tilt: ['a5', { VCC: 'a5', GND: 'a6', SCL: 'a7', SDA: 'a8', XDA: 'a9', XCL: 'a10', AD0: 'a11', INT: 'a12' }],
  ds18b20: ['a5', { 'DQ': 'a5', 'VCC': 'a6', 'GND': 'a7' }],
  bme280: ['a5', { 'VCC': 'a5', 'GND': 'a6', 'SCL': 'a7', 'SDA': 'a8' }],
  lightmeter: ['a5', { 'VCC': 'a5', 'GND': 'a6', 'SCL': 'a7', 'SDA': 'a8', 'ADDR': 'a9' }],
  currentmeter: ['a5', { 'VCC': 'a5', 'GND': 'a6', 'SCL': 'a7', 'SDA': 'a8', 'VIN-': 'a9', 'VIN+': 'a10' }],
  thermistor: ['a5', { 'AO': 'a5', 'VCC': 'a6', 'GND': 'a7' }],
  magnet: ['a5', { 'OUT': 'a5', 'VCC': 'a6', 'GND': 'a7' }],
  pulse: ['a5', { 'SIG': 'a5', 'VCC': 'a6', 'GND': 'a7' }],
  water: ['a5', { 'SIG': 'a5', 'VCC': 'a6', 'GND': 'a7' }],
  vibration: ['a5', { 'VCC': 'a5', 'GND': 'a6', 'DO': 'a7' }],
  force: ['a5', { '1': 'a5', '2': 'a6' }],
  l293d: ['e10', Object.fromEntries([['EN1', '1A', '1Y', 'GND', 'GND.2', '2Y', '2A', 'VCC2'], ['VCC1', '4A', '4Y', 'GND.4', 'GND.3', '3Y', '3A', 'EN2']].flatMap((r, k) => r.map((q, i) => [q, 'ef'[k] + (i + 10)])))],
  hc165: ['e10', Object.fromEntries([['PL', 'CP', 'D4', 'D5', 'D6', 'D7', 'Q7N', 'GND'], ['VCC', 'CE', 'D3', 'D2', 'D1', 'D0', 'DS', 'Q7']].flatMap((r, k) => r.map((q, i) => [q, 'ef'[k] + (i + 10)])))],
  a4988: ['d10', Object.fromEntries([['ENABLE', 'MS1', 'MS2', 'MS3', 'RESET', 'SLEEP', 'STEP', 'DIR'], ['VMOT', 'GND', '2B', '2A', '1A', '1B', 'VDD', 'GND.2']].flatMap((r, k) => r.map((q, i) => [q, 'dg'[k] + (i + 10)])))],
  ads1115: ['a5', Object.fromEntries(['VCC', 'GND', 'SCL', 'SDA', 'ADDR', 'ALRT', 'A0', 'A1', 'A2', 'A3'].map((q, i) => [q, 'a' + (i + 5)]))],
  gps: ['a5', { 'VCC': 'a5', 'RX': 'a6', 'TX': 'a7', 'GND': 'a8' }],
  slidepot: ['a5', { GND: 'a5', SIG: 'a9', VCC: 'a13' }], dip: ['e10', Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].flatMap(n => [[`${n}a`, `e${n + 9}`], [`${n}b`, `f${n + 9}`]]))],
}
test('legs land in the expected holes', () => {
  expect(Object.keys(PLACES).sort()).toEqual(all.filter(d => d.mount === 'legs').map(d => d.type).sort())
  for (const [type, [first, holes]] of Object.entries(PLACES))
    expect(legsAt(table(), PARTS, type, holeAt(first), 0), type).toEqual(Object.fromEntries(Object.entries(holes).map(([p, h]) => [p, `bb:${h}`])))
})

test('breadboard columns, lines and part insides are joined correctly', () => {
  const p = table()
  p.parts.push({ id: 'b', type: 'button', leads: legsAt(p, PARTS, 'button', holeAt('f10'), 0)! }, { id: 'uno', type: 'uno', at: [40, 0] })
  const n = buildNets(p, PARTS)
  const yes = [['a1', 'e1'], ['f30', 'j30'], ['tp1', 'tp25'], ['tn1', 'tn25'], ['bn1', 'bn25'], ['bp1', 'bp25'], ['a10', 'j10'], ['a12', 'j12']]
  const no = [['e1', 'f1'], ['a1', 'a2'], ['tp1', 'tn1'], ['tp1', 'bp1'], ['tn1', 'bn1'], ['a10', 'a12'], ['a11', 'j11'], ['bp1', 'a1']]
  for (const [a, b] of yes) expect(n.joined(`bb:${a}`, `bb:${b}`), a + b).toBe(true)
  for (const [a, b] of no) expect(n.joined(`bb:${a}`, `bb:${b}`), a + b).toBe(false)
  expect(n.joined('uno:GND.1', 'uno:GND.3')).toBe(true)
  expect(n.joined('uno:GND.1', 'uno:5V')).toBe(false)
  expect(new Set(bread.pins.filter(q => q.hole).map(q => n.of(`bb:${q.id}`))).size).toBe(60 + 4 - 2)
})

test('boards have a code pin where the drawing has one, and joined pins are really joined', () => {
  for (const type of ['uno', 'nano', 'mega', 'esp32', 'esp8266', 'esp32s3', 'esp32c3']) for (const pin of SPECS[type as 'uno'].pins) expect(PARTS[type].pins.map(p => p.id), type).toContain(pin)
  const n = buildNets({ ...emptyProject(), parts: [{ id: 'e', type: 'esp8266', at: [0, 0] }] }, PARTS)
  expect(n.joined('e:3V3', 'e:3V3.3')).toBe(true); expect(n.joined('e:GND.1', 'e:GND.4')).toBe(true); expect(n.joined('e:VIN', 'e:3V3')).toBe(false)
  for (const [type, grounds] of [['esp32s3', 4], ['esp32c3', 10]] as const) { const m = buildNets({ ...emptyProject(), parts: [{ id: 'e', type, at: [0, 0] }] }, PARTS); expect(m.joined('e:3V3', 'e:3V3.2')).toBe(true); expect(m.joined('e:VIN', 'e:3V3')).toBe(false); expect(m.joined('e:GND.1', `e:GND.${grounds}`)).toBe(true) }
})

test('the board matches the agreed layout', () => {
  expect(UNO.size).toEqual([270, 210])
  expect(UNO.lights).toEqual({ L: { x: 109, y: 43, w: 10, h: 6 }, TX: { x: 109, y: 55, w: 10, h: 6 }, RX: { x: 109, y: 67, w: 10, h: 6 }, ON: { x: 221, y: 43, w: 10, h: 6 } })
  expect([UNO.reset, UNO.usb, UNO.usbChip, UNO.regulator, UNO.crystal, UNO.mainChip, UNO.progHeader, UNO.power, UNO.logo].map(b => [b.x, b.y, b.w, b.h])).toEqual(
    [[16, 9, 19, 19], [0, 36, 58, 44], [75, 46, 19, 24], [58, 90, 30, 23], [101, 118, 13, 32], [124, 119, 124, 38], [231, 80, 21, 31], [0, 142, 50, 38], [135, 80, 74, 16]])
  expect(UNO_PINS['13']).toEqual([114, 10]); expect(UNO_PINS['0']).toEqual([250, 10]); expect(UNO_PINS.A5).toEqual([250, 200])
})
test('a search for a plain word finds the chips and the regulators', async () => {
  vi.stubGlobal('document', { baseURI: 'http://localhost/', addEventListener() {} }); const { searchParts } = await import('../../src/editor/PartsDrawer')
  const found = (text: string) => searchParts(Object.values(PARTS), text).map(d => d.type), gates = ['hc08', 'hc32', 'hc04', 'hc00', 'hc86']
  for (const w of ['ic', 'chip']) expect(found(w)).toEqual(expect.arrayContaining(['timer555', ...gates, 'opamp', 'hc595', 'reg7805', 'lm317']))
  expect(found('gate').slice(0, 5).sort()).toEqual([...gates].sort()); expect(found('timer')[0]).toBe('timer555'); expect(found('555')).toEqual(['timer555']); expect(found('voltage')).toEqual(expect.arrayContaining(['reg7805', 'lm317', 'zener']))
})
