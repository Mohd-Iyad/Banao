// The stepper motor with its driver board, and the Bluetooth module with a phone
import type { PartDef, PinDef } from './def'
import { BLUE, CREAM, GREEN, INK, METAL, PLASTIC, RED, SKY, WIRE, YELLOW } from './palette'
import { circ, group, headerSide, lamp, path, pcb, rect, scorch, smallChip, text } from './svg'
import { calm, num, set, show, showBroken } from './live'
import { letters } from './letters'

/** Middle of the motor's shaft */
export const STEP_SHAFT = [206, 75] as const
const coil = (n: number): PinDef => ({ id: `IN${n}`, name: `IN${n}`, help: `HIGH switches coil ${n} of the motor on. Connect it to a digital pin. The four coils take turns.`, at: [1, 3 + n], role: 'digital' })
export const stepper: PartDef = {
  type: 'stepper', name: 'Stepper motor', group: 'Sound and movement', words: ['step', '28byj-48', 'uln2003', 'turn', 'exact', 'clock', 'motor', 'rotate', 'robot'],
  help: 'A slow, strong motor that turns in tiny steps, so your code knows how far it went. 2048 steps are one full turn.',
  size: [27, 15], anchor: [0, 0], mount: 'base',
  pins: [coil(1), coil(2), coil(3), coil(4),
    { id: 'GND', name: '- (ground)', help: 'Connect it to GND on the board.', at: [1, 8], role: 'ground' }, { id: 'VCC', name: '+ (power)', help: 'Power for the motor. Connect it to 5V, or to VIN on an ESP board.', at: [1, 9], role: 'power' }],
  props: [], controls: [], stateKeys: ['angle', 'c1', 'c2', 'c3', 'c4', 'broken'],
  draw: () => [WIRE.orange, YELLOW[0], RED[1], BLUE[1], WIRE.red].map((c, i) => path(`M112 ${59 + i * 8}C132 ${59 + i * 8} 132 ${67 + i * 4} 152 ${67 + i * 4}`, null, INK, 5) + path(`M112 ${59 + i * 8}C132 ${59 + i * 8} 132 ${67 + i * 4} 152 ${67 + i * 4}`, null, c, 2.8)).join('') +
    pcb(18, 12, 92, 126, 5, GREEN) + headerSide(['IN1', 'IN2', 'IN3', 'IN4', '-', '+'], 10, 22, 40) + smallChip(56, 58, 34, 18) + rect(98, 52, 14, 46, 2, METAL[1], INK, 1.2) + text(64, 128, 'Motor driver', { size: 9 }) +
    [1, 2, 3, 4].map(n => lamp(`p-c${n}`, 34 + n * 14, 24, 9, 6, RED[2], '#FF8A75', '#FF4B36') + text(38.5 + n * 14, 42, n, { size: 8 })).join('') +
    rect(150, 64, 14, 22, 2, BLUE[2], INK, 1.2) + circ(206, 75, 52, METAL[2], INK) + circ(206, 73, 49.6, METAL[0]) + circ(206, 75, 52, null, INK) + [[154, 26], [258, 124]].map(([x, y]) => circ(x === 154 ? 169 : 243, y === 26 ? 38 : 112, 3.6, PLASTIC[0], INK, 1.2)).join('') + circ(206, 75, 20, METAL[1], INK, 1.2) +
    group('p-shaft', path('M202 75V36L206 28L210 36V75z', YELLOW[0], INK) + path('M206 75V28L210 36V75z', YELLOW[2]) + circ(206, 75, 9, YELLOW[0], INK, 1.2) + circ(206, 75, 4, METAL[0], INK, 1.2) + path('M203 73.4h6', null, INK, 1.2)) + scorch(73, 66, 1.1),
  live(g, s) { set(g, 'p-shaft', 'transform', `rotate(${Math.round(num(s.angle) % 360 * 10) / 10} ${STEP_SHAFT.join(' ')})`); for (const n of [1, 2, 3, 4]) show(g, `p-c${n}`, s[`c${n}`] ? calm() ? .6 : 1 : 0); showBroken(g, s) },
}

/** The buttons on the phone: the letter each one sends, and where it is */
export const PHONE = ([['1', 0, 0, 'Send 1'], ['F', 1, 0, 'Send F (forward)'], ['0', 2, 0, 'Send 0'], ['L', 0, 1, 'Send L (left)'], ['S', 1, 1, 'Send S (stop)'], ['R', 2, 1, 'Send R (right)'], ['B', 1, 2, 'Send B (back)']] as const)
  .map(([letter, c, r, name]) => ({ id: `k${letter}`, letter, name, x: 167 + c * 26, y: 80 + r * 24 }))
export const PHONE_AT = [155.5, 26.5] as const, PHONE_SIZE = .74
/** The end of what the phone heard, in two lines of 8 letters */
export const phoneText = (s: { said?: unknown }) => letters(typeof s.said === 'string' ? s.said : '', '', PHONE_AT[0], PHONE_AT[1], 8, PHONE_SIZE)
export const bluetooth: PartDef = {
  type: 'bluetooth', name: 'Bluetooth module', group: 'Inputs', words: ['hc-05', 'hc05', 'hc-06', 'phone', 'wireless', 'serial', 'app', 'robot', 'car'],
  help: 'Lets a phone talk to the board through the air. The buttons on the phone send one letter each, and it shows what the board sends back.',
  size: [25, 15], anchor: [0, 0], mount: 'base',
  pins: [
    { id: 'EN', name: 'EN (setup)', help: 'Only for changing the name of the module. Leave it empty.', at: [1, 4], role: 'signal' },
    { id: 'VCC', name: 'VCC (power)', help: 'Power for the module. It needs 5 volts: 5V, or VIN on an ESP board.', at: [1, 5], role: 'power' }, { id: 'GND', name: 'GND (ground)', help: 'Connect it to GND on the board.', at: [1, 6], role: 'ground' },
    { id: 'TXD', name: 'TXD (it talks)', help: 'What the phone sends comes out here. Connect it to the pin where the board listens (RX).', at: [1, 7], role: 'digital' },
    { id: 'RXD', name: 'RXD (it listens)', help: 'Connect it to the pin where the board talks (TX). It is made for 3.3 V, so on an Uno use two resistors, 1 kΩ and 2 kΩ.', at: [1, 8], role: 'signal' },
    { id: 'STATE', name: 'STATE (phone or not)', help: 'HIGH while a phone is connected. You can leave it empty.', at: [1, 9], role: 'digital' },
  ],
  props: [], controls: PHONE.map(k => ({ id: k.id, name: k.name, short: k.letter, kind: 'press' })), stateKeys: [...PHONE.map(k => k.id), 'said', 'on', 'broken'],
  draw: () => pcb(18, 22, 92, 88, 4, BLUE) + headerSide(['EN', 'VCC', 'GND', 'TXD', 'RXD', 'STATE'], 10, 22, 40) + rect(62, 30, 42, 72, 2, GREEN[0], INK, 1.2) + rect(68, 58, 28, 24, 1.5, METAL[0], INK, 1.2) + path('M66 52V36H74V48H82V36H90V48H98V36', null, YELLOW[2], 2) + lamp('p-on', 72, 90, 9, 5.4, RED[2], '#FF8A75', '#FF4B36') +
    group('p-air', path('M118 50a26 26 0 0 1 0 32M126 42a38 38 0 0 1 0 48', null, BLUE[1], 3), 'opacity="0" pointer-events="none"') +
    rect(146, 6, 94, 138, 11, PLASTIC[0], INK) + rect(150, 16, 86, 118, 4, SKY[1], INK, 1.2) + rect(152, 19, 82, 44, 3, PLASTIC[2], INK, 1.2) + circ(193, 11, 1.8, PLASTIC[1]) + rect(182, 138, 22, 2.4, 1.2, PLASTIC[1]) +
    `<path class="p-said" d="" fill="none" stroke="${CREAM}" stroke-width="1.5" stroke-linecap="square"/>` +
    PHONE.map(k => rect(k.x - 11, k.y - 10, 22, 20, 4, k.id === 'kS' ? RED[0] : BLUE[0], INK, 1.2) + group(`p-${k.id}`, rect(k.x - 11, k.y - 10, 22, 20, 4, null, YELLOW[0], 3.2), 'opacity="0" pointer-events="none"') + text(k.x, k.y + 4.6, k.letter, { size: 13, weight: 700 })).join('') + scorch(82, 68, 1.1),
  live(g, s) { for (const k of PHONE) show(g, `p-${k.id}`, s[k.id] ? 1 : 0); for (const c of ['p-on', 'p-air']) show(g, c, s.on && !s.broken ? 1 : 0); set(g, 'p-said', 'd', phoneText(s)); showBroken(g, s) },
  grab: PHONE.map(k => ({ control: k.id, at: [k.x / 10, k.y / 10], r: 1.15 })),
}
