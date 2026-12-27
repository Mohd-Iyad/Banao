// Chips and boards that give a project more: a stepper motor with its driver, a chip for two motors, 16 servos, more inputs and outputs, exact measuring, and the small phone screen
import type { PartDef, PinDef } from './def'
import { BLUE, CREAM, GREEN, INK, LEAF, METAL, NAVY, PLASTIC, RED, WIRE, YELLOW } from './palette'
import { base, BUS, EITHER, GND, ground, small, VCC } from './measuring'
import { chipResistor, circ, dip, group, headerSide, headerUp, lamp, lead, mountHole, path, pcb, rect, scorch, smallChip, text } from './svg'
import { num, set, show, showBroken } from './live'
import { dots } from './letters'

type Look = Pick<PinDef, 'name' | 'help' | 'role'>
const pin = (id: string, at: [number, number], name: string, help: string, role: PinDef['role'] = 'signal'): PinDef => ({ id, name, help, at, role })
/** Middle of the shaft of the big stepper motor */
export const NEMA_SHAFT = [114, 70] as const
const WIRES = [WIRE.black, LEAF[0], BLUE[0], WIRE.red]
const half = (id: string, y: number, driver: string): PinDef => pin(id, [1, y], `${id} (coil ${id[0]})`, `One end of coil ${id[0]}. Connect it to ${driver} of the step driver, or to a motor driver.`, 'passive')
export const nema: PartDef = {
  type: 'nema', name: 'Big stepper motor (NEMA 17)', group: 'Sound and movement', words: ['nema17', 'nema 17', 'bipolar', 'step', 'printer', 'cnc', 'a4988', 'motor', 'exact', 'robot'],
  help: 'A strong motor that turns in exact steps, as in a 3D printer. 200 steps are one full turn. It needs a driver and its own battery.',
  size: [18.5, 14], anchor: [0, 0], mount: 'base',
  pins: [half('A+', 5, '1A'), half('A-', 6, '1B'), half('B+', 7, '2A'), half('B-', 8, '2B')],
  props: [], controls: [], stateKeys: ['angle', 'broken'],
  draw: () => WIRES.map((c, i) => lead(`M10 ${50 + i * 10}H22`) + path(`M20 ${50 + i * 10}C36 ${50 + i * 10} 34 ${61 + i * 6} 52 ${61 + i * 6}`, null, INK, 5) + path(`M20 ${50 + i * 10}C36 ${50 + i * 10} 34 ${61 + i * 6} 52 ${61 + i * 6}`, null, c, 2.8)).join('') + rect(44, 56, 12, 28, 2, CREAM, INK, 1.2) +
    path('M66 8H162L176 22V118L162 132H66L52 118V22z', PLASTIC[0], INK) + path('M68 12H160L172 24V28L160 16H68L56 28V24z', PLASTIC[1]) + [[68, 24], [160, 24], [68, 116], [160, 116]].map(([x, y]) => circ(x, y, 4.4, METAL[0], INK, 1.2) + path(`M${x - 2.4} ${y}h4.8`, null, INK, 1.2)).join('') +
    circ(114, 70, 42, METAL[2], INK, 1.2) + circ(114, 69, 40, METAL[0]) + ['A+', 'A-', 'B+', 'B-'].map((s, i) => text(61, 63.8 + i * 6, s, { size: 5.4 })).join('') +
    group('p-shaft', path('M109 70V38L114 30L119 38V70z', YELLOW[0], INK) + path('M114 70V30L119 38V70z', YELLOW[2]) + circ(114, 70, 11, METAL[0], INK, 1.2) + path('M106.5 65.6h15a8.7 8.7 0 0 0 -15 0z', METAL[2])) + scorch(114, 100, 1.3),
  live(g, s) { set(g, 'p-shaft', 'transform', `rotate(${Math.round(num(s.angle) % 360 * 10) / 10} ${NEMA_SHAFT.join(' ')})`); showBroken(g, s) },
}

const MICRO = 'Leave it empty for full steps.'
const DRIVER: Record<string, Look> = {
  VMOT: { name: 'VMOT (battery +)', help: 'Power for the motor: connect the + of a battery or a supply, 8 to 35 volts.', role: 'power' }, GND: { name: 'GND (battery -)', help: 'Connect it to the - of the battery.', role: 'ground' },
  '2B': { name: '2B (coil B, end 2)', help: 'Connect it to B- of the motor.', role: 'passive' }, '2A': { name: '2A (coil B, end 1)', help: 'Connect it to B+ of the motor.', role: 'passive' }, '1A': { name: '1A (coil A, end 1)', help: 'Connect it to A+ of the motor.', role: 'passive' }, '1B': { name: '1B (coil A, end 2)', help: 'Connect it to A- of the motor.', role: 'passive' },
  VDD: { name: 'VDD (power for the chip)', help: EITHER, role: 'power' }, 'GND.2': { name: 'GND (ground)', help: ground, role: 'ground' },
  ENABLE: { name: 'ENABLE (on or off)', help: 'HIGH lets go of the motor. You can leave it empty.', role: 'signal' },
  MS1: { name: 'MS1 (small steps)', help: `HIGH on MS1 alone makes half steps. ${MICRO}`, role: 'signal' }, MS2: { name: 'MS2 (small steps)', help: `HIGH on MS2 alone makes quarter steps. ${MICRO}`, role: 'signal' }, MS3: { name: 'MS3 (small steps)', help: `HIGH on all three makes steps of one sixteenth. ${MICRO}`, role: 'signal' },
  RESET: { name: 'RESET', help: 'Connect it to SLEEP, the pin beside it. Empty or LOW, the driver does nothing.', role: 'signal' }, SLEEP: { name: 'SLEEP', help: 'LOW lets the driver sleep. Connect it to RESET, the pin beside it.', role: 'signal' },
  STEP: { name: 'STEP', help: 'Each time it goes HIGH, the motor makes one step. Connect it to a digital pin.', role: 'signal' }, DIR: { name: 'DIR (which way)', help: 'HIGH turns one way, and LOW the other way. Connect it to a digital pin.', role: 'signal' },
}
const UPPER = ['VMOT', 'GND', '2B', '2A', '1A', '1B', 'VDD', 'GND.2'], LOWER = ['ENABLE', 'MS1', 'MS2', 'MS3', 'RESET', 'SLEEP', 'STEP', 'DIR'], SHORT: Record<string, string> = { 'GND.2': 'GND', ENABLE: 'EN', RESET: 'RST', SLEEP: 'SLP' }
export const a4988: PartDef = {
  type: 'a4988', name: 'Step driver (A4988)', group: 'Switching', words: ['a4988', 'drv8825', 'stepper', 'driver', 'nema', 'microstep', 'cnc', 'printer', 'motor'],
  help: 'Moves a big stepper motor. One pulse on STEP is one step, and DIR says which way. The motor has its own battery on VMOT.',
  size: [9, 7], anchor: [1, 6], mount: 'legs',
  pins: [...LOWER.map((id, i) => pin(id, [i + 1, 6], DRIVER[id].name, DRIVER[id].help, DRIVER[id].role)), ...UPPER.map((id, i) => pin(id, [i + 1, 1], DRIVER[id].name, DRIVER[id].help, DRIVER[id].role))], joined: [['GND', 'GND.2']],
  props: [], controls: [], stateKeys: ['on', 'broken'],
  draw: () => pcb(3, 4, 84, 62, 3, RED) + [...LOWER, ...UPPER].map((_, i) => circ(10 + i % 8 * 10, i < 8 ? 60 : 10, 2.6, METAL[0], INK, .9)).join('') +
    UPPER.map((s, i) => text(12 + i * 10, 15, SHORT[s] ?? s, { size: 5.4, anchor: 'end', up: true })).join('') + LOWER.map((s, i) => text(12 + i * 10, 55, SHORT[s] ?? s, { size: 5.4, anchor: 'start', up: true })).join('') +
    rect(33, 30, 24, 11, 1.2, PLASTIC[0], INK, 1.2) + text(45, 37.8, 'A4988', { size: 6.2 }) + circ(74, 35.4, 5.4, METAL[0], INK, 1.2) + path('M71 35.4h6M74 32.4v6', null, INK, 1.2) + chipResistor(15, 35.5) + scorch(43, 35, .8),
  live: showBroken,
}

const motor = (id: string, x: number, y: 1 | 4) => pin(id, [x, y], `${id} (to a motor)`, `One wire of a motor. It follows ${id[0]}A, with the strength of the battery.`, 'passive')
const order = (id: string, x: number, y: 1 | 4) => pin(id, [x, y], `${id} (which way)`, `HIGH gives ${id[0]}Y the plus of the battery, and LOW gives it GND. Connect it to a digital pin.`)
const enable = (id: string, x: number, y: 1 | 4, a: number) => pin(id, [x, y], `${id} (motor on, or its speed)`, `HIGH switches ${a}Y and ${a + 1}Y on. Connect it to a pin with ~ and use analogWrite for the speed, or connect it to 5V.`)
const earth = (n: number, x: number, y: 1 | 4) => pin(n > 1 ? `GND.${n}` : 'GND', [x, y], 'GND (ground)', 'Connect it to GND on the board and to the - of the battery. All four GND legs are joined inside.', 'ground')
export const l293d: PartDef = {
  type: 'l293d', name: 'Motor chip (L293D)', group: 'Chips', words: ['l293', 'l293d', 'h-bridge', 'ic', 'chip', 'motor', 'driver', 'robot', 'car', 'forward', 'backward'],
  help: 'A small chip that drives two motors both ways. Each output gives 0.6 A at most. The motors get about 2 V less than the battery gives.',
  size: [9, 5], anchor: [1, 4], mount: 'legs',
  pins: [
    enable('EN1', 1, 4, 1), order('1A', 2, 4), motor('1Y', 3, 4), earth(1, 4, 4), earth(2, 5, 4), motor('2Y', 6, 4), order('2A', 7, 4), pin('VCC2', [8, 4], 'VCC2 (battery +)', 'Power for the motors: connect the + of a battery, 5 to 36 volts.', 'power'),
    enable('EN2', 8, 1, 3), order('3A', 7, 1), motor('3Y', 6, 1), earth(3, 5, 1), earth(4, 4, 1), motor('4Y', 3, 1), order('4A', 2, 1), pin('VCC1', [1, 1], 'VCC1 (power for the chip)', 'It needs 5 volts: 5V, or VIN on an ESP board.', 'power'),
  ],
  joined: [['GND', 'GND.2', 'GND.3', 'GND.4']], props: [], controls: [], stateKeys: ['on', 'broken'],
  draw: () => dip(8, 'L293D', 9, [48, 27.8]) + scorch(45, 25, .8), live: showBroken,
}

const into = (n: number, x: number, y: 1 | 4) => pin(`D${n}`, [x, y], `D${n} (input ${n + 1})`, `HIGH or LOW here is bit ${n}. Connect a button to it, and a 10 kΩ resistor to GND.`)
export const hc165: PartDef = {
  type: 'hc165', name: 'Input chip (8 more inputs)', group: 'Chips', words: ['74hc165', '165', 'ic', 'shift', 'register', 'shiftin', 'buttons', 'inputs', 'more pins', 'chip'],
  help: 'Reads 8 buttons with only 3 pins of the board. It looks at all of them at once, and then the bits come out one by one.',
  size: [9, 5], anchor: [1, 4], mount: 'legs',
  pins: [
    pin('PL', [1, 4], 'PL (look now)', 'LOW: the chip looks at its 8 inputs. HIGH: it holds what it saw. Connect it to a digital pin. Some chips call it SH/LD.'),
    pin('CP', [2, 4], 'CP (clock)', 'Each time it goes HIGH, the next bit comes out. Connect it to a digital pin. Some chips call it CLK.'),
    into(4, 3, 4), into(5, 4, 4), into(6, 5, 4), into(7, 6, 4), pin('Q7N', [7, 4], 'Q7* (the opposite)', 'The opposite of Q7. You can leave it empty.', 'digital'), pin('GND', [8, 4], 'GND (ground)', ground, 'ground'),
    pin('Q7', [8, 1], 'Q7 (bits out)', 'The bits come out here, D7 first. Connect it to a digital pin. Some chips call it QH.', 'digital'), pin('DS', [7, 1], 'DS (from the next chip)', 'Connect it to Q7 of another chip for 8 more inputs, or to GND.'),
    into(0, 6, 1), into(1, 5, 1), into(2, 4, 1), into(3, 3, 1), pin('CE', [2, 1], 'CE (clock on)', 'LOW lets the clock work. Connect it to GND.'), pin('VCC', [1, 1], 'VCC (power)', 'Power for the chip. ' + EITHER, 'power'),
  ],
  props: [], controls: [], stateKeys: ['broken'], draw: () => dip(8, '74HC165', 9, [48, 27.8]) + scorch(45, 25, .8), live: showBroken,
}

export const ads1115: PartDef = {
  ...base(14, 10, [VCC, GND, ...BUS, ['ADDR', 'ADDR (address)', 'Empty or on GND: 0x48. On VCC: 0x49. On SDA: 0x4A. On SCL: 0x4B.', 'signal'], ['ALRT', 'ALRT (alarm)', 'An alarm that the program can set on a real one. It does nothing in Banao, so leave it empty.', 'digital'],
    ...Array.from({ length: 4 }, (_, i): [string, string, string, PinDef['role']] => [`A${i}`, `A${i} (measures)`, 'Measures a voltage from 0 up to the voltage on VCC. Connect a sensor or a knob here.', 'analog'])]),
  type: 'ads1115', name: 'Measuring board (ADS1115)', group: 'Chips', words: ['ads1115', 'ads1015', 'adc', 'analog', 'voltage', '16 bit', 'i2c', 'measure', 'exact', 'inputs'],
  help: 'Gives the board 4 pins that measure voltage, much finer than its own: in steps of less than a thousandth of a volt.',
  stateKeys: ['broken'],
  draw: () => small(14, 10, NAVY, ['VCC', 'GND', 'SCL', 'SDA', 'ADDR', 'ALRT', 'A0', 'A1', 'A2', 'A3'], mountHole(11, 11, 3) + mountHole(129, 11, 3) + smallChip(52, 14, 36, 18) + text(70, 26, '1115', { size: 9 }) + chipResistor(34, 18) + chipResistor(34, 30) + chipResistor(106, 24) + scorch(70, 23, .9)),
  live: showBroken,
}

const many = <T>(f: (n: number) => T) => Array.from({ length: 16 }, (_, i) => f(i))
export const pca9685: PartDef = {
  type: 'pca9685', name: 'Servo board (16 servos)', group: 'Switching', words: ['pca9685', 'servo', 'pwm', '16', 'robot', 'arm', 'i2c', 'leg', 'dim', 'led'],
  help: 'Works up to 16 servos with only two wires of the board. The servos get their power from their own supply on V+.',
  size: [22, 15], anchor: [0, 0], mount: 'base',
  pins: [
    pin('GND', [1, 4], 'GND (ground)', ground, 'ground'), pin('OE', [1, 5], 'OE (all off)', 'HIGH switches all outputs off. You can leave it empty.'), pin('SCL', [1, 6], BUS[0][1], BUS[0][2]), pin('SDA', [1, 7], 'SDA (data)', 'The orders come in here. Connect it to A4 on an Uno, 21 on an ESP32 (8 on an S3 or C3), or D2 on an ESP8266.'),
    pin('VCC', [1, 8], 'VCC (power for the chip)', EITHER, 'power'), pin('V+', [1, 9], 'V+ (power for the servos)', 'Joined to the screw V+. For more than one small servo, use the screws and a supply of 5 volts.', 'power'),
    pin('V+.2', [10, 1], 'V+ (servo power, screw)', 'The + of a supply of 5 to 6 volts for the servos.', 'power'), pin('GND.2', [12, 1], 'GND (servo power, screw)', 'The - of the supply for the servos. It is joined to GND.', 'ground'),
    ...many(n => pin(`S${n}`, [n + 5, 11], `PWM ${n} (signal)`, `The signal for servo ${n}. Connect the orange wire of a servo.`, 'digital')), ...many(n => pin(`V${n}`, [n + 5, 12], `V+ of servo ${n}`, 'Power for this servo. Connect its red wire.', 'power')), ...many(n => pin(`G${n}`, [n + 5, 13], `GND of servo ${n}`, 'Ground for this servo. Connect its brown wire.', 'ground')),
  ],
  joined: [['V+', 'V+.2', ...many(n => `V${n}`)], ['GND', 'GND.2', ...many(n => `G${n}`)]], props: [], controls: [], stateKeys: ['on', 'broken'],
  draw: () => lead('M100 24V10') + lead('M120 24V10') + pcb(18, 16, 196, 128, 5, BLUE) + [[206, 26], [206, 78], [28, 26]].map(([x, y]) => mountHole(x, y, 3.2)).join('') + headerSide(['GND', 'OE', 'SCL', 'SDA', 'VCC', 'V+'], 10, 22, 40) +
    rect(90, 18, 40, 24, 2, GREEN[0], INK, 1.2) + [[100, 'V+'], [120, 'GND']].map(([x, s]) => circ(+x, 30, 6.4, METAL[0], INK, 1.2) + path(`M${+x - 3.4} ${28}l6.8 4`, null, INK, 1.5) + text(+x, 52, s, { size: 8 })).join('') +
    rect(94, 62, 34, 20, 1.5, PLASTIC[0], INK, 1.2) + rect(96, 63.6, 30, 1.8, .8, PLASTIC[1]) + text(111, 75, 'PCA9685', { size: 6.8 }) + circ(170, 56, 15, METAL[0], INK, 1.2) + path('M156.6 62a14.4 14.4 0 0 0 26.8 0z', PLASTIC[1]) + lamp('p-on', 66, 78, 9, 5.4, RED[2], '#FF8A75', '#FF4B36') + chipResistor(72, 66) + chipResistor(142, 74) +
    many(n => text(50 + n * 10, 101.5, n, { size: 7 })).join('') + [[110, YELLOW], [120, RED], [130, PLASTIC]].map(([y, c]) => rect(45, +y - 5, 160, 10, 1, (c as readonly string[])[0], INK, .9)).join('') + many(n => [110, 120, 130].map(y => rect(48.4 + n * 10, y - 1.6, 3.2, 3.2, .4, METAL[1], INK, .7)).join('')).join('') +
    [['PWM', 110], ['V+', 120], ['GND', 130]].map(([s, y]) => text(42, +y + 2.7, s, { size: 7, anchor: 'end' })).join('') + scorch(111, 72, 1.1),
  live(g, s) { show(g, 'p-on', s.on ? 1 : 0); showBroken(g, s) },
}

/** Where the dots of the phone screen begin, and how big one is */
export const NOKIA = { x: 11.7, y: 56.8, size: 1.15 }
export const nokiaDots = (s: { dots?: unknown }) => dots(typeof s.dots === 'string' ? s.dots : '', NOKIA.x, NOKIA.y, 84, 48, NOKIA.size)
export const NOKIA_BACK = ['#A9BDA4', '#D8F0DC'] as const
const TOP = ['RST', 'CE', 'DC', 'DIN', 'CLK', 'VCC', 'BL', 'GND'], WANTS = 'On an Uno, put a 10 kΩ resistor in this wire.'
const NOKIA_PINS: Look[] = [
  { name: 'RST (start again)', help: 'LOW empties the screen. Connect it to a digital pin.', role: 'signal' }, { name: 'CE (choose)', help: `LOW while the board talks to the screen. ${WANTS}`, role: 'signal' }, { name: 'DC (dots or orders)', help: `HIGH: dots are coming. LOW: an order. ${WANTS}`, role: 'signal' },
  { name: 'DIN (data)', help: `The picture comes in here. ${WANTS}`, role: 'signal' }, { name: 'CLK (clock)', help: `Keeps time for the data. ${WANTS}`, role: 'signal' }, { name: 'VCC (power)', help: 'Power for the screen. It needs 3.3 volts: 3V3 on the board, never 5V.', role: 'power' },
  { name: 'BL (light)', help: 'Connect it to 3V3 for the light behind the picture, or leave it empty.', role: 'power' }, { name: 'GND (ground)', help: ground, role: 'ground' },
]
export const nokia: PartDef = {
  type: 'nokia', name: 'Phone screen (Nokia 5110)', group: 'Lights', words: ['nokia', '5110', 'pcd8544', '84x48', 'display', 'lcd', 'spi', 'pictures', 'graphics', 'text'],
  help: 'The screen of an old phone, with 84 by 48 dark dots. It shows text and drawings, and needs very little electricity.',
  size: [12, 13.5], anchor: [0, 0], mount: 'base', pins: TOP.map((id, i) => ({ id, at: [2.5 + i, 1], ...NOKIA_PINS[i] })), props: [], controls: [], stateKeys: ['dots', 'light', 'broken'],
  draw: () => pcb(1, 18, 118, 116, 5, BLUE) + [[9, 26], [111, 26], [9, 126], [111, 126]].map(([x, y]) => mountHole(x, y, 3)).join('') + headerUp(TOP, 25, 21, 10) + rect(5, 49, 110, 70, 3, METAL[0], INK) + rect(7, 51, 106, 1.4, .7, METAL[1]) +
    rect(9.5, 54, 101, 60.5, 1.5, NOKIA_BACK[0], INK, 1.2) + group('p-back', rect(10.1, 54.6, 99.8, 59.3, 1, NOKIA_BACK[1]), 'opacity="0"') + `<path class="p-dots" d="" fill="none" stroke="${INK}" stroke-width="${NOKIA.size}" stroke-linecap="square"/>` + scorch(60, 84, 1.4),
  live(g, s) { set(g, 'p-dots', 'd', s.broken ? '' : nokiaDots(s)); show(g, 'p-back', s.broken ? 0 : num(s.light)); showBroken(g, s) },
}
