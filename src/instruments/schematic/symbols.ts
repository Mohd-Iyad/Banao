// Standard circuit symbols, drawn for Banao. Everything sits on a grid of 10. `face` is the side towards the board: x = 0, and the rest of the symbol goes to the right.
import { type Part, type PropValue, type Ref, ref } from '../../model/types'
import { GATES } from '../../parts/chips'
import type { PartDef } from '../../parts/def'
import { neat } from '../format'

export type Side = 'l' | 'r' | 't' | 'b'
export type Box = [x0: number, y0: number, x1: number, y1: number]
export interface Term { refs: Ref[]; x: number; y: number; side: Side; name?: string }
export interface Text { s: string; x: number; y: number; anchor: 'start' | 'middle' | 'end'; kind: 'name' | 'value' | 'pin' }
export interface Shape { art: string; turn: string; body: Box; texts: Text[]; terms: Term[] }

export const CHAR = 7.4, LINE = 16
export const textBox = (t: Text): Box => { const w = t.s.length * CHAR, x = t.anchor === 'start' ? t.x : t.anchor === 'end' ? t.x - w : t.x - w / 2; return [x, t.y - 12, x + w, t.y + 4] }

const NAMES: Record<string, string> = {
  uno: 'Uno board', led: 'LED', rgbled: 'RGB LED', resistor: 'Resistor', button: 'Button', potentiometer: 'Knob', ldr: 'Light sensor', ir: 'Infrared sensor', buzzer: 'Buzzer', servo: 'Servo', hcsr04: 'Distance sensor', dht11: 'DHT11 sensor',
  battery9v: 'Battery', supply: 'Power supply', motor: 'Motor', relay: 'Relay', npn: 'NPN transistor', pnp: 'PNP transistor', nmos: 'MOSFET (N)', pmos: 'MOSFET (P)', diode: 'Diode', capacitor: 'Capacitor', ecap: 'Capacitor', inductor: 'Coil', opamp: 'Op-amp',
  nano: 'Nano board', mega: 'Mega board', esp32: 'ESP32 board', esp8266: 'ESP8266 board', esp32s3: 'ESP32-S3 board', esp32c3: 'ESP32-C3 board', lcd1602: 'Screen', oled: 'OLED screen', sevenseg: 'Number display', switch: 'Switch', pir: 'Motion sensor', soil: 'Soil sensor', gas: 'Gas sensor', lm35: 'LM35 sensor', l298n: 'Motor driver',
  keypad: 'Keypad', remote: 'IR receiver', lcd16: 'Screen', neopixel: 'Light stick', matrix: 'Dot display', stepper: 'Stepper motor', bluetooth: 'Bluetooth',
  siggen: 'Signal generator', wordgen: 'Word generator', joystick: 'Joystick', fourdigit: 'Number display', rtc: 'Clock', rfid: 'Card reader', tilt: 'Tilt sensor', hc595: 'Shift register', sdcard: 'SD card', encoder: 'Clicking knob', dht22: 'DHT22 sensor', touch: 'Touch sensor', sound: 'Sound sensor', speaker: 'Speaker', flame: 'Flame sensor', rain: 'Rain sensor',
  ds18b20: 'DS18B20', bme280: 'Weather sensor', lightmeter: 'Light meter', currentmeter: 'Current meter', thermistor: 'Heat sensor', magnet: 'Magnet sensor', pulse: 'Heartbeat', water: 'Water sensor', vibration: 'Shake sensor', force: 'Force pad', gps: 'GPS', loadcell: 'Scale', slidepot: 'Slider', dip: 'Switches', lcd2004: 'Screen', neoring: 'Light ring',
  nema: 'Stepper motor', a4988: 'Step driver', l293d: 'L293D', pca9685: 'Servo board', hc165: '74HC165', ads1115: 'Measuring board', nokia: 'Phone screen',
  hc02: 'NOR gates', hc74: 'D flip-flops', hc73: 'JK flip-flops', hc161: 'Counter', cd4017: 'Ten-step counter', cd4511: 'Display driver', hc283: 'Adder', pcf8574: 'Pin expander', hilo: 'Switch', switches8: 'Eight switches', clock: 'Clock', ledbar: 'LED bar',
  zener: 'Zener diode', timer555: '555 timer', hc08: 'AND gates', hc32: 'OR gates', hc04: 'NOT gates', hc00: 'NAND gates', hc86: 'XOR gates', reg7805: '5 V regulator', lm317: 'Regulator',
}
/** "LED", or "LED 2" when there are more */
export function nameOf(parts: Part[], part: Part, def?: PartDef): string {
  const same = parts.filter(p => p.type === part.type), name = Object.hasOwn(NAMES, part.type) ? NAMES[part.type] : (def?.name ?? 'Unknown part').slice(0, 18)
  return same.length > 1 ? `${name} ${same.indexOf(part) + 1}` : name
}
const setting = (part: Part, def: PartDef | undefined, id: string): PropValue | undefined => part.props?.[id] ?? def?.props.find(p => p.id === id)?.default
export function valueOf(part: Part, def?: PartDef): string {
  const n = (id: string) => Number(setting(part, def, id))
  switch (part.type) {
    case 'resistor': case 'potentiometer': return neat(n('ohms'), 'Ω')
    case 'capacitor': case 'ecap': return neat(n('uF') * 1e-6, 'F')
    case 'inductor': return neat(n('mH') * 1e-3, 'H')
    case 'battery9v': return '9 V'
    case 'zener': return `${setting(part, def, 'volts')} V`
    case 'led': { const c = String(setting(part, def, 'color')); return c[0].toUpperCase() + c.slice(1) }
    default: return ''
  }
}

const p = (d: string, cls = '') => `<path d="${d}"${cls && ` class="${cls}"`}/>`
const arrow = (x: number, y: number, dx: number, dy: number) => { const l = Math.hypot(dx, dy), u = dx / l, v = dy / l; return `M${x - dx} ${y - dy}L${x} ${y}M${x - 6 * u + 3.4 * v} ${y - 6 * v - 3.4 * u}L${x} ${y}L${x - 6 * u - 3.4 * v} ${y - 6 * v + 3.4 * u}` }
/** Symbols with two ends, lying from 0,0 to 60,0. `tall`: how far they reach to each side. */
const TWO: Record<string, { art: string; tall: number; ends: [string[], string[]]; letter?: string }> = {
  resistor: { tall: 8, ends: [['1'], ['2']], art: p('M0 0H14l3 -7l5.5 14l5.5 -14l5.5 14l5.5 -14l5.5 14l2.5 -7H60') },
  led: { tall: 24, ends: [['A'], ['K']], art: p('M0 0H22M38 0H60M38 -10V10') + p('M22 -10L38 0L22 10z', 'fill') + p(arrow(36, -23, 7, -9) + arrow(44, -19, 7, -9)) },
  diode: { tall: 10, ends: [['A'], ['K']], art: p('M0 0H22M38 0H60M38 -10V10') + p('M22 -10L38 0L22 10z', 'fill') },
  zener: { tall: 14, ends: [['A'], ['K']], art: p('M0 0H22M38 0H60M33 -14L38 -10V10L43 14') + p('M22 -10L38 0L22 10z', 'fill') },
  capacitor: { tall: 12, ends: [['1'], ['2']], art: p('M0 0H26M34 0H60M26 -12V12M34 -12V12') },
  ecap: { tall: 14, ends: [['+'], ['-']], art: p('M0 0H26M33 0H60M26 -12V12M38 -12Q28 0 38 12M14 -12V-6M11 -9H17') },
  inductor: { tall: 10, ends: [['1'], ['2']], art: p('M0 0H12a4.5 6 0 0 1 9 0a4.5 6 0 0 1 9 0a4.5 6 0 0 1 9 0a4.5 6 0 0 1 9 0H60') },
  button: { tall: 18, ends: [['1a', '1b'], ['2a', '2b']], art: p('M0 0H17M43 0H60M17 -8H43M30 -8V-17M24 -17H36') + '<circle cx="19.5" cy="0" r="2.5"/><circle cx="40.5" cy="0" r="2.5"/>' },
  battery9v: { tall: 14, ends: [['+'], ['-']], art: p('M0 0H20M40 0H60M20 -13V13M26.5 -6V6M33.5 -13V13M40 -6V6M10 -12V-6M7 -9H13') },
  supply: { tall: 24, ends: [['+'], ['-']], art: p('M0 0H15M45 0H60M24 -4V4M20 0H28M36 -4V4' + arrow(47, -20, 31, -36)) + '<circle cx="30" cy="0" r="15"/>' },
  siggen: { tall: 16, ends: [['+'], ['-']], art: p('M0 0H15M45 0H60M7 -11V-5M4 -8H10M21 0a4.5 6 0 0 1 9 0a4.5 6 0 0 0 9 0') + '<circle cx="30" cy="0" r="15"/>' },
  motor: { tall: 16, ends: [['+'], ['-']], letter: 'M', art: p('M0 0H15M45 0H60M7 -11V-5M4 -8H10') + '<circle cx="30" cy="0" r="15"/>' },
  buzzer: { tall: 18, ends: [['+'], ['-']], art: p('M0 0H22M38 0H60M22 0V-6M38 0V-6M7 -11V-5M4 -8H10') + p('M16 -6H44A14 12 0 0 1 16 -6z', 'fill') },
}
export const isTwo = (type: string) => Object.hasOwn(TWO, type)
/** [first end, second end], each with the pins joined inside the part */
export const endsOf = (type: string) => TWO[type].ends

export function two(part: Part, name: string, value: string, upright: boolean, swap: boolean): Shape {
  const s = TWO[part.type], refs = s.ends.map(e => e.map(q => ref(part.id, q))), [first, last] = swap ? [refs[1], refs[0]] : refs, h = s.tall, texts: Text[] = []
  if (s.letter) texts.push({ s: s.letter, x: upright ? 0 : 30, y: upright ? 35 : 5, anchor: 'middle', kind: 'pin' })
  if (upright) {
    const x = Math.ceil(h / 2) * 2 + 8; texts.push({ s: name, x, y: value ? 27 : 35, anchor: 'start', kind: 'name' }); if (value) texts.push({ s: value, x, y: 44, anchor: 'start', kind: 'value' })
    return { art: s.art, turn: swap ? 'translate(0 60) rotate(-90)' : 'rotate(90)', body: [-h, 0, h, 60], texts, terms: [{ refs: first, x: 0, y: 0, side: 't' }, { refs: last, x: 0, y: 60, side: 'b' }] }
  }
  texts.push({ s: name, x: 30, y: -h - 6, anchor: 'middle', kind: 'name' }); if (value) texts.push({ s: value, x: 30, y: h + 16, anchor: 'middle', kind: 'value' })
  return { art: s.art, turn: swap ? 'translate(60 0) rotate(180)' : '', body: [0, -h, 60, h], texts, terms: [{ refs: first, x: 0, y: 0, side: 'l' }, { refs: last, x: 60, y: 0, side: 'r' }] }
}

const three = (part: Part, name: string, art: string, face: string, top: string, bottom: string): Shape => ({
  art, turn: '', body: [0, -40, 50, 40], texts: [{ s: name, x: 58, y: 5, anchor: 'start', kind: 'name' }],
  terms: [{ refs: [ref(part.id, face)], x: 0, y: 0, side: 'l' }, { refs: [ref(part.id, top)], x: 40, y: -40, side: 't' }, { refs: [ref(part.id, bottom)], x: 40, y: 40, side: 'b' }],
})
const CIRCLE = '<circle cx="32" cy="0" r="20"/>'
const bipolar = (up: boolean) => CIRCLE + p('M0 0H24M24 -12V12M24 -5L40 -14V-40M24 5L40 14V40' + (up ? arrow(29, -7.8, -9, 5.1) : arrow(37.5, 12.6, 9, 5.1)))
const mosfet = (up: boolean) => CIRCLE + p('M0 0H22M22 -11V11M27 -13V-7M27 -3V3M27 7V13M27 -10H40V-40M27 10H40V40M40 10V0H27' + (up ? arrow(38, 0, 9, 0) : arrow(28, 0, -9, 0)))

/** A box with the pins' names inside: `face` on the side towards the board, `far` on the other side */
export function block(id: string, name: string, pins: Record<Side, { pins: string[]; label: string }[]>, ys: { l: number[]; r: number[] }, w: number, art = ''): Shape {
  const last = Math.max(0, ...ys.l, ...ys.r), first = Math.min(0, ...ys.l, ...ys.r), has = (s: Side) => pins[s].length > 0, y0 = first - (has('t') ? 30 : 20), y1 = last + (has('b') ? 30 : 20), terms: Term[] = [], texts: Text[] = []
  const add = (side: Side, i: number, x: number, y: number, t: Omit<Text, 's' | 'kind'>) => { const q = pins[side][i]; terms.push({ refs: q.pins.map(n => ref(id, n)), x, y, side, name: q.label }); texts.push({ s: q.label, ...t, kind: 'pin' }) }
  pins.l.forEach((_, i) => add('l', i, 0, ys.l[i], { x: 6, y: ys.l[i] + 4, anchor: 'start' }))
  pins.r.forEach((_, i) => add('r', i, w, ys.r[i], { x: w - 6, y: ys.r[i] + 4, anchor: 'end' }))
  const spread = (n: number, i: number) => Math.round((w / 2 + (i - (n - 1) / 2) * 70) / 10) * 10
  pins.t.forEach((_, i) => { const x = spread(pins.t.length, i); add('t', i, x, y0, { x, y: y0 + 15, anchor: 'middle' }) })
  pins.b.forEach((_, i) => { const x = spread(pins.b.length, i); add('b', i, x, y1, { x, y: y1 - 6, anchor: 'middle' }) })
  return { art: `<rect x="0" y="${y0}" width="${w}" height="${y1 - y0}" rx="4" class="block"/>${art}`, turn: '', body: [0, y0, w, y1], texts, terms }
}
/** The name goes above a box, beside its top pin if it has one */
const titled = (s: Shape, name: string): Shape => { const [x0, y0, x1] = s.body, top = s.terms.filter(t => t.side === 't'); return { ...s, texts: [...s.texts, top.length ? { s: name, x: x1 + 8, y: y0 + 11, anchor: 'start', kind: 'name' } : { s: name, x: (x0 + x1) / 2, y: y0 - 7, anchor: 'middle', kind: 'name' }] } }
const one = (label: string, pin = label) => ({ pins: [pin], label })

export function shapeOf(part: Part, def: PartDef, name: string, value: string): Shape {
  const id = part.id
  switch (part.type) {
    case 'npn': return three(part, name, bipolar(false), 'B', 'C', 'E')
    case 'pnp': return three(part, name, bipolar(true), 'B', 'E', 'C')
    case 'nmos': return three(part, name, mosfet(false), 'G', 'D', 'S')
    case 'pmos': return three(part, name, mosfet(true), 'G', 'S', 'D')
    case 'potentiometer': return {
      art: p('M40 0V14l7 3l-14 5.5l14 5.5l-14 5.5l14 5.5l-14 5.5l7 2.5V60' + arrow(31, 30, 31, 0)), turn: '', body: [0, 0, 50, 60],
      texts: [{ s: name, x: 58, y: 27, anchor: 'start', kind: 'name' }, { s: value, x: 58, y: 44, anchor: 'start', kind: 'value' }],
      terms: [{ refs: [ref(id, 'SIG')], x: 0, y: 30, side: 'l' }, { refs: [ref(id, 'VCC')], x: 40, y: 0, side: 't' }, { refs: [ref(id, 'GND')], x: 40, y: 60, side: 'b' }],
    }
    case 'rgbled': {
      const plus = setting(part, def, 'common') === 'anode', row = (y: number) => plus ? p(`M0 ${y}H36M52 ${y}H64M36 ${y - 7}V${y + 7}`) + p(`M52 ${y - 7}L36 ${y}L52 ${y + 7}z`, 'fill') : p(`M0 ${y}H36M52 ${y}H64M52 ${y - 7}V${y + 7}`) + p(`M36 ${y - 7}L52 ${y}L36 ${y + 7}z`, 'fill')
      const s = block(id, name, { l: [one('R'), one('G'), one('B')], r: [], t: plus ? [one('+', 'K')] : [], b: plus ? [] : [one('-', 'K')] }, { l: [0, 30, 60], r: [] }, 100), y = plus ? s.body[1] : s.body[3], x = 50
      const rail = plus ? `M64 60V${y + 22}H${x}` : `M64 0V${y - 22}H${x}`
      return titled({ ...s, art: s.art + `<g transform="translate(20 0)">${row(0).replace('M0', 'M4')}${row(30).replace('M0', 'M4')}${row(60).replace('M0', 'M4')}${p(rail.replace(`H${x}`, `H${x - 20}`))}</g>`, texts: s.texts }, name)
    }
    case 'opamp': {
      const amp = (y: number) => p(`M30 ${y - 22}V${y + 22}L78 ${y}z`, 'fill') + p(`M34 ${y - 10}h7M37.5 ${y - 13.5}v7M34 ${y + 10}h7`)
      return titled(block(id, name, { l: [one('+', '1IN+'), one('-', '1IN-'), one('+', '2IN+'), one('-', '2IN-')], r: [one('1', '1OUT'), one('2', '2OUT')], t: [one('V+')], b: [one('V-')] }, { l: [0, 20, 60, 80], r: [10, 70] }, 100, amp(10) + amp(70)), name)
    }
    case 'hc595': { const r = ['QA', 'QB', 'QC', 'QD', 'QE', 'QF', 'QG', 'QH'].map(q => one(q)); return titled(block(id, name, { l: [one('SER'), one('SRCLK'), one('RCLK'), one('OE'), one('SRCLR')], r: [...r, one('QH*', 'QHS')], t: [one('VCC')], b: [one('GND')] }, { l: [0, 40, 80, 120, 160], r: [...r.map((_, i) => i * 20), 160] }, 120), name) }
    case 'wordgen': { const r = [...def.pins.filter(q => q.id[0] === 'D').map(q => one(q.id)).reverse(), one('CLK')]; return titled(block(id, name, { l: [], r, t: [one('VCC')], b: [one('GND')] }, { l: [], r: r.map((_, i) => i * 20) }, 110), name) }
    case 'timer555': return titled(block(id, name, { l: ['DIS', 'THR', 'TRIG', 'RESET'].map(q => one(q)), r: [one('OUT'), one('CTRL')], t: [one('VCC')], b: [one('GND')] }, { l: [0, 30, 60, 90], r: [0, 90] }, 120), name)
    case 'hc08': case 'hc32': case 'hc04': case 'hc00': case 'hc86': case 'hc02': {
      const { count } = GATES[part.type], each = count === 6 ? 20 : 50, l = def.pins.filter(q => /^\d[AB]$/.test(q.id)).map(q => q.id).sort(), r = l.filter(q => q[1] === 'A').map(q => one(`${q[0]}Y`))
      return titled(block(id, name, { l: l.map(q => one(q)), r, t: [one('VCC')], b: [one('GND')] }, { l: l.map(q => (+q[0] - 1) * each + (q[1] === 'B' ? 20 : 0)), r: r.map((_, i) => i * each + (count === 6 ? 0 : 10)) }, 100), name)
    }
    case 'hc74': case 'hc73': case 'hc161': case 'cd4017': case 'cd4511': case 'hc283': case 'pcf8574': case 'hilo': case 'switches8': case 'clock': {
      const by = (role: string) => def.pins.filter(q => q.role === role).map(q => q.id).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).map(q => one(q)), l = by('signal'), r = by('digital'), rows = (n: number) => Array.from({ length: n }, (_, i) => i * 20)
      return titled(block(id, name, { l, r, t: [one('VCC')], b: [one('GND')] }, { l: rows(l.length), r: rows(r.length) }, 120), name)
    }
    case 'ledbar': { const side = (s: string) => Array.from({ length: 10 }, (_, i) => one(`${s}${i + 1}`)), ys = Array.from({ length: 10 }, (_, i) => i * 20); return titled(block(id, name, { l: side('A'), r: side('K'), t: [], b: [] }, { l: ys, r: ys }, 100), name) }
    case 'reg7805': case 'lm317': { const low = part.type === 'lm317' ? 'ADJ' : 'GND'; return titled(block(id, name, { l: [one('IN')], r: [one('OUT')], t: [], b: [one(low)] }, { l: [0], r: [0] }, 120), name) }
    case 'relay': return titled(block(id, name, { l: [one('IN')], r: [one('NO'), one('COM'), one('NC')], t: [one('VCC')], b: [one('GND')] }, { l: [20], r: [0, 20, 40] }, 130, p('M84 20L70 4M70 0h16M70 40h16') + '<circle cx="86" cy="20" r="2.5"/><rect x="40" y="8" width="14" height="24"/>' + p('M40 26L54 14M54 20H68', 'thin')), name)
    case 'sevenseg': { const l = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'DP'].map(q => one(q)), com = [{ pins: ['COM.1', 'COM.2'], label: 'COM' }], plus = setting(part, def, 'common') === 'anode'; return titled(block(id, name, { l, r: [], t: plus ? com : [], b: plus ? [] : com }, { l: l.map((_, i) => i * 20), r: [] }, 100), name) }
    case 'l298n': { const l = ['ENA', 'IN1', 'IN2', 'IN3', 'IN4', 'ENB'].map(q => one(q)); return titled(block(id, name, { l, r: ['OUT1', 'OUT2', 'OUT3', 'OUT4'].map(q => one(q)), t: [one('12V'), one('5V')], b: [one('GND')] }, { l: l.map((_, i) => i * 20), r: [10, 30, 70, 90] }, 150), name) }
    case 'l293d': { const l = ['EN1', '1A', '2A', '3A', '4A', 'EN2'].map(q => one(q)); return titled(block(id, name, { l, r: ['1Y', '2Y', '3Y', '4Y'].map(q => one(q)), t: [one('VCC2'), one('VCC1')], b: [{ pins: ['GND', 'GND.2', 'GND.3', 'GND.4'], label: 'GND' }] }, { l: l.map((_, i) => i * 20), r: [10, 30, 70, 90] }, 150), name) }
    case 'a4988': { const l = ['STEP', 'DIR', 'ENABLE', 'MS1', 'MS2', 'MS3', 'RESET', 'SLEEP'].map(q => one(q)); return titled(block(id, name, { l, r: ['1A', '1B', '2A', '2B'].map(q => one(q)), t: [one('VMOT'), one('VDD')], b: [{ pins: ['GND', 'GND.2'], label: 'GND' }] }, { l: l.map((_, i) => i * 20), r: [20, 40, 80, 100] }, 150), name) }
    case 'hc165': { const l = [0, 1, 2, 3, 4, 5, 6, 7].map(n => one(`D${n}`)); return titled(block(id, name, { l: [...l, one('PL'), one('CP'), one('CE'), one('DS')], r: [one('Q7'), one('Q7*', 'Q7N')], t: [one('VCC')], b: [one('GND')] }, { l: [...l.map((_, i) => i * 20), 180, 200, 220, 240], r: [0, 40] }, 120), name) }
    case 'pca9685': { const all = Array.from({ length: 16 }, (_, i) => i); return titled(block(id, name, { l: [one('SCL'), one('SDA'), one('OE')], r: all.map(n => one(String(n), `S${n}`)), t: [one('VCC'), { pins: ['V+', 'V+.2', ...all.map(n => `V${n}`)], label: 'V+' }], b: [{ pins: ['GND', 'GND.2', ...all.map(n => `G${n}`)], label: 'GND' }] }, { l: [0, 20, 60], r: all.map(n => n * 20) }, 150), name) }
    case 'neoring': return titled(block(id, name, { l: [one('DIN')], r: [one('DOUT')], t: [one('5V')], b: [one('GND')] }, { l: [20], r: [20] }, 100), name)
    case 'neopixel': return titled(block(id, name, { l: [one('DIN')], r: [one('DOUT')], t: [{ pins: ['5V', '5V.2'], label: '5V' }], b: [{ pins: ['GND', 'GND.2'], label: 'GND' }] }, { l: [20], r: [20] }, 100), name)
    default: {
      const by = (f: (role: string, id: string) => boolean) => def.pins.filter(q => f(q.role, q.id)).map(q => one(q.id)), t = by(r => r === 'power'), b = by(r => r === 'ground'), l = by(r => r !== 'power' && r !== 'ground')
      return titled(block(id, name, { l, r: [], t, b }, { l: l.map((_, i) => i * 20), r: [] }, 100), name)
    }
  }
}

/** The same shape with its face on the right */
export function mirror(s: Shape): Shape {
  const other = { l: 'r', r: 'l', t: 't', b: 'b' } as const, turn = { start: 'end', end: 'start', middle: 'middle' } as const
  return { art: s.art, turn: `scale(-1 1) ${s.turn}`, body: [-s.body[2], s.body[1], -s.body[0], s.body[3]], texts: s.texts.map(t => ({ ...t, x: -t.x, anchor: turn[t.anchor] })), terms: s.terms.map(t => ({ ...t, x: -t.x, side: other[t.side] })) }
}
