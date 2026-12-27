// The joystick, the display with four digits, the clock module, the card reader and the tilt sensor
import type { PartDef, PinDef } from './def'
import { BLUE, BOARD, CREAM, FROST, GLOW, GREEN, INK, METAL, NAVY, PLASTIC, RED, YELLOW } from './palette'
import { chipResistor, circ, group, headerDown, headerSide, lamp, mountHole, path, pcb, rect, scorch, smallChip, text } from './svg'
import { num, set, show, showBroken } from './live'

const share = (v: unknown) => Math.min(1, Math.max(0, num(v as number, .5)))
const side = (id: string, y: number, name: string, help: string, role: PinDef['role']): PinDef => ({ id, name, help, at: [1, y], role })
const ground = 'Connect it to GND on the board.', SDA = 'Connect it to A4 on an Uno, 21 on an ESP32 (8 on an S3 or C3), or D2 on an ESP8266.', SCL = 'Connect it to A5 on an Uno, 22 on an ESP32 (9 on an S3 or C3), or D1 on an ESP8266.'

/** Middle of the stick, and how far it goes to each side */
export const JOY = { x: 92, y: 60, reach: 15 }
/** Where the stick is, from its middle, in drawing units */
export const leaning = (s: { x?: unknown; y?: unknown }) => [share(s.x), share(s.y)].map(v => Math.round((v * 2 - 1) * JOY.reach * 10) / 10) as [number, number]
export const joystick: PartDef = {
  type: 'joystick', name: 'Joystick', group: 'Inputs', words: ['game', 'stick', 'controller', 'gamepad', 'ky-023', 'direction', 'xy', 'thumb'],
  help: 'A stick you can push to all sides, and press down. It tells the board how far left or right, and how far up or down it is.',
  size: [15, 12], anchor: [0, 0], mount: 'base',
  pins: [
    side('GND', 4, 'GND (ground)', ground, 'ground'), side('5V', 5, '+5V (power)', 'Connect it to 5V on an Uno, or to 3V3 on an ESP board.', 'power'),
    side('VRx', 6, 'VRx (left and right)', 'A voltage that rises when the stick goes to the right. Connect it to a pin that measures, like A0.', 'analog'),
    side('VRy', 7, 'VRy (up and down)', 'A voltage that rises when the stick goes down. Connect it to a pin that measures, like A1.', 'analog'),
    side('SW', 8, 'SW (press)', 'Joined to GND while the stick is pressed down. Use INPUT_PULLUP in the code.', 'signal'),
  ],
  props: [], controls: [
    { id: 'x', name: 'Left and right', kind: 'slider', default: .5, min: 0, max: 1, step: .01, unit: '', low: 'Left', high: 'Right' },
    { id: 'y', name: 'Up and down', kind: 'slider', default: .5, min: 0, max: 1, step: .01, unit: '', low: 'Up', high: 'Down' },
    { id: 'down', name: 'Press the stick', kind: 'press' },
  ],
  stateKeys: ['x', 'y', 'down', 'broken'],
  draw: () => pcb(18, 6, 126, 108, 5, NAVY) + [[136, 14], [136, 106], [54, 14], [54, 106]].map(([x, y]) => mountHole(x, y, 3.2)).join('') + headerSide(['GND', '+5V', 'VRx', 'VRy', 'SW'], 10, 22, 40) +
    rect(58, 26, 68, 68, 5, METAL[0], INK) + rect(60, 88.6, 64, 3.6, 1.6, METAL[2]) + circ(JOY.x, JOY.y, 30, PLASTIC[2], INK) +
    group('p-stick', circ(JOY.x, JOY.y, 21, PLASTIC[0], INK) + circ(JOY.x, JOY.y - 1, 16.5, PLASTIC[1]) + circ(JOY.x, JOY.y, 13.5, PLASTIC[0]) + group('p-press', circ(JOY.x, JOY.y, 17, null, YELLOW[0], 3.4), 'opacity="0" pointer-events="none"')) + scorch(92, 60, 1.4),
  live(g, s) { set(g, 'p-stick', 'transform', `translate(${leaning(s).join(' ')})`); show(g, 'p-press', s.down ? 1 : 0); showBroken(g, s) },
  grab: [{ control: 'x', at: [JOY.x / 10, JOY.y / 10], r: 3, stick: { y: 'y', reach: JOY.reach / 10 } }],
}

/** Left end of each digit, their top, and the size of one */
const DIGIT = { x: [69, 96, 135, 162], y: 32, w: 16, h: 34 }
export const DIGIT_SIZE = 4.6
const bars = (x: number): string[] => { const { y, w, h } = DIGIT, half = h / 2, long = half - 5; return [`M${x + 2.5} ${y}h${w - 5}`, `M${x + w} ${y + 2.5}v${long}`, `M${x + w} ${y + half + 2.5}v${long}`, `M${x + 2.5} ${y + h}h${w - 5}`, `M${x} ${y + half + 2.5}v${long}`, `M${x} ${y + 2.5}v${long}`, `M${x + 2.5} ${y + half}h${w - 5}`] }
const COLON = `M123.5 ${DIGIT.y + 10}h.01M123.5 ${DIGIT.y + 24}h.01`
/** The bars that are lit, from two hex digits for each place: bit 0 is the top bar, bit 7 of the second place is the colon */
export function fourDigits(s: { segs?: unknown }): string {
  if (typeof s.segs !== 'string' || !/^[\da-f]{8}$/.test(s.segs)) return ''
  const all = s.segs
  return DIGIT.x.map((x, i) => { const v = parseInt(all.slice(i * 2, i * 2 + 2), 16); return bars(x).filter((_, b) => v >> b & 1).join('') + (i === 1 && v & 128 ? COLON : '') }).join('')
}
export const fourdigit: PartDef = {
  type: 'fourdigit', name: 'Number display (4 digits)', group: 'Lights', words: ['tm1637', 'clock', 'seven segment', '7 segment', 'digits', 'time', 'score', 'timer', 'counter', 'display'],
  help: 'Shows numbers up to 9999, or a time with two dots in the middle. A chip on its back looks after the bars, so two wires are enough.',
  size: [21, 10], anchor: [0, 0], mount: 'base',
  pins: [
    side('CLK', 4, 'CLK (clock)', 'Keeps time for the data. Connect it to a digital pin.', 'signal'), side('DIO', 5, 'DIO (data)', 'The numbers come in here. Connect it to a digital pin.', 'signal'),
    side('VCC', 6, 'VCC (power)', 'Power for the display. Connect it to 5V on an Uno, or to 3V3 on an ESP board.', 'power'), side('GND', 7, 'GND (ground)', ground, 'ground'),
  ],
  props: [], controls: [], stateKeys: ['segs', 'bright', 'broken'],
  draw: () => pcb(18, 4, 188, 92, 5, BLUE) + headerSide(['CLK', 'DIO', 'VCC', 'GND'], 10, 22, 40) + rect(56, 17, 144, 64, 3, PLASTIC[0], INK) + rect(58, 18.8, 140, 1.8, .9, PLASTIC[1]) + rect(57.4, 76, 141.2, 3.6, 1.5, PLASTIC[2]) +
    path(DIGIT.x.map(x => bars(x).join('')).join('') + COLON, null, PLASTIC[1], DIGIT_SIZE) +
    `<path class="p-halo" d="" fill="none" stroke="${GLOW.red}" stroke-opacity=".28" stroke-width="${DIGIT_SIZE + 3.4}" stroke-linecap="round"/><path class="p-bars" d="" fill="none" stroke="${GLOW.red}" stroke-width="${DIGIT_SIZE}" stroke-linecap="round"/>` + scorch(128, 49, 1.4),
  live(g, s) { const d = s.broken ? '' : fourDigits(s); for (const c of ['p-halo', 'p-bars']) { set(g, c, 'd', d); show(g, c, .5 + .5 * Math.sqrt(share(s.bright))) } showBroken(g, s) },
}

export const rtc: PartDef = {
  type: 'rtc', name: 'Clock module', group: 'Sensors', words: ['rtc', 'ds3231', 'ds1307', 'time', 'date', 'real time clock', 'alarm', 'watch', 'i2c'],
  help: 'Knows the date and the time, even when the board has no power, because it has its own battery. Here it starts with the time of your computer.',
  size: [19, 13], anchor: [0, 0], mount: 'base',
  pins: [
    side('32K', 4, '32K (fast ticks)', 'Ticks 32768 times a second. With a wire on it Banao has to work harder, so leave it empty if you do not need it.', 'signal'), side('SQW', 5, 'SQW (alarm)', 'Goes LOW when an alarm goes off, or ticks from 1 to 8192 times a second, as the code asks. For an alarm, connect it to a pin that can interrupt, like 2 on an Uno.', 'signal'),
    side('SCL', 6, 'SCL (clock)', 'Keeps time for the data. ' + SCL, 'signal'), side('SDA', 7, 'SDA (data)', 'The time comes out here. ' + SDA, 'signal'),
    side('VCC', 8, 'VCC (power)', 'Power for the clock. It works with 3.3 volts and with 5 volts.', 'power'), side('GND', 9, 'GND (ground)', ground, 'ground'),
  ],
  props: [], controls: [], stateKeys: ['on', 'broken'],
  draw: () => pcb(18, 6, 166, 118, 5, BOARD) + [[176, 14], [176, 116]].map(([x, y]) => mountHole(x, y, 3.4)).join('') + headerSide(['32K', 'SQW', 'SCL', 'SDA', 'VCC', 'GND'], 10, 22, 40) + smallChip(58, 42, 26, 40) + chipResistor(70, 100) + lamp('p-on', 50, 16, 9, 5.4, RED[2], '#FF8A75', '#FF4B36') +
    circ(131, 65, 39, PLASTIC[0], INK) + circ(131, 65, 33, METAL[0], INK, 1.2) + path('M99.4 72a32 32 0 0 0 63.2 0a34 34 0 0 1 -63.2 0z', METAL[2]) + path('M124 58h14M131 51v14', null, INK, 2.2) + text(131, 84, 'Battery', { size: 9, fill: INK }) + rect(92, 59, 9, 12, 1.5, METAL[1], INK, 1.2) + scorch(71, 62, 1.1),
  live(g, s) { show(g, 'p-on', s.on ? 1 : 0); showBroken(g, s) },
}

/** Where the card and the tag lie, and where they are held on the reader */
export const CARD = { card: { x: 239, y: 38, on: [86, 50] }, tag: { x: 239, y: 112, on: [86, 116] } } as const
const mover = (id: 'card' | 'tag', drawing: string) => group(`p-${id}`, drawing, 'transform="translate(0 0)"')
export const held = (s: Record<string, unknown>, id: 'card' | 'tag') => s[id] ? [CARD[id].on[0] - CARD[id].x, CARD[id].on[1] - CARD[id].y] as const : [0, 0] as const
export const rfid: PartDef = {
  type: 'rfid', name: 'Card reader', group: 'Sensors', words: ['rfid', 'rc522', 'mfrc522', 'nfc', 'tag', 'key', 'lock', 'door', 'badge', 'card', 'spi'],
  help: 'Reads the number of a card that is held close, through the air. Every card has a different number. It needs 3.3 volts, not 5.',
  size: [30, 15], anchor: [0, 0], mount: 'base',
  pins: [
    side('SDA', 4, 'SDA (choose)', 'LOW while the board talks to the reader. Connect it to 10 on an Uno, 5 on an ESP32 (10 on an S3, 7 on a C3), or D8 on an ESP8266.', 'signal'),
    side('SCK', 5, 'SCK (clock)', 'Keeps time for the data. Connect it to 13 on an Uno, 18 on an ESP32 (12 on an S3, 4 on a C3), or D5 on an ESP8266.', 'signal'),
    side('MOSI', 6, 'MOSI (data in)', 'The board talks here. Connect it to 11 on an Uno, 23 on an ESP32 (11 on an S3, 6 on a C3), or D7 on an ESP8266.', 'signal'),
    side('MISO', 7, 'MISO (data out)', 'The reader answers here. Connect it to 12 on an Uno, 19 on an ESP32 (13 on an S3, 5 on a C3), or D6 on an ESP8266.', 'digital'),
    side('IRQ', 8, 'IRQ (news)', 'Goes LOW when a card answers, if the code asks for it. Connect it to a pin that can interrupt, like 2 on an Uno, with INPUT_PULLUP. You can leave it empty.', 'signal'), side('GND', 9, 'GND (ground)', ground, 'ground'),
    side('RST', 10, 'RST (start again)', 'LOW switches the reader off. Connect it to a digital pin, like 9.', 'signal'), side('3V3', 11, '3.3V (power)', 'Power for the reader. Connect it to 3V3. With 5V it breaks.', 'power'),
  ],
  props: [], controls: [
    { id: 'card', name: 'White card', kind: 'switch', default: false, on: 'On the reader', off: 'Away' },
    { id: 'tag', name: 'Blue tag', kind: 'switch', default: false, on: 'On the reader', off: 'Away' },
  ],
  stateKeys: ['card', 'tag', 'on', 'broken'],
  draw: () => pcb(18, 6, 138, 138, 5, BLUE) + [[146, 16], [146, 134], [54, 16], [54, 134]].map(([x, y]) => mountHole(x, y, 3.4)).join('') + headerSide(['SDA', 'SCK', 'MOSI', 'MISO', 'IRQ', 'GND', 'RST', '3.3V'], 10, 22, 40) +
    [0, 5, 10].map(i => rect(64 + i, 34 + i, 80 - 2 * i, 82 - 2 * i, 9 - i / 2, null, BLUE[1], 1.8)).join('') + smallChip(93, 66, 22, 18) + lamp('p-on', 98, 12, 9, 5.4, RED[2], '#FF8A75', '#FF4B36') + scorch(104, 75, 1.4) +
    mover('card', rect(187, 6, 104, 64, 6, CREAM, INK) + rect(188.4, 64.4, 101.2, 4, 2, METAL[1]) + path('M204 50a16 16 0 0 1 0 -24M213 45a9 9 0 0 1 0 -14', null, BLUE[0], 3) + text(250, 42, 'Card', { size: 13, fill: INK })) +
    mover('tag', circ(265, 112, 9, METAL[0], INK) + circ(265, 112, 5, FROST[1], INK, 1.2) + circ(233, 112, 25, BLUE[0], INK) + circ(233, 112, 19, null, BLUE[1], 1.6) + text(233, 116.5, 'Tag', { size: 13 })),
  live(g, s) { for (const id of ['card', 'tag'] as const) set(g, `p-${id}`, 'transform', `translate(${held(s, id).join(' ')})`); show(g, 'p-on', s.on ? 1 : 0); showBroken(g, s) },
  grab: (['card', 'tag'] as const).flatMap(id => { const c = CARD[id]; return [{ control: id, at: [c.x / 10, c.y / 10] as [number, number], r: 3 }, { control: id, at: [c.on[0] / 10, c.on[1] / 10] as [number, number], r: 2.6 }] }),
}

const TILT_AT = [45, 32]
/** Which way is down: the angle on the drawing (0 is right, 90 is towards you), and how steep it is from 0 to 1 */
export const downhill = (s: { side?: unknown; front?: unknown }) => { const a = num(s.side as number), b = num(s.front as number); return { deg: Math.round(Math.atan2(b, a) * 1800 / Math.PI) / 10, steep: Math.min(1, Math.hypot(a, b) / 90) } }
export const tilt: PartDef = {
  type: 'tilt', name: 'Tilt sensor', group: 'Sensors', words: ['mpu6050', 'mpu-6050', 'gyro', 'gyroscope', 'accelerometer', 'gy-521', 'angle', 'balance', 'level', 'motion', 'i2c'],
  help: 'Feels which way is down and how fast it turns, like the sensor in a phone. The yellow arrow shows which side is low.',
  size: [9, 9], anchor: [1, 8.5], mount: 'legs',
  pins: ([
    ['VCC', 'VCC (power)', 'Power for the sensor. Connect it to 5V on an Uno, or to 3V3 on an ESP board.', 'power'], ['GND', 'GND (ground)', ground, 'ground'],
    ['SCL', 'SCL (clock)', 'Keeps time for the data. ' + SCL, 'signal'], ['SDA', 'SDA (data)', 'The numbers come out here. ' + SDA, 'signal'],
    ['XDA', 'XDA (more parts)', 'For another sensor. You can leave it empty.', 'signal'], ['XCL', 'XCL (more parts)', 'For another sensor. You can leave it empty.', 'signal'],
    ['AD0', 'AD0 (address)', 'Empty: the sensor answers to 0x68. Connected to VCC: it answers to 0x69.', 'signal'], ['INT', 'INT (news)', 'Tells the board that new numbers are ready, or that the sensor moves, if the code asks for it. Connect it to a pin that can interrupt, like 2 on an Uno. You can leave it empty.', 'signal'],
  ] as [string, string, string, PinDef['role']][]).map(([id, name, help, role], i) => ({ id, name, help, role, at: [1 + i, 8.5] })),
  props: [], controls: [
    { id: 'side', name: 'Tilt to the side', kind: 'slider', default: 0, min: -90, max: 90, step: 1, unit: '°', low: 'Left', high: 'Right' },
    { id: 'front', name: 'Tilt to the front', kind: 'slider', default: 0, min: -90, max: 90, step: 1, unit: '°', low: 'Back', high: 'Front' },
  ],
  stateKeys: ['side', 'front', 'broken'],
  draw: () => pcb(.75, .75, 88.5, 73, 4, GREEN) + [[8, 8], [82, 8]].map(([x, y]) => mountHole(x, y, 3)).join('') + smallChip(35, 23, 20, 18) + chipResistor(18, 26) + chipResistor(72, 26) + chipResistor(72, 36) + headerDown(['VCC', 'GND', 'SCL', 'SDA', 'XDA', 'XCL', 'AD0', 'INT'], 10, 66, 85) +
    group('p-tilt', path('M-6 -4.5H16V-13L36 0L16 13V4.5H-6z', YELLOW[0], INK), `transform="translate(${TILT_AT.join(' ')})" opacity="0" pointer-events="none"`) + scorch(45, 32, 1),
  live(g, s) { const { deg, steep } = downhill(s); set(g, 'p-tilt', 'transform', `translate(${TILT_AT.join(' ')}) rotate(${deg}) scale(${(.45 + .75 * steep).toFixed(2)})`); show(g, 'p-tilt', steep > .02 ? 1 : 0); showBroken(g, s) },
}
