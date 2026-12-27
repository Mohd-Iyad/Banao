import type { PartDef, PinDef } from './def'
import { BLUE, CREAM, GLOW, GREEN, INK, PLASTIC } from './palette'
import { group, headerSide, headerUp, lead, mountHole, path, pcb, rect, scorch } from './svg'
import { seen, set, show, showBroken } from './live'
import { DOT, dots, LETTER, letters } from './letters'

/** Middle of the first dot of the first letter */
export const LCD_AT = [78, 53] as const
type Spot = readonly [number, number]
export const lcdText = (s: { text?: unknown; glyphs?: unknown }, at: Spot = LCD_AT, wide = 16, lines = 2) => letters(typeof s.text === 'string' ? s.text : '', typeof s.glyphs === 'string' ? s.glyphs : '', at[0], at[1], wide, 1, lines)
const cells = ([x0, y0]: Spot) => Array.from({ length: 32 }, (_, i) => { const x = x0 - 1.6 + i % 16 * LETTER.x, y = y0 - 1.8 + (i < 16 ? 0 : LETTER.y); return `M${x.toFixed(1)} ${y.toFixed(1)}h${DOT.x * 5 + 1}v${DOT.y * 8}h-${DOT.x * 5 + 1}z` }).join('')
/** The glass of a two-line screen in its black frame, with the lit layer p-light and the letters p-text */
export const glass = (at: Spot) => { const [x, y] = [at[0] - 78, at[1] - 53]; return rect(x + 58, y + 20, 238, 100, 4, PLASTIC[0], INK) + rect(x + 61, y + 23, 232, 2.2, 1.1, PLASTIC[1]) + rect(x + 60, y + 113, 234, 5, 2, PLASTIC[2]) +
  rect(x + 67, y + 41, 220, 58, 3, BLUE[2], INK) + group('p-light', rect(x + 67, y + 41, 220, 58, 3, BLUE[0], INK), 'opacity="0"') + `<path d="${cells(at)}" fill="${INK}" fill-opacity=".12"/>` +
  `<path class="p-text" d="" fill="none" stroke="${CREAM}" stroke-width="${DOT.size}" stroke-linecap="square" opacity=".3"/>` }

export const lcd1602: PartDef = {
  type: 'lcd1602', name: 'I2C screen (2 lines)', group: 'Lights', words: ['lcd', 'display', 'text', 'letters', 'words', '1602', '16x2', 'i2c', 'screen'],
  help: 'Shows two lines of 16 letters. It needs only two wires for its data, because of the small chip on its back.',
  size: [31, 14], anchor: [0, 0], mount: 'base',
  pins: [
    { id: 'GND', name: 'GND (ground)', help: 'Connect it to GND on the board.', at: [1, 5], role: 'ground' },
    { id: 'VCC', name: 'VCC (power)', help: 'Power for the screen. It needs 5 volts: 5V, or VIN on an ESP board.', at: [1, 6], role: 'power' },
    { id: 'SDA', name: 'SDA (data)', help: 'The letters come in here. Connect it to A4 on an Uno, 21 on an ESP32 (8 on an S3 or C3), or D2 on an ESP8266.', at: [1, 7], role: 'signal' },
    { id: 'SCL', name: 'SCL (clock)', help: 'Keeps time for the data. Connect it to A5 on an Uno, 22 on an ESP32 (9 on an S3 or C3), or D1 on an ESP8266.', at: [1, 8], role: 'signal' },
  ],
  props: [], controls: [], stateKeys: ['text', 'glyphs', 'light', 'broken'],
  draw: () => pcb(18, 4, 288, 132, 5, GREEN) + [[27, 13], [297, 13], [27, 127], [297, 127]].map(([x, y]) => mountHole(x, y, 4)).join('') + headerSide(['GND', 'VCC', 'SDA', 'SCL'], 10, 22, 50) +
    glass(LCD_AT) + scorch(176, 70, 1.8),
  live(g, s) { const lit = s.light && !s.broken; show(g, 'p-light', lit ? 1 : 0); set(g, 'p-text', 'd', s.broken ? '' : lcdText(s)); show(g, 'p-text', lit ? 1 : .3); showBroken(g, s) },
}

/** Top left corner of the lit part of the OLED screen */
export const OLED_AT = [11, 60] as const
export const oledDots = (s: { dots?: unknown }) => dots(typeof s.dots === 'string' ? s.dots : '', OLED_AT[0], OLED_AT[1])

export const oled: PartDef = {
  type: 'oled', name: 'OLED screen (0.96 inch)', group: 'Lights', words: ['oled', 'ssd1306', 'display', '128x64', 'i2c', 'pictures', 'graphics', 'drawing', 'text'],
  help: 'A small screen of 128 by 64 dots that light up by themselves. It shows text and drawings. A real one is about half this size.',
  size: [15, 13.5], anchor: [0, 0], mount: 'base',
  pins: [
    { id: 'GND', name: 'GND (ground)', help: 'Connect it to GND on the board.', at: [6, 1], role: 'ground' },
    { id: 'VCC', name: 'VCC (power)', help: 'Power for the screen. It works with 3.3 volts and with 5 volts.', at: [7, 1], role: 'power' },
    { id: 'SCL', name: 'SCL (clock)', help: 'Keeps time for the data. Connect it to A5 on an Uno, 22 on an ESP32 (9 on an S3 or C3), or D1 on an ESP8266.', at: [8, 1], role: 'signal' },
    { id: 'SDA', name: 'SDA (data)', help: 'The picture comes in here. Connect it to A4 on an Uno, 21 on an ESP32 (8 on an S3 or C3), or D2 on an ESP8266.', at: [9, 1], role: 'signal' },
  ],
  props: [], controls: [], stateKeys: ['dots', 'dim', 'broken'],
  draw: () => pcb(1, 18, 148, 116, 5, BLUE) + [[10, 28], [140, 28], [10, 126.5], [140, 126.5]].map(([x, y]) => mountHole(x, y, 3)).join('') + headerUp(['GND', 'VCC', 'SCL', 'SDA'], 60, 21, 10) +
    rect(5, 54, 140, 76, 3, PLASTIC[0], INK) + rect(8, 56, 134, 1.8, .9, PLASTIC[1]) + rect(OLED_AT[0] - 1.5, OLED_AT[1] - 1.5, 131, 67, 1, PLASTIC[2]) +
    `<path class="p-dots" d="" fill="none" stroke="${CREAM}" stroke-width="1" stroke-linecap="square"/>` + scorch(75, 92, 1.6),
  live(g, s) { set(g, 'p-dots', 'd', s.broken ? '' : oledDots(s)); show(g, 'p-dots', s.dim ? .5 : 1); showBroken(g, s) },
}

/** The bars of the digit, as strokes from end to end */
export const BARS = { a: 'M21.5 24h17', f: 'M19 26.8v10.4', b: 'M41 26.8v10.4', g: 'M21.5 40h17', e: 'M19 42.8v10.4', c: 'M41 42.8v10.4', d: 'M21.5 56h17', dp: 'M49 56h.01' } as const
export const BAR_SIZE = 4.4
const leg = (letter: string, x: number, y: number): PinDef => ({ id: letter, name: `${letter} leg`, help: letter === 'DP' ? 'Lights the dot. It needs its own resistor.' : `Lights bar ${letter} of the digit. It needs its own resistor.`, at: [x, y], role: 'passive' })
const shared = (n: 1 | 2, y: number): PinDef => ({ id: `COM.${n}`, name: 'Shared leg', help: 'All the bars share this leg. It goes to GND, or to the + side if you chose "Shared +".', at: [3, y], role: 'passive' })

export const sevenseg: PartDef = {
  type: 'sevenseg', name: 'Number display (1 digit)', group: 'Lights', words: ['seven segment', '7 segment', 'digit', 'number', 'counter', 'display', 'score'],
  help: 'Seven small light bars that make a digit from 0 to 9. Each bar has its own leg and needs its own resistor.',
  size: [6, 8], anchor: [1, 7], mount: 'legs',
  pins: [leg('E', 1, 7), leg('D', 2, 7), shared(1, 7), leg('C', 4, 7), leg('DP', 5, 7), leg('G', 1, 1), leg('F', 2, 1), shared(2, 1), leg('A', 4, 1), leg('B', 5, 1)],
  joined: [['COM.1', 'COM.2']],
  props: [{ id: 'common', name: 'Shared leg', kind: 'choice', default: 'cathode', choices: [{ value: 'cathode', name: 'Shared - (goes to GND)' }, { value: 'anode', name: 'Shared + (goes to 5V)' }] }],
  controls: [], stateKeys: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'dp', 'broken'],
  draw: () => [10, 20, 30, 40, 50].map(x => lead(`M${x} 16V10`) + lead(`M${x} 64V70`)).join('') + rect(2, 14, 56, 52, 3, PLASTIC[0], INK) + rect(4, 15.8, 52, 1.8, .9, PLASTIC[1]) + rect(3.2, 61.4, 53.6, 3.4, 1.4, PLASTIC[2]) +
    Object.values(BARS).map(d => path(d, null, PLASTIC[1], BAR_SIZE)).join('') + Object.entries(BARS).map(([id, d]) => group('p-' + id, path(d, null, GLOW.red, BAR_SIZE + 3.4).replace('stroke=', 'stroke-opacity=".28" stroke=') + path(d, null, GLOW.red, BAR_SIZE), 'opacity="0"')).join('') + scorch(30, 40, .9),
  live(g, s) { for (const id of Object.keys(BARS)) show(g, 'p-' + id, s.broken ? 0 : seen(s[id])); showBroken(g, s) },
}
