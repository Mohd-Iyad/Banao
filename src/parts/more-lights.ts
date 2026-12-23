// The screen with 16 pins, the stick of colour lights and the dot display
import type { PartDef, PinDef } from './def'
import { glass, lcdText } from './displays'
import { FROST, GLOW, GREEN, INK, METAL, NAVY, PLASTIC } from './palette'
import { circ, group, headerSide, headerUp, lead, mountHole, path, pcb, rect, rings, scorch, smallChip, text } from './svg'
import { num, seen, set, show, showBroken } from './live'

/** Middle of the first dot of the first letter */
export const LCD16_AT = [56, 90] as const
const LCD_PINS = ['VSS', 'VDD', 'V0', 'RS', 'RW', 'E', 'D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'A', 'K']
const LCD_HELP: Record<string, [string, string, PinDef['role']]> = {
  VSS: ['VSS (ground)', 'Connect it to GND on the board.', 'ground'], VDD: ['VDD (power)', 'Power for the letters. It needs 5 volts: 5V, or VIN on an ESP board.', 'power'],
  V0: ['V0 (contrast)', 'How dark the letters are. Connect it to the middle leg of a knob between 5V and GND, or to GND.', 'analog'],
  RS: ['RS (letter or order)', 'Tells the screen if a letter or an order comes. Connect it to a digital pin.', 'signal'], RW: ['RW (read or write)', 'Connect it to GND, so that the screen always listens.', 'signal'],
  E: ['E (now!)', 'A short pulse here says that the data is ready. Connect it to a digital pin.', 'signal'], A: ['A (light +)', 'The + of the light behind the letters. Connect it to 5V with a 220 Ω resistor.', 'passive'], K: ['K (light -)', 'The - of the light behind the letters. Connect it to GND.', 'passive'],
}
export const lcd16: PartDef = {
  type: 'lcd16', name: 'Screen with 16 pins', group: 'Lights', words: ['lcd', 'display', 'text', 'letters', 'words', '1602', '16x2', 'liquidcrystal', 'parallel', 'hd44780'],
  help: 'The same screen of two lines, without the small chip on its back. It needs 6 wires for its data, and a knob for the contrast.',
  size: [31, 17], anchor: [0, 0], mount: 'base',
  pins: LCD_PINS.map((id, i): PinDef => { const [name, help, role] = LCD_HELP[id] ?? [`${id} (data)`, +id[1] < 4 ? 'You can leave it empty. It is only used when all 8 data wires are connected.' : 'The letters come in here, on D4 to D7 together. Connect it to a digital pin.', 'signal']; return { id, name, help, at: [3 + i, 1], role } }),
  props: [], controls: [], stateKeys: ['text', 'glyphs', 'ink', 'light', 'broken'],
  draw: () => pcb(4, 14, 302, 150, 5, GREEN) + [[13, 154], [297, 154], [297, 24], [13, 24]].map(([x, y]) => mountHole(x, y, 4)).join('') + headerUp(LCD_PINS, 30, 17, 10) + glass(LCD16_AT) + scorch(155, 106, 1.8),
  live(g, s) { const lit = s.broken ? 0 : seen(s.light); show(g, 'p-light', lit); set(g, 'p-text', 'd', s.broken ? '' : lcdText(s, LCD16_AT)); show(g, 'p-text', Math.min(1, Math.max(0, num(s.ink))) * (.3 + .7 * lit)); showBroken(g, s) },
}

/** Middle of each light on the stick */
export const PIXELS = Array.from({ length: 8 }, (_, i) => [70 + i * 17, 30] as const)
/** The colour of light n as three numbers from 0 to 1, from "rrggbb" eight times */
export const pixel = (s: { rgb?: unknown }, n: number): [number, number, number] => {
  const all = typeof s.rgb === 'string' && /^[\da-f]{48}$/.test(s.rgb) ? s.rgb : '0'.repeat(48)
  return [0, 2, 4].map(i => parseInt(all.slice(n * 6 + i, n * 6 + i + 2), 16) / 255) as [number, number, number]
}
const end = (side: 'left' | 'right', x: number): PinDef[] => { const b = side === 'left' ? '' : '.2'; return [
  { id: 'GND' + b, name: 'GND (ground)', help: side === 'left' ? 'Connect it to GND on the board.' : 'The same as GND on the left side, for the next stick.', at: [x, 2], role: 'ground' },
  side === 'left' ? { id: 'DIN', name: 'DIN (data in)', help: 'The colours come in here. Connect it to a digital pin. A resistor of about 330 Ω in this wire is a good habit.', at: [x, 3], role: 'signal' } : { id: 'DOUT', name: 'DOUT (data out)', help: 'Passes on the colours that this stick does not need. Connect it to DIN of the next stick.', at: [x, 3], role: 'signal' },
  { id: '5V' + b, name: '5V (power)', help: side === 'left' ? 'Power for the lights. Connect it to 5V, or to VIN on an ESP board.' : 'The same as 5V on the left side, for the next stick.', at: [x, 4], role: 'power' },
] }
export const neopixel: PartDef = {
  type: 'neopixel', name: 'Colour light stick (8)', group: 'Lights', words: ['neopixel', 'ws2812', 'ws2812b', 'rgb', 'strip', 'rainbow', 'led', 'pixels', 'colours', 'addressable'],
  help: 'Eight lights in a row, on one data wire. Each one can have its own colour, out of 16 million.',
  size: [26, 6], anchor: [0, 0], mount: 'base', pins: [...end('left', 1), ...end('right', 25)], joined: [['GND', 'GND.2'], ['5V', '5V.2']],
  props: [], controls: [], stateKeys: ['rgb', 'broken'],
  draw: () => [20, 30, 40].map(y => lead(`M232 ${y}H250`)).join('') + pcb(18, 6, 224, 48, 4, NAVY) + headerSide(['GND', 'DIN', '5V'], 10, 22, 20) + rect(230, 15, 8, 30, 1.5, PLASTIC[0], INK, 1.2) + ['GND', 'DOUT', '5V'].map((t, i) => text(228, 22.7 + i * 10, t, { anchor: 'end' })).join('') +
    PIXELS.map(([x, y], i) => rect(x - 7, y - 7, 14, 14, 1.6, FROST[0], INK, 1.2) + circ(x, y, 5, FROST[2]) + circ(x, y, 1.6, METAL[2]) + group(`p-${i}`, rings(x, y, 17, 'currentColor', .1) + `<circle cx="${x}" cy="${y}" r="5.6" fill="currentColor"/>`, 'opacity="0" color="#000000" pointer-events="none"')).join('') + scorch(129, 30, 1.3),
  live(g, s) {
    PIXELS.forEach((_, i) => {
      const c = pixel(s, i), top = Math.max(...c); if (top > 0) set(g, `p-${i}`, 'color', '#' + c.map(v => Math.round(Math.sqrt(v / top) * 255).toString(16).padStart(2, '0')).join(''))
      show(g, `p-${i}`, s.broken || !top ? 0 : .3 + .7 * Math.sqrt(top))
    }); showBroken(g, s)
  },
}

/** Middle of the first dot, and the distance between two */
export const GRID = { x: 24.5, y: 60.5, by: 13, size: 9.6 }
/** Each lit dot as a point of a thick line. `rows`: two hex digits for each row, the highest bit on the left. */
export function gridDots(s: { rows?: unknown }): string {
  let out = ''; if (typeof s.rows !== 'string' || !/^[\da-f]{16}$/.test(s.rows)) return out
  for (let r = 0; r < 8; r++) { const v = parseInt(s.rows.slice(r * 2, r * 2 + 2), 16); for (let c = 0; c < 8; c++) if (v >> (7 - c) & 1) out += `M${GRID.x + c * GRID.by} ${GRID.y + r * GRID.by}h.01` }
  return out
}
const every = Array.from({ length: 64 }, (_, i) => `M${GRID.x + i % 8 * GRID.by} ${GRID.y + (i >> 3) * GRID.by}h.01`).join('')
export const matrix: PartDef = {
  type: 'matrix', name: 'Dot display (8 x 8)', group: 'Lights', words: ['matrix', 'max7219', 'dots', 'led', '64', 'picture', 'smiley', 'pattern', 'grid', 'spi'],
  help: 'Shows small pictures with 64 red lights. A chip on its back looks after the lights, so it needs only 3 wires for its data.',
  size: [14, 17], anchor: [0, 0], mount: 'base',
  pins: [
    { id: 'VCC', name: 'VCC (power)', help: 'Power for the display. It needs 5 volts: 5V, or VIN on an ESP board.', at: [5, 1], role: 'power' },
    { id: 'GND', name: 'GND (ground)', help: 'Connect it to GND on the board.', at: [6, 1], role: 'ground' },
    { id: 'DIN', name: 'DIN (data)', help: 'The picture comes in here. Connect it to a digital pin.', at: [7, 1], role: 'signal' },
    { id: 'CS', name: 'CS (choose)', help: 'Goes LOW while the board talks to this display. Connect it to a digital pin.', at: [8, 1], role: 'signal' },
    { id: 'CLK', name: 'CLK (clock)', help: 'Keeps time for the data. Connect it to a digital pin.', at: [9, 1], role: 'signal' },
  ],
  props: [], controls: [], stateKeys: ['rows', 'bright', 'broken'],
  draw: () => pcb(4, 14, 132, 152, 5, GREEN) + headerUp(['VCC', 'GND', 'DIN', 'CS', 'CLK'], 50, 17, 10) + smallChip(104, 26, 22, 14) + rect(15, 51, 110, 110, 3, PLASTIC[0], INK) + rect(17, 156.6, 106, 3, 1.5, PLASTIC[2]) + path(every, null, PLASTIC[1], GRID.size) +
    `<path class="p-halo" d="" fill="none" stroke="${GLOW.red}" stroke-opacity=".28" stroke-width="13" stroke-linecap="round"/><path class="p-dots" d="" fill="none" stroke="${GLOW.red}" stroke-width="${GRID.size}" stroke-linecap="round"/>` + scorch(70, 106, 1.6),
  live(g, s) { const d = s.broken ? '' : gridDots(s); for (const c of ['p-halo', 'p-dots']) { set(g, c, 'd', d); show(g, c, .45 + .55 * seen(s.bright)) } showBroken(g, s) },
}
