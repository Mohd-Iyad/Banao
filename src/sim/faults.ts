// Finds mistakes. inspect() looks at the wiring only. Troubles keeps what the parts report while running steady enough to read.
import { isEsp } from '../compiler/boards'
import { type Nets, buildNets } from '../model/nets'
import { type Part, type Project, type Ref, type Wire, ref, splitRef } from '../model/types'
import { boardOf, canMeasure, codePin, isBoard, isBread, measurePin, plusPins, powerPin } from '../parts/boards'
import type { PartDef } from '../parts/def'
import type { Trouble } from '../parts/models/types'
import { ohms } from '../parts/models/say'
import type { Fault } from './protocol'

type Defs = Record<string, PartDef>
export const faultId = (kind: Fault['kind'], part: Part, pin?: string) => isBoard(part.type) && pin ? `${kind}:${part.id}:${pin}` : `${kind}:${part.id}`

// ---- While running ----

interface Entry { fault: Fault; since: number; last: number; shown: boolean; size: number }
/** Seconds a trouble must last before it is shown, and stay away before it goes */
const WAIT: Partial<Record<Fault['kind'], number>> = { burned: 0, floating: 0.25, gate: 0.25, unpowered: 0.2 }
const STAY = 3
/** The wiring cannot change while running, so these stay until the end of the run */
const STICKS = new Set<Fault['kind']>(['floating', 'pins-swapped', 'wrong-pin'])

export class Troubles {
  private all = new Map<string, Entry>()
  add(part: Part, t: Trouble, now: number) {
    const id = faultId(t.kind, part, t.pin), old = this.all.get(id), size = t.size ?? 0
    const make = (): Fault => ({ id, kind: t.kind, level: t.level, symptom: t.symptom, explain: t.explain, at: t.pin ? { part: part.id, ref: ref(part.id, t.pin) } : { part: part.id } })
    if (!old || (!old.shown && now - old.last > 0.05)) { this.all.set(id, { fault: make(), since: now, last: now, shown: (WAIT[t.kind] ?? 0.03) === 0, size }); return }
    old.last = now
    if (!old.shown && now - old.since >= (WAIT[t.kind] ?? 0.03)) { old.shown = true; old.fault = make(); old.size = size }
    else if (old.shown && size > old.size * 1.1) { old.fault = make(); old.size = size }
  }
  forget(part: string) { for (const [id, e] of this.all) if (e.fault.at.part === part) this.all.delete(id) }
  list(now: number): Fault[] {
    const out: Fault[] = [], dead = new Set<string>()
    for (const [id, e] of this.all) {
      if (now - e.last > STAY && !(e.shown && STICKS.has(e.fault.kind))) { this.all.delete(id); continue }
      if (e.shown) { out.push(e.fault); if (e.fault.kind === 'burned') dead.add(e.fault.at.part!) }
    }
    return out.filter(f => f.kind === 'burned' || !dead.has(f.at.part!) || f.at.ref)
  }
}

export const cannotSolve = (): Fault => ({ id: 'cannot-solve', kind: 'cannot-solve', level: 'part', symptom: 'Banao cannot work out this circuit, so it has paused.', explain: 'Something in the wiring does not make sense to the simulator. Undo your last change, or check for supplies joined to each other. No readings are shown, because they would be wrong.', at: {} })

/** Chips in a ring that each turn the next one over */
export const neverRests = (part: string): Fault => ({ id: 'never-rests', kind: 'never-rests', level: 'part', symptom: 'This circuit never comes to rest.', explain: 'A signal goes round in a ring of gates and turns itself over every time, faster than Banao can show. The readings around it are not to be trusted. Take one wire out of the ring, or put an even number of NOT gates in it.', at: { part } })

// ---- Wiring only ----

const NAMES: Record<string, string> = {
  led: 'LED', rgbled: 'RGB LED', diode: 'diode', capacitor: 'capacitor', ecap: 'capacitor', inductor: 'coil', button: 'button', potentiometer: 'knob', ldr: 'light sensor', ir: 'infrared sensor',
  hcsr04: 'distance sensor', dht11: 'temperature sensor', buzzer: 'buzzer', speaker: 'speaker', servo: 'servo', motor: 'motor', battery9v: 'battery', supply: 'power supply', npn: 'transistor', pnp: 'transistor', nmos: 'MOSFET', pmos: 'MOSFET', opamp: 'op-amp', relay: 'relay', uno: 'board', nano: 'board', mega: 'board', esp32: 'board', esp8266: 'board', esp32s3: 'board', esp32c3: 'board',
  lcd1602: 'screen', oled: 'screen', sevenseg: 'number display', switch: 'switch', pir: 'motion sensor', soil: 'soil sensor', gas: 'gas sensor', lm35: 'temperature sensor', l298n: 'motor driver',
  keypad: 'keypad', remote: 'infrared receiver', lcd16: 'screen', neopixel: 'light stick', matrix: 'dot display', stepper: 'stepper motor', bluetooth: 'Bluetooth module',
  siggen: 'signal generator', wordgen: 'word generator', joystick: 'joystick', fourdigit: 'number display', rtc: 'clock', rfid: 'card reader', tilt: 'tilt sensor', hc595: 'shift register', sdcard: 'SD card', encoder: 'turning knob', dht22: 'temperature sensor', touch: 'touch sensor', sound: 'sound sensor', flame: 'flame sensor', rain: 'rain sensor',
  hc02: 'NOR gate chip', hc74: 'D flip-flop chip', hc73: 'JK flip-flop chip', hc161: 'counter chip', cd4017: 'ten-step counter chip', cd4511: 'display driver chip', hc283: 'adder chip', pcf8574: 'pin expander', hilo: 'HIGH or LOW switch', switches8: 'board with eight switches', clock: 'clock', ledbar: 'LED bar',
  zener: 'Zener diode', timer555: '555 timer', hc08: 'AND gate chip', hc32: 'OR gate chip', hc04: 'NOT gate chip', hc00: 'NAND gate chip', hc86: 'XOR gate chip', reg7805: '5 V regulator', lm317: 'adjustable regulator',
  ds18b20: 'thermometer', bme280: 'weather sensor', lightmeter: 'light meter', currentmeter: 'current meter', thermistor: 'heat sensor', magnet: 'magnet sensor', pulse: 'heartbeat sensor', water: 'water sensor', vibration: 'shake sensor', force: 'force pad', gps: 'GPS receiver', loadcell: 'scale',
  nema: 'big stepper motor', a4988: 'step driver', l293d: 'motor chip', pca9685: 'servo board', hc165: 'input chip', ads1115: 'measuring board', nokia: 'small screen',
  slidepot: 'slider', dip: 'row of switches', lcd2004: 'screen', neoring: 'light ring',
}
const nameOf = (x: Part) => x.type === 'resistor' ? `${ohms(+(x.props?.ohms ?? 220))} resistor` : NAMES[x.type] ?? 'part'

/** Legs that must go somewhere for the part to work at all */
const NEEDS: Record<string, string[]> = {
  led: ['A', 'K'], rgbled: ['K'], resistor: ['1', '2'], capacitor: ['1', '2'], inductor: ['1', '2'], diode: ['A', 'K'], ecap: ['+', '-'], button: ['1a', '2a'], potentiometer: ['SIG'],
  buzzer: ['+', '-'], motor: ['+', '-'], battery9v: ['+', '-'], supply: ['+', '-'], npn: ['C', 'B', 'E'], pnp: ['C', 'B', 'E'], nmos: ['D', 'S'], pmos: ['D', 'S'],
  hcsr04: ['TRIG', 'ECHO'], dht11: ['DATA'], servo: ['SIG'], ir: ['OUT'], relay: ['IN'],
  lcd1602: ['SDA', 'SCL'], oled: ['SDA', 'SCL'], sevenseg: ['COM.1'], switch: ['2'], pir: ['OUT'], soil: ['AO'], lm35: ['OUT'],
  siggen: ['+', '-'], remote: ['OUT'], lcd16: ['V0', 'RS', 'RW', 'E', 'D4', 'D5', 'D6', 'D7'], neopixel: ['DIN'], matrix: ['DIN', 'CS', 'CLK'], stepper: ['IN1', 'IN2', 'IN3', 'IN4'],
  fourdigit: ['CLK', 'DIO'], rtc: ['SDA', 'SCL'], rfid: ['SDA', 'SCK', 'MOSI', 'MISO', 'RST'], tilt: ['SDA', 'SCL'], hc595: ['SER', 'SRCLK', 'RCLK', 'OE', 'SRCLR'], sdcard: ['MISO', 'MOSI', 'SCK', 'CS'], encoder: ['CLK', 'DT'], dht22: ['DATA'], touch: ['SIG'],
  pcf8574: ['SDA', 'SCL'], hilo: ['OUT'], clock: ['OUT'],
  zener: ['A', 'K'], timer555: ['TRIG', 'THR'], lm317: ['ADJ', 'OUT', 'IN'],
  ds18b20: ['DQ'], bme280: ['SDA', 'SCL'], lightmeter: ['SDA', 'SCL'], currentmeter: ['SDA', 'SCL', 'VIN+', 'VIN-'], thermistor: ['AO'], magnet: ['OUT'], pulse: ['SIG'], water: ['SIG'], vibration: ['DO'], force: ['1', '2'], gps: ['TX'], loadcell: ['DT', 'SCK'], slidepot: ['SIG'], lcd2004: ['SDA', 'SCL'], neoring: ['DIN'],
  nema: ['A+', 'A-', 'B+', 'B-'], a4988: ['VDD', 'STEP', '1A', '1B', '2A', '2B'], l293d: ['VCC1'], pca9685: ['SDA', 'SCL'], hc165: ['PL', 'CP', 'Q7', 'CE'], ads1115: ['SDA', 'SCL'], nokia: ['CE', 'DC', 'DIN', 'CLK'],
}
const POWER: Record<string, [plus: string, minus: string]> = { hc02: ['VCC', 'GND'], hc74: ['VCC', 'GND'], hc73: ['VCC', 'GND'], hc161: ['VCC', 'GND'], cd4017: ['VCC', 'GND'], cd4511: ['VCC', 'GND'], hc283: ['VCC', 'GND'], pcf8574: ['VCC', 'GND'], hilo: ['VCC', 'GND'], switches8: ['VCC', 'GND'], clock: ['VCC', 'GND'], wordgen: ['VCC', 'GND'], ldr: ['VCC', 'GND'], ir: ['VCC', 'GND'], hcsr04: ['VCC', 'GND'], dht11: ['VCC', 'GND'], relay: ['VCC', 'GND'], servo: ['V+', 'GND'], opamp: ['V+', 'V-'], lcd1602: ['VCC', 'GND'], oled: ['VCC', 'GND'], pir: ['VCC', 'GND'], soil: ['VCC', 'GND'], gas: ['VCC', 'GND'], lm35: ['VCC', 'GND'], l298n: ['12V', 'GND'], remote: ['VCC', 'GND'], lcd16: ['VDD', 'VSS'], neopixel: ['5V', 'GND'], matrix: ['VCC', 'GND'], stepper: ['VCC', 'GND'], bluetooth: ['VCC', 'GND'], joystick: ['5V', 'GND'], fourdigit: ['VCC', 'GND'], rtc: ['VCC', 'GND'], rfid: ['3V3', 'GND'], tilt: ['VCC', 'GND'], hc595: ['VCC', 'GND'], sdcard: ['VCC', 'GND'], encoder: ['VCC', 'GND'], dht22: ['VCC', 'GND'], touch: ['VCC', 'GND'], sound: ['VCC', 'GND'], speaker: ['VIN', 'GND'], flame: ['VCC', 'GND'], rain: ['VCC', 'GND'], timer555: ['VCC', 'GND'], hc08: ['VCC', 'GND'], hc32: ['VCC', 'GND'], hc04: ['VCC', 'GND'], hc00: ['VCC', 'GND'], hc86: ['VCC', 'GND'], reg7805: ['IN', 'GND'], neoring: ['5V', 'GND'],
  ...Object.fromEntries(['ds18b20', 'bme280', 'lightmeter', 'currentmeter', 'thermistor', 'magnet', 'pulse', 'water', 'vibration', 'gps', 'loadcell', 'lcd2004', 'pca9685', 'hc165', 'ads1115', 'nokia'].map(t => [t, ['VCC', 'GND']])), a4988: ['VMOT', 'GND'], l293d: ['VCC2', 'GND'] }
/** Where the power comes from, for parts that need more than a pin of a board, or only one of them */
const FEED: Record<string, string> = { l298n: 'the + of a battery', l293d: 'the + of a battery', a4988: 'the + of a battery of 9 to 12 V', nokia: '3V3', rfid: '3V3', reg7805: 'the + of a 9 V battery', timer555: '5V, or to the + of a 9 V battery,' }
/** What boards with AO and DO tell */
const MEASURES: Record<string, string> = { ldr: 'how bright it is', gas: 'how much gas there is', sound: 'the sound', flame: 'how near a fire is', rain: 'how wet it is' }
/** Parts that need more than 3.3 V */
const STRONG = ['hcsr04', 'servo', 'relay', 'lcd1602', 'pir', 'gas', 'lm35', 'lcd16', 'neopixel', 'matrix', 'stepper', 'bluetooth', 'sdcard', 'lcd2004', 'neoring']
/** Legs of one part that must not be joined to each other */
const APART: Record<string, [string, string][]> = {
  led: [['A', 'K']], resistor: [['1', '2']], capacitor: [['1', '2']], inductor: [['1', '2']], ecap: [['+', '-']], button: [['1a', '2a']], buzzer: [['+', '-']], motor: [['+', '-']], rgbled: [['R', 'K'], ['G', 'K'], ['B', 'K']], diode: [['A', 'K']], switch: [['1', '2'], ['2', '3']], zener: [['A', 'K']], reg7805: [['IN', 'OUT']], lm317: [['IN', 'OUT']], force: [['1', '2']], currentmeter: [['VIN+', 'VIN-']], nema: [['A+', 'A-'], ['B+', 'B-']],
}
/** Pairs of legs that electricity can pass between, for tracing where a wire leads */
const THROUGH: Record<string, [string, string][]> = {
  resistor: [['1', '2']], inductor: [['1', '2']], button: [['1a', '2a']], potentiometer: [['VCC', 'SIG'], ['SIG', 'GND']], motor: [['+', '-']], buzzer: [['+', '-']],
  npn: [['C', 'E']], pnp: [['C', 'E']], nmos: [['D', 'S']], pmos: [['D', 'S']], relay: [['COM', 'NO'], ['COM', 'NC']], opamp: [], switch: [['1', '2'], ['2', '3']], reg7805: [['IN', 'OUT']], lm317: [['IN', 'OUT']],
  force: [['1', '2']], currentmeter: [['VIN+', 'VIN-']], slidepot: [['VCC', 'SIG'], ['SIG', 'GND']], nema: [['A+', 'A-'], ['B+', 'B-']], dip: [1, 2, 3, 4, 5, 6, 7, 8].map(n => [`${n}a`, `${n}b`]),
}

/** Parts linked, wire by wire and part by part, to a board, battery or supply. The others are only lying on the table, so nothing is wrong with them yet. */
export function inCircuit(p: Project, defs: Defs, nets: Nets = buildNets(p, defs)): Set<string> {
  const byId = new Map(p.parts.filter(x => defs[x.type] && !isBread(x.type)).map(x => [x.id, x])), legs = nets.groups.map(g => g.map(r => splitRef(r)[0]).filter(id => byId.has(id)))
  const todo = [...byId.values()].filter(x => isBoard(x.type) || ['battery9v', 'supply', 'siggen'].includes(x.type)), found = new Set(todo.map(x => x.id))
  while (todo.length) { const x = todo.pop()!; for (const q of defs[x.type].pins) for (const id of legs[nets.of(ref(x.id, q.id))]) if (!found.has(id)) { found.add(id); todo.push(byId.get(id)!) } }
  return found
}

export function inspect(p: Project, defs: Defs, nets: Nets = buildNets(p, defs)): Fault[] {
  const out: Fault[] = [], parts = p.parts.filter(x => defs[x.type]), byId = new Map(parts.map(x => [x.id, x]))
  const at = (x: Part, pin: string) => nets.of(ref(x.id, pin))
  const legs = nets.groups.map(g => g.map(splitRef).map(([id, pin]) => ({ part: byId.get(id)!, pin })).filter(l => !isBread(l.part.type)))
  const used = (x: Part, pin: string) => legs[at(x, pin)].some(l => l.part !== x)
  const linked = inCircuit(p, defs, nets), live = (x: Part) => linked.has(x.id) && defs[x.type].pins.some(q => used(x, q.id))
  const add = (kind: Fault['kind'], level: Fault['level'], x: Part, pin: string | undefined, symptom: string, explain: string, wire?: string) => {
    const id = faultId(kind, x, pin); if (out.some(f => f.id === id)) return
    out.push({ id, kind, level, symptom, explain, at: { part: x.id, ...(pin ? { ref: ref(x.id, pin) } : {}), ...(wire ? { wire } : {}) } })
  }
  const supplies = parts.flatMap(x => isBoard(x.type) ? [{ x, plus: plusPins(x.type), minus: 'GND.1' }] : ['battery9v', 'supply', 'siggen'].includes(x.type) ? [{ x, plus: ['+'], minus: '-' }] : [])
  const plus = new Set(supplies.flatMap(s => s.plus.map(q => at(s.x, q)))), minus = new Set(supplies.map(s => at(s.x, s.minus)))
  // A signal generator goes above and below 0 V, so its red clip is a + and a - in turn
  for (const { x } of supplies) if (x.type === 'siggen') minus.add(at(x, '+'))
  /** Nets that can be reached from here without passing part `not` */
  const reach = (from: number, not?: Part) => {
    const seen = new Set([from]), todo = plus.has(from) || minus.has(from) ? [] : [from]
    while (todo.length) for (const l of legs[todo.pop()!]) if (l.part !== not) for (const [a, b] of THROUGH[l.part.type] ?? []) {
      const m = at(l.part, a), n = at(l.part, b)
      for (const [u, v] of [[m, n], [n, m]]) if (seen.has(u) && !seen.has(v) && legs[u].includes(l)) {
        seen.add(v)
        // Electricity does not go on past a supply rail
        if (!plus.has(v) && !minus.has(v)) todo.push(v)
      }
    }
    const nn = [...seen]
    return { plus: nn.some(n => plus.has(n)), minus: nn.some(n => minus.has(n)), pin: nn.some(n => legs[n].some(l => codePin(l.part.type, l.pin))) }
  }
  /** The wire that alone joins two pins, if there is one */
  const culprit = (a: Ref, b: Ref) => p.wires.find((w: Wire) => !buildNets({ ...p, wires: p.wires.filter(x => x !== w) }, defs).joined(a, b))?.id

  for (const { x, plus: pp, minus: m } of supplies) for (const q of pp) if (at(x, q) === at(x, m)) {
    if (x.type === 'siggen') { add('short', 'warn', x, q, 'The red and black clips of the signal generator are joined together.', 'Nothing is left of the signal then. Take out the wire that joins them.', culprit(ref(x.id, q), ref(x.id, m))); continue }
    const label = isBoard(x.type) ? q.replace('3V3', '3.3V') : '+', w = culprit(ref(x.id, q), ref(x.id, m))
    add('short', 'part', x, q, `${isBoard(x.type) ? `${label} and GND are` : `The + and - of the ${nameOf(x)} are`} joined together.`, `That is a short circuit: too much electricity flows, and a real ${nameOf(x)} gets very hot. ${w ? 'Take out this wire.' : 'Find the wire that joins them and take it out.'}`, w)
  }
  for (const { x } of supplies) if (isBoard(x.type)) {
    const [five] = plusPins(x.type), esp = isEsp(x.type)
    if (at(x, five) === at(x, '3V3')) add('short', 'part', x, '3V3', `${five} and ${esp ? '3V3' : '3.3V'} are joined together.`, 'They are two different voltages, so they must never touch. Take out the wire that joins them.', culprit(ref(x.id, five), ref(x.id, '3V3')))
    for (const o of supplies) if (o.x !== x && at(o.x, o.minus) === at(x, 'GND.1')) for (const q of esp ? ['3V3'] : ['5V', '3V3']) if (at(o.x, '+') === at(x, q) && o.x.type === 'battery9v')
      add('too-much-voltage', 'part', x, q, 'The board is getting too much voltage.', `The battery gives 9 V, and it is joined to the ${q === '5V' ? '5V' : '3.3V'} pin. Connect the battery + to VIN instead.`, culprit(ref(o.x.id, '+'), ref(x.id, q)))
  }

  const board = boardOf(p), weak = powerPin(board?.type, 3), probe = measurePin(board?.type)
  const strips = buildNets({ ...p, wires: [] }, defs)
  for (const x of parts) {
    if (!live(x)) continue
    const name = nameOf(x), t = x.type
    for (const [a, b] of APART[t] ?? []) if (at(x, a) === at(x, b)) {
      const row = strips.joined(ref(x.id, a), ref(x.id, b))
      add('same-row', 'warn', x, b, t === 'button' ? 'The button does nothing when it is pressed.' : t === 'switch' ? 'The switch does nothing.' : `The ${name} does nothing.`, row
        ? `Two of its legs are in the same row of the breadboard, so electricity goes past it. Move one leg to a different row.`
        : `A wire joins two of its legs, so electricity goes past it. Take that wire out.`)
    }
    const power = POWER[t], supply = FEED[t] ?? powerPin(board?.type, STRONG.includes(t) ? 5 : 3)
    if (power) {
      const [v, g] = power, a = reach(at(x, v), x), b = reach(at(x, g), x)
      const back = minus.has(at(x, v)) && plus.has(at(x, g))
      if (back) add('reversed', 'part', x, v, `The ${name} does not work.`, `Its power is the wrong way round. Connect ${v} to ${supply} and ${g} to GND.`)
      else if (!(a.plus || a.pin) || !(b.minus || b.pin)) add('unpowered', 'warn', x, !(a.plus || a.pin) ? v : g, `The ${name} does not work.`, `It has no power. Connect ${v === 'V+' ? 'the red wire' : v} to ${supply} and ${g} to GND.`)
    }
    for (const pin of NEEDS[t] ?? []) if (!used(x, pin) && !(APART[t] ?? []).some(([a, b]) => at(x, a) === at(x, b))) {
      const n = defs[t].pins.find(q => q.id === pin)!
      add('loose-leg', 'warn', x, pin, `The ${name} is not connected properly.`, `Its ${lower(n.name)} is not joined to anything. ${n.help}`)
    }
    if (t === 'rgbled' && !['R', 'G', 'B'].some(q => used(x, q))) add('loose-leg', 'warn', x, 'R', 'The RGB LED is not connected properly.', 'None of its colour legs is joined to anything.')
    if (t === 'sevenseg' && !['A', 'B', 'C', 'D', 'E', 'F', 'G'].some(q => used(x, q))) add('loose-leg', 'warn', x, 'A', 'The number display is not connected properly.', 'None of the legs for its bars is joined to anything.')
    if (t === 'switch' && used(x, '2') && !used(x, '1') && !used(x, '3')) add('loose-leg', 'warn', x, '1', 'The switch does nothing.', 'Only its middle leg is connected. Connect one of the outside legs too.')
    if (t === 'l298n' && !['OUT1', 'OUT2', 'OUT3', 'OUT4'].some(q => used(x, q))) add('loose-leg', 'warn', x, 'OUT1', 'The motor driver does nothing.', 'No motor is connected to it. Put the two wires of a motor on OUT1 and OUT2.')
    if (t === 'a4988' && !used(x, 'RESET') && at(x, 'RESET') !== at(x, 'SLEEP') && at(x, 'RESET') !== at(x, 'VDD')) add('loose-leg', 'warn', x, 'RESET', 'The step driver does not move the motor.', 'Its RESET is not joined to anything, so it waits. Connect RESET to SLEEP, the pin beside it.')
    if (t === 'l293d') for (const [on, a, b] of [['EN1', 1, 2], ['EN2', 3, 4]] as const) if ((used(x, `${a}Y`) || used(x, `${b}Y`)) && !used(x, on)) add('loose-leg', 'warn', x, on, 'The motor chip does nothing.', `${on} is not joined to anything. Connect it to 5V, or to a pin with ~ to set the speed.`)
    if (t === 'l293d' && !['1Y', '2Y', '3Y', '4Y'].some(q => used(x, q))) add('loose-leg', 'warn', x, '1Y', 'The motor chip does nothing.', 'No motor is connected to it. Put the two wires of a motor on 1Y and 2Y.')
    if (t === 'pca9685' && !Array.from({ length: 16 }, (_, i) => `S${i}`).some(q => used(x, q))) add('loose-leg', 'warn', x, 'S0', 'The servo board does nothing.', 'No servo is connected to it. Put its orange wire on PWM, its red wire on V+ and its brown wire on GND.')
    if (t === 'keypad') { const w = ['R', 'C'].find(w => ![1, 2, 3, 4].some(n => used(x, w + n))); if (w) add('loose-leg', 'warn', x, `${w}1`, 'The keypad is not connected properly.', `None of its ${w === 'R' ? 'rows' : 'columns'} is joined to anything. Every key needs a row and a column.`) }
    if (t === 'joystick' && !['VRx', 'VRy', 'SW'].some(q => used(x, q))) add('loose-leg', 'warn', x, 'VRx', 'The joystick is not connected properly.', `Connect VRx to pin ${probe} to measure how far left or right the stick is.`)
    if (t === 'tilt' && used(x, 'SDA') && at(x, 'AD0') !== at(x, 'VCC') && parts.some(o => o.type === 'rtc' && at(o, 'SDA') === at(x, 'SDA'))) add('pins-swapped', 'warn', x, 'AD0', 'The clock and the tilt sensor answer at the same time.', 'Both have the address 0x68. Connect AD0 of the tilt sensor to VCC. Then it is 0x69 in the code.')
    if (t === 'pca9685' && used(x, 'SDA') && parts.some(o => o.type === 'currentmeter' && at(o, 'SDA') === at(x, 'SDA'))) add('pins-swapped', 'warn', x, 'SDA', 'The servo board and the current meter answer at the same time.', 'Both have the address 0x40, so the board cannot tell them apart. Use only one of them in this circuit.')
    if (t === 'bluetooth' && !used(x, 'TXD') && !used(x, 'RXD')) add('loose-leg', 'warn', x, 'TXD', 'The Bluetooth module is not connected properly.', 'Connect TXD to the pin where the board listens, and RXD to the pin where it talks.')
    if (MEASURES[t] && !used(x, 'AO') && !used(x, 'DO')) add('loose-leg', 'warn', x, 'AO', `The ${name} is not connected properly.`, `Connect AO to pin ${probe} to measure ${MEASURES[t]}.`)
    if (t === 'dip' && ![1, 2, 3, 4, 5, 6, 7, 8].some(n => used(x, `${n}a`) && used(x, `${n}b`))) add('loose-leg', 'warn', x, '1a', 'The row of switches does nothing.', 'No switch has a wire on both of its legs. Each switch joins the leg below it to the leg above it.')
    if (t === 'potentiometer' || t === 'slidepot') {
      const rail = (q: string) => plus.has(at(x, q)) || minus.has(at(x, q)), analog = (q: string) => legs[at(x, q)].some(l => canMeasure(l.part.type, l.pin))
      const bad = ['VCC', 'GND'].find(q => analog(q) && !rail(q))
      if (rail('SIG') && bad) add('pins-swapped', 'warn', x, 'SIG', 'Turning the knob does not work as it should.', 'Two of its legs are swapped. The middle leg goes to the analog pin. ' + weak + ' and GND go to the outside legs.')
      else if (analog('SIG')) for (const q of ['VCC', 'GND']) if (!used(x, q)) add('loose-leg', 'warn', x, q, 'Turning the knob does not work as it should.', `Its ${q === 'VCC' ? 'power leg' : 'GND leg'} is not joined to anything. Connect it to ${q === 'VCC' ? weak : 'GND'}.`)
    }
    if (t === 'led' && at(x, 'A') !== at(x, 'K')) {
      const a = reach(at(x, 'A'), x), k = reach(at(x, 'K'), x)
      if (a.minus && !a.plus && !a.pin && (k.plus || k.pin) && !k.minus) add('reversed', 'warn', x, undefined, 'The LED does not light up.', 'It is the wrong way round. Its long leg (+) goes towards the pin or ' + weak + ', and its short leg (-) goes towards GND. Turn it round.')
    }
    if (t === 'ledbar') for (let n = 1; n <= 10; n++) {
      const [p, q] = [`A${n}`, `K${n}`], on = used(x, p); if (!on && !used(x, q)) continue
      if (!on || !used(x, q)) { add('loose-leg', 'warn', x, on ? q : p, `Light ${n} of the LED bar cannot light up.`, `Only one of its two legs is connected. Its ${on ? '- leg goes towards GND' : '+ leg goes towards the pin or ' + weak}.`); break }
      const a = reach(at(x, p), x), k = reach(at(x, q), x)
      if (a.minus && !a.plus && !a.pin && (k.plus || k.pin) && !k.minus) { add('reversed', 'warn', x, p, `Light ${n} of the LED bar does not light up.`, 'It is the wrong way round. The + legs go towards the pins, and the - legs go towards GND.'); break }
    }
    if (t === 'rgbled') {
      const k = reach(at(x, 'K'), x), anode = x.props?.common === 'anode'
      if (anode ? k.minus && !k.plus && !k.pin : k.plus && !k.minus && !k.pin) add('reversed', 'warn', x, 'K', 'The RGB LED shows the wrong colours, or none.', anode ? `Its shared leg goes to GND, but this kind needs it on ${weak}.` : `Its shared leg goes to ${weak}, but this kind needs it on GND.`)
    }
    if ((t === 'nmos' || t === 'pmos') && !used(x, 'G')) add('gate', 'warn', x, 'G', 'The MOSFET cannot be switched on and off properly.', 'Its G leg is not joined to anything. Connect it to a board pin, and add a 10 kΩ resistor to hold it off.')
    if (t === 'motor') {
      const [a, b] = [at(x, '+'), at(x, '-')], switched = [a, b].some(n => legs[n].some(l => ['nmos', 'pmos', 'npn', 'pnp'].includes(l.part.type) || (l.part.type === 'relay' && ['COM', 'NO', 'NC'].includes(l.pin))))
      const safe = parts.some(d => d.type === 'diode' && [at(d, 'A'), at(d, 'K')].every(n => n === a || n === b))
      if (switched && !safe) add('no-flyback', 'warn', x, undefined, 'The motor can damage the part that switches it.', 'When a motor switches off, its coil makes a big voltage spike. Put a diode across the motor, with its stripe on the + side.')
    }
  }
  for (const o of supplies) for (const s of supplies) {
    const both = isBoard(o.x.type) && isBoard(s.x.type)
    if (s.x === o.x || isBoard(o.x.type) && !both || ((both || !isBoard(s.x.type)) && parts.indexOf(s.x) > parts.indexOf(o.x))) continue
    if (both) {
      if (at(o.x, 'GND.1') !== at(s.x, 'GND.1') && coupled(at(o.x, 'GND.1'), at(s.x, 'GND.1'), legs, at, defs)) add('no-common-ground', 'warn', o.x, 'GND.1', 'The two boards do not understand each other.', 'They have no shared GND, so signals between them mean nothing. Join a GND pin of one board to a GND pin of the other.')
      continue
    }
    const mine = at(o.x, '-'), theirs = at(s.x, s.minus)
    if (mine === theirs || !used(o.x, '-') || !used(o.x, '+') || plus.has(mine) || plus.has(theirs)) continue
    if (coupled(mine, theirs, legs, at, defs)) add('no-common-ground', 'warn', o.x, '-', `The ${nameOf(o.x)} and the ${nameOf(s.x)} do not work together.`, `They have no shared GND, so signals between them mean nothing. Connect the - of the ${nameOf(o.x)} to ${isBoard(s.x.type) ? 'GND on the board' : 'the - of the other one'}.`)
  }
  return out
}
const lower = (s: string) => /^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : `${s} leg`

/** True if two nets are linked by parts in any way, except through a relay, which is made to keep them apart */
function coupled(from: number, to: number, legs: { part: Part; pin: string }[][], at: (x: Part, pin: string) => number, defs: Defs): boolean {
  const seen = new Set([from]), todo = [from]
  while (todo.length) for (const l of legs[todo.pop()!]) {
    if (isBoard(l.part.type) && !codePin(l.part.type, l.pin) && !plusPins(l.part.type).includes(l.pin) && !l.pin.startsWith('GND')) continue
    const contacts = ['COM', 'NO', 'NC'], pins = defs[l.part.type].pins.map(q => q.id).filter(q => l.part.type !== 'relay' || contacts.includes(q) === contacts.includes(l.pin))
    for (const q of pins) { const n = at(l.part, q); if (n === to) return true; if (!seen.has(n)) { seen.add(n); todo.push(n) } }
  }
  return false
}
