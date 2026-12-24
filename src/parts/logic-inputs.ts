// Small boards that give the chips of the Digital lab something to work on: one switch, eight switches and a clock
import type { PartDef, PinDef } from './def'
import { BLUE, INK, NAVY, SOCKET, YELLOW } from './palette'
import { group, headerDown, lamp, path, pcb, rect, scorch } from './svg'
import { set, show, showBroken } from './live'

/** Any chip here can be fed from the same supply, also the ones that work with 9 V */
export const BOARD_VOLTS = { min: 2, max: 18 }
const power = (x: number, y: number): PinDef => ({ id: 'VCC', name: 'VCC (power)', help: 'Power, 2 to 18 volts. Connect it to the same + as the chips.', at: [x, y], role: 'power' })
const ground = (x: number, y: number): PinDef => ({ id: 'GND', name: 'GND (ground)', help: 'Connect it to GND, together with the chips.', at: [x, y], role: 'ground' })
const light = (cls: string, x: number, y: number, w = 9, h = 5.4) => lamp(cls, x, y, w, h, '#7FA08F', '#A8F5C4', '#5BE38F')
const three = (help: string): PinDef[] => [power(2, 7), ground(3, 7), { id: 'OUT', name: 'OUT (output)', help, at: [4, 7], role: 'digital' }]
const strip = () => headerDown(['VCC', 'GND', 'OUT'], 20, 52, 70)

/** How far a slider moves */
export const SLIDE = 13, FLIP = 10
export const hilo: PartDef = {
  type: 'hilo', name: 'HIGH or LOW switch', group: 'Digital inputs', words: ['logic switch', 'input', '1', '0', 'one', 'zero', 'toggle', 'level', 'high', 'low'],
  help: 'Gives HIGH or LOW, as you choose. Its light is on while the output is HIGH.',
  size: [6, 7.5], anchor: [2, 7], mount: 'legs', pins: three('HIGH while the switch is on the right, LOW while it is on the left. Connect it to an input of a chip.'), body: { model: 'board3' },
  props: [], controls: [{ id: 'high', name: 'Output', kind: 'switch', default: false, on: 'HIGH', off: 'LOW' }], stateKeys: ['high', 'on', 'broken'],
  draw: () => pcb(.75, .75, 58.5, 59, 4, BLUE) + rect(8, 7, 28, 13, 2, SOCKET, INK, 1.1) + group('p-knob', rect(9.5, 8.2, 12, 10.6, 1.8, YELLOW[0], INK, 1.2) + rect(10.7, 15.8, 9.6, 2, 1, YELLOW[2]), 'transform="translate(0 0)"') + light('p-on', 44, 10.8) + strip() + scorch(30, 24, .8),
  live(g, s) { set(g, 'p-knob', 'transform', `translate(${s.high ? SLIDE : 0} 0)`); show(g, 'p-on', s.on ? 1 : 0); showBroken(g, s) },
  grab: [{ control: 'high', at: [2.2, 1.35], r: 1.4 }],
}

/** D7 stands on the left, so the switches read like a binary number */
export const BITS = [7, 6, 5, 4, 3, 2, 1, 0]
/** Where the switch of a bit stands, in drawing units */
export const bitX = (i: number) => 100 - 10 * i
export const switches8: PartDef = {
  type: 'switches8', name: 'Eight HIGH or LOW switches', group: 'Digital inputs', words: ['logic switches', 'dip switch', 'input', 'binary', 'byte', '8 bit', 'eight', 'number', 'level'],
  help: 'Eight switches in a row. Each gives HIGH while it is up and LOW while it is down, so you can set a binary number.',
  size: [11, 8.5], anchor: [1, 8], mount: 'legs',
  pins: [power(1, 8), ground(2, 8), ...BITS.map((i): PinDef => ({ id: `D${i}`, name: `D${i} (worth ${2 ** i})`, help: `HIGH while switch ${i} is up. Connect it to an input of a chip.`, at: [bitX(i) / 10, 8], role: 'digital' }))],
  props: [], controls: BITS.map(i => ({ id: `d${i}`, name: `D${i}`, kind: 'switch' as const, default: false, on: 'HIGH', off: 'LOW' })), stateKeys: [...BITS.flatMap(i => [`d${i}`, `on${i}`]), 'broken'],
  draw: () => pcb(.75, .75, 108.5, 69, 4, BLUE) + BITS.map(i => light(`p-on${i}`, bitX(i) - 3, 4, 6, 4.4) + rect(bitX(i) - 4, 12, 8, 22, 1.6, SOCKET, INK, 1) + group(`p-d${i}`, rect(bitX(i) - 3, 23, 6, 10, 1.4, YELLOW[0], INK, 1) + rect(bitX(i) - 2, 30, 4, 1.8, .8, YELLOW[2]), 'transform="translate(0 0)"')).join('') +
    headerDown(['VCC', 'GND', ...BITS.map(i => `D${i}`)], 10, 62, 80) + scorch(15, 22, .8),
  live(g, s) { for (const i of BITS) { set(g, `p-d${i}`, 'transform', `translate(0 ${s[`d${i}`] ? -FLIP : 0})`); show(g, `p-on${i}`, s[`on${i}`] ? 1 : 0) } showBroken(g, s) },
  grab: BITS.map(i => ({ control: `d${i}`, at: [bitX(i) / 10, 2.3], r: .5 })),
}

/** The square wave printed on the clock */
export const PULSES = 'M9 8v10M9 8h7M16 8v10M16 18h7M23 8v10M23 8h7M30 8v10M30 18h6'
export const clock: PartDef = {
  type: 'clock', name: 'Clock for chips', group: 'Digital inputs', words: ['pulse', 'square wave', 'oscillator', 'tick', 'hertz', 'frequency', 'generator', 'blink', 'timer'],
  help: 'Goes HIGH and LOW again and again, all by itself. You choose how many times in a second.',
  size: [6, 7.5], anchor: [2, 7], mount: 'legs', pins: three('A square wave: HIGH for half of the time, then LOW. Connect it to the clock of a chip.'), body: { model: 'board3' },
  props: [{ id: 'hz', name: 'Pulses in a second', kind: 'number', default: 1, min: .5, max: 1000, unit: 'Hz', choices: [.5, 1, 2, 5, 10, 100, 1000] }], controls: [], stateKeys: ['on', 'broken'],
  draw: () => pcb(.75, .75, 58.5, 59, 4, BLUE) + rect(5, 4, 35, 18, 2, NAVY[2], INK, 1.1) + path(PULSES, null, YELLOW[0], 1.8) + light('p-on', 45.5, 10.8) + strip() + scorch(30, 24, .8),
  live(g, s) { show(g, 'p-on', typeof s.on === 'number' && Number.isFinite(s.on) ? s.on : s.on === true ? 1 : 0); showBroken(g, s) },
}
