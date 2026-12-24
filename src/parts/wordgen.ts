// The word generator: a small table of bytes that go out one after the other on eight wires, with a clock beside them.
import type { PartDef, PinDef } from './def'
import { digits } from './digits'
import { num, set, show, showBroken } from './live'
import { CREAM, NAVY, SOCKET, YELLOW } from './palette'
import { headerDown, lamp, pcb, rect, scorch, text } from './svg'

export const ROWS = { most: 64, slow: .5, fast: 1000 }
/** The numbers in the table. Text that is no table gives the counting that a new one starts with. */
export function rowsOf(text: unknown): number[] {
  return typeof text === 'string' && text.length <= 2 * ROWS.most && /^(?:[0-9a-f]{2})+$/i.test(text) ? text.match(/../g)!.map(x => parseInt(x, 16)) : Array.from({ length: 16 }, (_, i) => i)
}
export const rowsText = (rows: number[]) => rows.slice(0, ROWS.most).map(n => (n & 255).toString(16).padStart(2, '0')).join('')
export const DATA = [7, 6, 5, 4, 3, 2, 1, 0]

const NAMES = ['VCC', 'GND', ...DATA.map(i => `D${i}`), 'CLK']
/** The lights stand above their pins, the clock last */
const LIGHTS = [...DATA.map(i => `d${i}`), 'clk']
/** The step that it shows, with the ones always in the same place */
export const stepText = (n: number) => { const s = n > 0 ? String(n) : '-'; return digits(s, 111 + (2 - s.length) * 13.15, 13, 13) }
const pin = (id: string, i: number): PinDef => ({
  id, at: [i + 2, 9], role: id === 'VCC' ? 'power' : id === 'GND' ? 'ground' : 'digital',
  name: id === 'VCC' ? 'VCC (power)' : id === 'GND' ? 'GND (ground)' : id === 'CLK' ? 'CLK (clock)' : `${id} (worth ${2 ** +id[1]})`,
  help: id === 'VCC' ? 'Power, 2 to 6 volts. Connect it to 5V on an Uno, or to 3V3 on an ESP board.' : id === 'GND' ? 'Connect it to GND.'
    : id === 'CLK' ? 'Goes HIGH in the middle of each step, when D0 to D7 are steady. Connect it to the clock of a chip.' : `Goes HIGH when the row has a 1 under ${id}. It is worth ${2 ** +id[1]} in the number.`,
})

export const wordgen: PartDef = {
  type: 'wordgen', name: 'Word generator', group: 'Digital inputs', words: ['pattern', 'pattern generator', 'digital', 'binary', 'bits', 'byte', 'steps', 'sequence', 'clock', 'counter', 'signal', 'table'],
  help: 'Puts rows of 0 and 1 on eight wires, one row after the other. You write the rows in Instruments, Word generator.',
  size: [14, 10], anchor: [0, 0], mount: 'base',
  pins: NAMES.map(pin),
  props: [
    { id: 'hz', name: 'Steps in a second', kind: 'number', default: 2, min: ROWS.slow, max: ROWS.fast, unit: 'Hz', choices: [.5, 1, 2, 5, 10, 100] },
    { id: 'repeat', name: 'When you click Run', kind: 'choice', default: 'yes', choices: [{ value: 'yes', name: 'Repeat all rows' }, { value: 'once', name: 'Play them once' }, { value: 'no', name: 'Wait for me' }] },
  ],
  controls: [], stateKeys: ['step', 'data', 'clk', 'going', 'on', 'broken'],
  draw: () => pcb(4, 4, 132, 70, 5, NAVY) + text(12, 22, 'Word generator', { size: 11, anchor: 'start' }) + rect(104, 9, 28, 21, 2.5, SOCKET) +
    `<path class="p-step" d="${stepText(0)}" fill="none" stroke="${YELLOW[0]}" stroke-width="2" stroke-linecap="round"/>` +
    LIGHTS.map((id, i) => lamp(`p-${id}`, 36.5 + i * 10, 38, 7, 7, NAVY[2], id === 'clk' ? '#FFF0B8' : '#A8F5C4', id === 'clk' ? '#FFC53D' : '#5BE38F')).join('') + text(31, 45, '1 or 0', { size: 6, anchor: 'end', fill: CREAM }) +
    headerDown(NAMES, 20, 68, 90) + scorch(80, 30, .9),
  live(g, s) {
    const on = !!s.on && !s.broken, data = num(s.data); set(g, 'p-step', 'd', on ? stepText(num(s.step)) : '')
    for (const i of DATA) show(g, `p-d${i}`, on && data >> i & 1 ? 1 : 0)
    show(g, 'p-clk', on && s.clk ? 1 : 0); showBroken(g, s)
  },
}
