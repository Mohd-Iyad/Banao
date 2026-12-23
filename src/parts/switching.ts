import type { PartDef, PinDef, PropDef } from './def'
import { BLUE, BOARD, CREAM, INK, METAL, NAVY, PLASTIC, SKY, YELLOW } from './palette'
import { circ, group, headerDown, headerSide, lamp, lead, mountHole, path, pcb, rect, scorch, text } from './svg'
import { set, show, showBroken } from './live'

const legs = (from: number, to: number) => [10, 20, 30].map(x => lead(`M${x} ${from}V${to}`)).join('')
const legNames = (names: string, y: number) => [...names].map((s, i) => text(10 + i * 10, y, s, { size: 8 })).join('')

const bipolar = (type: 'npn' | 'pnp', help: string, c: string, b: string, e: string): PartDef => ({
  type, name: `${type.toUpperCase()} transistor`, group: 'Switching', words: ['transistor', 'switch', 'amplifier', 'bjt', type],
  help, size: [4, 6], anchor: [1, 5.5], mount: 'legs',
  pins: [
    { id: 'C', name: 'C (collector)', help: c, at: [1, 5.5], role: 'passive' },
    { id: 'B', name: 'B (base)', help: b, at: [2, 5.5], role: 'passive' },
    { id: 'E', name: 'E (emitter)', help: e, at: [3, 5.5], role: 'passive' },
  ],
  props: [], controls: [], stateKeys: ['broken'],
  draw: () => legs(34, 55) + path('M3 37v-26a8 8 0 0 1 8 -8h18a8 8 0 0 1 8 8v26z', PLASTIC[0], INK) + path('M6.5 12v-1.2a4.5 4.5 0 0 1 4.5 -4.5h18a4.5 4.5 0 0 1 4.5 4.5v1.2z', PLASTIC[1]) + rect(3.7, 33, 32.6, 3.3, 0, PLASTIC[2]) +
    text(20, 22.5, type.toUpperCase(), { size: 11, weight: 700 }) + legNames('CBE', 31.5) + scorch(32, 7, .7),
  live: showBroken,
})
export const npn = bipolar('npn', 'A switch with no moving parts. A little electricity into its middle leg lets much more flow from C to E.',
  'Connect it to the - wire of the thing you want to switch, like a motor.', 'The control leg. Connect it to a board pin through a resistor of about 1 kΩ.', 'Connect it to GND.')
export const pnp = bipolar('pnp', 'A switch for the + side of a circuit. It turns on when its middle leg is pulled towards GND.',
  'Connect it to the + wire of the thing you want to switch.', 'The control leg. Pull it towards GND, through a resistor of about 1 kΩ, to switch on.', 'Connect it to the + side of the power.')

const model: PropDef = { id: 'model', name: 'Kind', kind: 'choice', default: 'logic', choices: [{ value: 'logic', name: 'Logic level (works from 5 V)' }, { value: 'standard', name: 'Standard (needs about 10 V)' }] }
const mosfet = (type: 'nmos' | 'pmos', help: string, g: string, d: string, s: string): PartDef => ({
  type, name: `MOSFET (${type[0].toUpperCase()} type)`, group: 'Switching', words: ['mosfet', 'transistor', 'switch', 'motor driver', type, `${type[0]}-channel`],
  help, size: [4, 9], anchor: [1, 8.5], mount: 'legs',
  pins: [
    { id: 'G', name: 'G (gate)', help: g, at: [1, 8.5], role: 'passive' },
    { id: 'D', name: 'D (drain)', help: d, at: [2, 8.5], role: 'passive' },
    { id: 'S', name: 'S (source)', help: s, at: [3, 8.5], role: 'passive' },
  ],
  props: [model], controls: [], stateKeys: ['broken'],
  draw: p => legs(56, 85) + rect(2, 2, 36, 30, 2.5, METAL[0], INK) + rect(4, 3.8, 32, 1.6, .8, METAL[1]) + circ(20, 13.5, 5.5, CREAM, INK, 1.2) + rect(1, 23, 38, 36, 2.5, PLASTIC[0], INK) + rect(3, 25, 34, 1.8, .9, PLASTIC[1]) + rect(1.7, 55, 36.6, 3.3, 1, PLASTIC[2]) +
    text(20, 36.5, `${type[0].toUpperCase()} type`, { size: 9.5, weight: 700 }) + text(20, 44.5, p.model === 'standard' ? 'for 10 V' : 'for 5 V', { size: 7.5, fill: SKY[1] }) + legNames('GDS', 53.5) + scorch(32, 22, .8),
  live: showBroken,
})
export const nmos = mosfet('nmos', 'A strong switch for big things like motors. A voltage on its G leg turns it on.',
  'The control leg. Connect it to a board pin, and also to GND through a 10 kΩ resistor so it never floats.', 'Connect it to the - wire of the thing you want to switch. The metal back is joined to it.', 'Connect it to GND.')
export const pmos = mosfet('pmos', 'A strong switch for the + side of a circuit. It turns on when G is pulled well below S.',
  'The control leg. Pull it towards GND to switch on. Join it to S through a 10 kΩ resistor so it never floats.', 'Connect it to the + wire of the thing you want to switch. The metal back is joined to it.', 'Connect it to the + side of the power.')

const amp = (id: string, x: number, y: number, name: string, help: string, role: PinDef['role'] = 'signal'): PinDef => ({ id, name, help, at: [x, y], role })
export const opamp: PartDef = {
  type: 'opamp', name: 'Op-amp (two in one chip)', group: 'Switching', words: ['amplifier', 'op amp', 'operational', 'chip', 'compare', 'louder'],
  help: 'Makes a small voltage bigger, or compares two voltages. There are two amplifiers in one chip. Put it across the middle gap.',
  size: [5, 5], anchor: [1, 4], mount: 'legs',
  pins: [
    amp('1OUT', 1, 4, '1OUT', 'Output of amplifier 1. The dot on the chip marks this leg.'),
    amp('1IN-', 2, 4, '1IN-', 'Minus input of amplifier 1. When it is higher than the + input, the output goes down.'),
    amp('1IN+', 3, 4, '1IN+', 'Plus input of amplifier 1. When it is higher than the - input, the output goes up.'),
    amp('V-', 4, 4, 'V- (ground)', 'The - side of the power for the chip. Connect it to GND.', 'ground'),
    amp('2IN+', 4, 1, '2IN+', 'Plus input of amplifier 2. When it is higher than the - input, the output goes up.'),
    amp('2IN-', 3, 1, '2IN-', 'Minus input of amplifier 2. When it is higher than the + input, the output goes down.'),
    amp('2OUT', 2, 1, '2OUT', 'Output of amplifier 2.'),
    amp('V+', 1, 1, 'V+ (power)', 'The + side of the power for the chip. Connect it to 5V, or to VIN on an ESP board.', 'power'),
  ],
  props: [], controls: [], stateKeys: ['broken'],
  draw: () => [10, 20, 30, 40].map(x => lead(`M${x} 15V10`) + lead(`M${x} 35V40`)).join('') + rect(3, 13, 44, 24, 2.5, PLASTIC[0], INK) + rect(4.5, 32, 41, 3.8, 1.5, PLASTIC[2]) + rect(10, 15, 35, 1.8, .9, PLASTIC[1]) +
    path('M3.7 21a4 4 0 0 1 0 8z', PLASTIC[1], INK, 1) + circ(10, 31, 1.7, CREAM) + text(27, 27.5, 'Op-amp', { size: 8.5 }) + scorch(42, 16, .7),
  live: showBroken,
}

export const relay: PartDef = {
  type: 'relay', name: 'Relay module', group: 'Switching', words: ['switch', 'click', 'electromagnet', 'click switch'],
  help: 'A switch worked by a magnet. A small signal on IN clicks it over, so a board can switch a completely separate circuit.',
  size: [20, 11], anchor: [0, 0], mount: 'base',
  pins: [
    { id: 'VCC', name: 'VCC (power)', help: 'Power for the magnet. Connect it to 5V, or to VIN on an ESP board.', at: [1, 4], role: 'power' },
    { id: 'GND', name: 'GND (ground)', help: 'Connect it to GND on the board.', at: [1, 5], role: 'ground' },
    { id: 'IN', name: 'IN (signal)', help: 'HIGH clicks the switch over. LOW lets it go back.', at: [1, 6], role: 'digital' },
    { id: 'NO', name: 'NO (normally open)', help: 'Joined to COM only while the relay is on.', at: [19, 3], role: 'passive' },
    { id: 'COM', name: 'COM (common)', help: 'The middle of the switch. It is joined to NC when off, and to NO when on.', at: [19, 5], role: 'passive' },
    { id: 'NC', name: 'NC (normally closed)', help: 'Joined to COM only while the relay is off.', at: [19, 7], role: 'passive' },
  ],
  props: [], controls: [], stateKeys: ['on', 'broken'],
  draw: () => [30, 50, 70].map(y => lead(`M172 ${y}H190`)).join('') + pcb(18, 4, 156, 102, 5, NAVY) + [[26, 13], [26, 95], [141, 13], [141, 95]].map(([x, y]) => mountHole(x, y, 3)).join('') +
    headerSide(['VCC', 'GND', 'IN'], 10, 22, 40) +
    rect(150, 18, 28, 64, 3, SKY[0], INK) + rect(151.5, 76, 25, 4.5, 2, SKY[2]) + [30, 50, 70].map(y => circ(164, y, 6.5, METAL[0], INK, 1.2) + path(`M160.5 ${y - 2.5}l7 5`, null, INK, 1.6)).join('') +
    ['NO', 'COM', 'NC'].map((s, i) => text(147, 33 + i * 20, s, { size: 8, anchor: 'end' })).join('') +
    rect(54, 14, 72, 72, 4, BLUE[0], INK) + rect(55.5, 80, 69, 4.5, 2, BLUE[2]) + rect(59, 16.5, 62, 1.8, .9, BLUE[1]) + text(90, 30, 'Relay', { size: 11, weight: 700 }) +
    // The moving switch, seen through a window
    rect(62, 36, 56, 40, 3, CREAM, INK, 1.2) + path('M104 44H113M104 68H113M67 56H74', null, INK, 2) + circ(104, 44, 2.8, METAL[0], INK, 1.2) + circ(104, 68, 2.8, METAL[0], INK, 1.2) +
    group('p-arm', path('M74 56H103', null, INK, 5) + path('M74 56H103', null, YELLOW[0], 2.6), 'transform="rotate(19 74 56)"') + circ(74, 56, 3.2, METAL[0], INK, 1.2) +
    lamp('p-on', 60, 92, 10, 6, '#7FA08F', '#A8F5C4', '#5BE38F') + text(75, 98, 'On', { size: 8, anchor: 'start' }) + scorch(114, 40, 1.3),
  live(g, s) { set(g, 'p-arm', 'transform', `rotate(${s.on ? -19 : 19} 74 56)`); show(g, 'p-on', s.on ? 1 : 0); showBroken(g, s) },
}

const IN = (n: number, side: string, x: number): PinDef => ({ id: `IN${n}`, name: `IN${n} (direction)`, help: `HIGH joins OUT${n} to the + of the battery, LOW joins it to GND. Use it with IN${n % 2 ? n + 1 : n - 1} for the ${side} motor.`, at: [x, 19], role: 'digital' })
const EN = (id: string, side: string, x: number): PinDef => ({ id, name: `${id} (speed)`, help: `Speed of the ${side} motor: connect it to a pin that can dim, for analogWrite. Left empty, it is full speed.`, at: [x, 19], role: 'digital' })
const OUT = (n: number, at: PinDef['at']): PinDef => ({ id: `OUT${n}`, name: `OUT${n}`, help: `Connect one wire of the ${n < 3 ? 'left' : 'right'} motor here, and the other to OUT${n % 2 ? n + 1 : n - 1}.`, at, role: 'passive' })
/** Screw terminal: a blue block with one screw for each wire */
const screws = (x: number, y: number, w: number, h: number, at: [number, number][]) => rect(x, y, w, h, 3, SKY[0], INK) + rect(x + 1.5, y + h - 5, w - 3, 3.6, 1.4, SKY[2]) + at.map(([a, b]) => circ(a, b, 6, METAL[0], INK, 1.2) + path(`M${a - 3.4} ${b - 2.4}l6.8 4.8`, null, INK, 1.6)).join('')
export const l298n: PartDef = {
  type: 'l298n', name: 'Motor driver', group: 'Switching', words: ['l298n', 'h-bridge', 'robot', 'car', 'wheels', 'forward', 'backward', 'direction'],
  help: 'Lets a board drive two motors both ways from their own battery. The motors get about 2 V less than the battery gives.',
  size: [20, 20], anchor: [0, 0], mount: 'base',
  pins: [
    { id: '12V', name: '12V (battery +)', help: 'Power for the motors: connect the + of a battery of 7 to 12 volts.', at: [3, 19], role: 'power' },
    { id: 'GND', name: 'GND (ground)', help: 'Connect it to the - of the battery, and to GND on the board too.', at: [5, 19], role: 'ground' },
    { id: '5V', name: '5V (power out)', help: 'Gives 5 volts while the battery has 7 to 12 volts. It can power a board.', at: [7, 19], role: 'power' },
    EN('ENA', 'left', 10), IN(1, 'left', 11), IN(2, 'left', 12), IN(3, 'right', 13), IN(4, 'right', 14), EN('ENB', 'right', 15),
    OUT(1, [1, 8]), OUT(2, [1, 10]), OUT(3, [19, 8]), OUT(4, [19, 10]),
  ],
  props: [], controls: [], stateKeys: ['on', 'broken'],
  draw: () => [80, 100].map(y => lead(`M26 ${y}H10`) + lead(`M174 ${y}H190`)).join('') + [30, 50, 70].map(x => lead(`M${x} 170V190`)).join('') + pcb(14, 4, 172, 172, 5, BOARD) + [[23, 13], [177, 13], [177, 167]].map(([x, y]) => mountHole(x, y, 4)).join('') +
    screws(18, 68, 24, 44, [[30, 80], [30, 100]]) + screws(158, 68, 24, 44, [[170, 80], [170, 100]]) + screws(19, 146, 62, 24, [[30, 157], [50, 157], [70, 157]]) +
    [1, 2].map(n => text(46, 63 + n * 20, `OUT${n}`, { anchor: 'start', size: 8 }) + text(154, 63 + n * 20, `OUT${n + 2}`, { anchor: 'end', size: 8 })).join('') + [['12V', 30], ['GND', 50], ['5V', 70]].map(([s, x]) => text(+x, 142, s, { size: 8 })).join('') +
    // The metal fins keep the big chip under them cool
    rect(62, 10, 76, 46, 2, PLASTIC[0], INK) + Array.from({ length: 6 }, (_, i) => rect(67 + i * 11.6, 12, 6, 42, 1, PLASTIC[2]) + rect(67 + i * 11.6, 12, 1.8, 42, .8, PLASTIC[1])).join('') +
    Array.from({ length: 7 }, (_, i) => rect(77.5 + i * 7, 82, 3, 9, .6, METAL[0], INK, .8)).join('') + rect(72, 60, 56, 23, 2, PLASTIC[0], INK, 1.2) + rect(74, 61.8, 52, 1.8, .9, PLASTIC[1]) + text(100, 75.5, 'Motor driver', { size: 8 }) +
    circ(82, 111, 13, METAL[0], INK, 1.2) + path('M70.8 117a12.4 12.4 0 0 0 22.4 0z', PLASTIC[1]) + circ(110, 111, 9, METAL[0], INK, 1.2) + path('M102.5 115a8.5 8.5 0 0 0 15 0z', PLASTIC[1]) +
    lamp('p-on', 132, 122, 10, 6, '#7FA08F', '#A8F5C4', '#5BE38F') + text(146, 128, 'On', { size: 8, anchor: 'start' }) + headerDown(['ENA', 'IN1', 'IN2', 'IN3', 'IN4', 'ENB'], 100, 168, 190) + scorch(104, 70, 1.4),
  live(g, s) { show(g, 'p-on', s.on ? 1 : 0); showBroken(g, s) },
}
