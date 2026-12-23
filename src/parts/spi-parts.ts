// Parts that take their bits one after the other: the shift register and the card for files
import type { PartDef, PinDef } from './def'
import { BLUE, CREAM, INK, METAL, PLASTIC, SKY } from './palette'
import { chipResistor, circ, group, headerSide, lead, mountHole, path, pcb, rect, scorch, smallChip, text } from './svg'
import { set, showBroken } from './live'
import { DOT, letters } from './letters'

const leg = (id: string, x: number, y: 1 | 4, name: string, help: string, role: PinDef['role'] = 'signal'): PinDef => ({ id, name, help, at: [x, y], role })
const out = (l: string, n: number, x: number, y: 1 | 4) => leg('Q' + l, x, y, `Q${l} (output ${n + 1})`, `Goes HIGH or LOW for bit ${n}. Put an LED with a 470 Ω resistor here. Some chips call it Q${n}.`, 'digital')
export const hc595: PartDef = {
  type: 'hc595', name: 'Shift register (8 more outputs)', group: 'Switching', words: ['74hc595', '595', 'shift', 'register', 'shiftout', 'spi', 'chip', 'outputs', 'latch', 'more pins'],
  help: 'Turns 3 pins of the board into 8 outputs. The bits go in one after the other, and then all 8 outputs change together.',
  size: [9, 5], anchor: [1, 4], mount: 'legs',
  pins: [
    ...['B', 'C', 'D', 'E', 'F', 'G', 'H'].map((l, i) => out(l, i + 1, i + 1, 4)),
    leg('GND', 8, 4, 'GND (ground)', 'Connect it to GND on the board.', 'ground'),
    leg('QHS', 8, 1, 'QH* (to the next chip)', 'Bits that fall out at the end come out here. Connect it to SER of the next chip, or leave it empty.', 'digital'),
    leg('SRCLR', 7, 1, 'SRCLR (empty it)', 'LOW empties the chip. Connect it to the same plus as VCC. Some chips call it MR.'),
    leg('SRCLK', 6, 1, 'SRCLK (clock)', 'Each time it goes HIGH, the chip takes one bit. Connect it to a digital pin. Some chips call it SHCP.'),
    leg('RCLK', 5, 1, 'RCLK (show, latch)', 'When it goes HIGH, the 8 bits appear on the outputs. Connect it to a digital pin. Some chips call it STCP.'),
    leg('OE', 4, 1, 'OE (outputs on)', 'LOW switches the outputs on. Connect it to GND.'),
    leg('SER', 3, 1, 'SER (data)', 'The bits come in here. Connect it to a digital pin. Some chips call it DS.'),
    out('A', 0, 2, 1),
    leg('VCC', 1, 1, 'VCC (power)', 'Power for the chip. Connect it to 5V on an Uno, or to 3V3 on an ESP board.', 'power'),
  ],
  props: [], controls: [], stateKeys: ['broken'],
  draw: () => [1, 2, 3, 4, 5, 6, 7, 8].map(x => lead(`M${x * 10} 15V10`) + lead(`M${x * 10} 35V40`)).join('') + rect(3, 13, 84, 24, 2.5, PLASTIC[0], INK) + rect(4.5, 32, 81, 3.8, 1.5, PLASTIC[2]) + rect(10, 15, 75, 1.8, .9, PLASTIC[1]) +
    path('M3.7 21a4 4 0 0 1 0 8z', PLASTIC[1], INK, 1) + circ(10, 31, 1.7, CREAM) + text(48, 27.8, '74HC595', { size: 9 }) + scorch(45, 25, .8),
  live: showBroken,
}

/** Where the paper with the list lies, and how large its letters are */
export const LIST = { x: 139.5, y: 25, wide: 17, files: 4, lines: 3, size: .58, low: 97 }
/** The names on the card, and under them the last lines of the file that was saved last */
export function cardList(s: { list?: unknown }): string {
  const all = typeof s.list === 'string' ? s.list : '', cut = LIST.wide * LIST.files
  return letters(all.slice(0, cut), '', LIST.x, LIST.y, LIST.wide, LIST.size) + letters(all.slice(cut), '', LIST.x, LIST.low, LIST.wide, LIST.size)
}
/** How far the card is pulled out */
export const CARD_OUT = 15
const side = (id: string, y: number, name: string, help: string, role: PinDef['role']): PinDef => ({ id, name, help, at: [1, y], role })
export const sdcard: PartDef = {
  type: 'sdcard', name: 'SD card', group: 'Inputs', words: ['sd', 'micro sd', 'memory', 'file', 'files', 'save', 'log', 'logger', 'store', 'data', 'spi', 'write'],
  help: 'Keeps files with text or numbers. The paper shows which files are on the card. They stay after Stop, until you open another circuit or close the page.',
  size: [28, 15], anchor: [0, 0], mount: 'base',
  pins: [
    side('GND', 5, 'GND (ground)', 'Connect it to GND on the board.', 'ground'), side('VCC', 6, 'VCC (power)', 'Power for the card. It needs 5 volts: 5V, or VIN on an ESP board.', 'power'),
    side('MISO', 7, 'MISO (data out)', 'The card answers here. Connect it to 12 on an Uno, 19 on an ESP32, or D6 on an ESP8266.', 'digital'),
    side('MOSI', 8, 'MOSI (data in)', 'The board talks here. Connect it to 11 on an Uno, 23 on an ESP32, or D7 on an ESP8266.', 'signal'),
    side('SCK', 9, 'SCK (clock)', 'Keeps time for the data. Connect it to 13 on an Uno, 18 on an ESP32, or D5 on an ESP8266.', 'signal'),
    side('CS', 10, 'CS (choose)', 'LOW while the board talks to the card. Connect it to 10 on an Uno, 5 on an ESP32, or D8 on an ESP8266.', 'signal'),
  ],
  props: [], controls: [{ id: 'card', name: 'Card', kind: 'switch', default: true, on: 'In', off: 'Out' }],
  stateKeys: ['card', 'list', 'broken'],
  draw: () => pcb(18, 24, 92, 102, 5, BLUE) + [[27, 33], [27, 117], [101, 33], [101, 117]].map(([x, y]) => mountHole(x, y, 3.2)).join('') + headerSide(['GND', 'VCC', 'MISO', 'MOSI', 'SCK', 'CS'], 10, 22, 50) + smallChip(56, 34, 16, 10) + chipResistor(88, 39) + chipResistor(66, 116) +
    group('p-card', rect(74, 61, 42, 30, 2.5, PLASTIC[0], INK) + rect(110, 63, 3, 26, 1, PLASTIC[1])) + rect(60, 54, 44, 44, 2, METAL[0], INK) + rect(62, 56, 40, 2, 1, METAL[1]) + rect(62, 93, 40, 3.4, 1, METAL[2]) + text(82, 79, 'Card', { size: 10, fill: INK }) +
    rect(133, 4, 142, 141, 3, CREAM, INK) + rect(133.8, 4.8, 140.4, 16, 2.4, SKY[0]) + text(204, 16, 'Files on the card', { size: 9.5, fill: INK }) + rect(139, 84, 130, 1.2, .6, METAL[2]) + text(204, 93.5, 'Last lines saved', { size: 8, fill: INK }) +
    `<path class="p-list" d="" fill="none" stroke="${INK}" stroke-width="${(DOT.size * LIST.size).toFixed(2)}" stroke-linecap="square"/>` + scorch(66, 66, 1.2),
  live(g, s) { set(g, 'p-card', 'transform', `translate(${s.card === false || s.card === 0 ? CARD_OUT : 0} 0)`); set(g, 'p-list', 'd', cardList(s)); showBroken(g, s) },
  grab: [{ control: 'card', at: [10.4, 7.6], r: 2.2 }],
}
