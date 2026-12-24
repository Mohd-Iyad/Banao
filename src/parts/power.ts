import type { PartDef } from './def'
import { BREAD, CREAM, INK, LEAF, METAL, NAVY, PLASTIC, RED, SOCKET, WIRE, YELLOW } from './palette'
import { cable, circ, lamp, path, rect, scorch, text } from './svg'
import { digits } from './digits'
import { num, set, show, showBroken } from './live'

export const battery9v: PartDef = {
  type: 'battery9v', name: '9 V battery', group: 'Power', words: ['battery', 'power', 'cell', 'nine volt'],
  help: 'Gives 9 volts without a cable. That is too much for many parts, so check before you connect it.',
  size: [11, 22], anchor: [0, 0], mount: 'base',
  pins: [
    { id: '+', name: 'Red wire (+)', help: 'The + side. Electricity comes out here.', at: [4, 1], role: 'power' },
    { id: '-', name: 'Black wire (-)', help: 'The - side. Electricity comes back here.', at: [7, 1], role: 'ground' },
  ],
  props: [], controls: [], stateKeys: ['broken'],
  draw: () => cable('M33 30V26C33 20 40 23 40 18V17', WIRE.red, 'M40 18V10') + cable('M77 30V26C77 20 70 23 70 18V17', WIRE.black, 'M70 18V10') +
    rect(3, 38, 104, 178, 7, LEAF[0], INK) + rect(4, 200, 102, 15, 5, LEAF[2]) + path('M3.7 66v-21a6 6 0 0 1 6 -6h90.6a6 6 0 0 1 6 6v21z', METAL[0]) + rect(3.7, 63, 102.6, 3, 0, METAL[2]) + path('M3 66.5h104', null, INK, 1.2) + rect(3, 38, 104, 178, 7, null, INK) +
    rect(15, 28, 80, 16, 4, PLASTIC[0], INK) + rect(18, 30, 74, 1.8, .9, PLASTIC[1]) + circ(33, 37, 4.2, METAL[0], INK, 1) + circ(77, 37, 4.2, METAL[0], INK, 1) +
    path('M28.5 55.5h9M33 51v9', null, INK, 2.2) + path('M72.5 55.5h9', null, INK, 2.2) + rect(10, 74, 3.4, 118, 1.7, LEAF[1]) +
    rect(20, 92, 72, 64, 6, CREAM, INK, 1.2) + text(56, 128, '9 V', { size: 34, weight: 700, fill: INK }) + text(56, 146, 'Battery', { size: 13, fill: INK }) + scorch(90, 80, 1.6),
  live: showBroken,
}

const knob = (x: number, y: number) => circ(x, y, 14, NAVY[2], INK) + circ(x, y, 10.5, NAVY[0], INK, 1.1) + path(`M${x - 6} ${y - 2}a6.5 6.5 0 0 1 4 -4.2`, null, NAVY[1], 1.8) + circ(x + 4.5, y + 4, 2.2, NAVY[2])
const terminal = (x: number, c: string) => circ(x, 108, 10.5, METAL[0], INK) + circ(x, 108, 7.5, c, INK, 1.2) + circ(x, 108, 2.8, SOCKET)
/** Always five characters, so the digits never jump about */
const reading = (v: number, places: number) => Math.min(99, Math.max(0, v)).toFixed(places).padStart(5, '0')

export const supply: PartDef = {
  type: 'supply', name: 'Power supply', group: 'Power', words: ['bench supply', 'volts', 'amps', 'adjustable', 'power'],
  help: 'Gives any voltage you choose. The amp limit stops too much electricity from flowing if you make a mistake.',
  size: [22, 17], anchor: [0, 0], mount: 'base',
  pins: [
    { id: '-', name: 'Black wire (-)', help: 'The - side. Electricity comes back here. Join it to GND on your board.', at: [14, 16], role: 'ground' },
    { id: '+', name: 'Red wire (+)', help: 'The + side. The voltage you set comes out here.', at: [18, 16], role: 'power' },
  ],
  props: [],
  controls: [
    { id: 'volts', name: 'Voltage', kind: 'slider', default: 5, min: 0, max: 30, step: .1, unit: 'V', low: '0 V', high: '30 V' },
    { id: 'limit', name: 'Amp limit', kind: 'slider', default: .5, min: .01, max: 3, step: .01, unit: 'A', low: '0.01 A', high: '3 A' },
    { id: 'on', name: 'Output', kind: 'switch', default: false, on: 'On', off: 'Off' },
  ],
  stateKeys: ['volts', 'amps', 'limiting', 'broken'],
  draw: () => cable('M140 108V146', WIRE.black, 'M140 146V160') + cable('M180 108V146', WIRE.red, 'M180 146V160') +
    rect(24, 126, 26, 8, 2, PLASTIC[0], INK) + rect(100, 126, 26, 8, 2, PLASTIC[0], INK) + rect(3, 4, 214, 126, 8, BREAD[0], INK) + rect(4.5, 121, 211, 7.5, 4, BREAD[2]) + rect(11, 6, 198, 1.8, .9, BREAD[1]) +
    rect(12, 14, 116, 70, 5, PLASTIC[0], INK) + rect(16, 18, 108, 62, 3, SOCKET) +
    `<path class="p-volts" d="${digits(reading(0, 2), 24, 24, 21)}" fill="none" stroke="#A8F5C4" stroke-width="3.2" stroke-linecap="round"/>` + text(108, 44, 'V', { size: 14, fill: '#A8F5C4' }) +
    `<path class="p-amps" d="${digits(reading(0, 3), 24, 53, 21)}" fill="none" stroke="${YELLOW[0]}" stroke-width="3.2" stroke-linecap="round"/>` + text(108, 73, 'A', { size: 14, fill: YELLOW[0] }) +
    knob(152, 30) + knob(192, 30) + text(152, 57, 'Volts', { size: 11, fill: INK }) + text(192, 57, 'Limit', { size: 11, fill: INK }) +
    lamp('p-limit', 145, 68, 14, 8, YELLOW[2], YELLOW[1], '#FFC53D') + text(163, 76, 'Limiting', { size: 11, fill: INK, anchor: 'start' }) +
    rect(16, 94, 30, 20, 5, METAL[0], INK) + rect(18, 109, 26, 3.5, 1.7, METAL[2]) + path('M27.2 100.5a5.2 5.2 0 1 0 7.6 0M31 98v5', null, INK, 1.7) + text(52, 108, 'Output', { size: 11, fill: INK, anchor: 'start' }) + lamp('p-output', 92, 100, 14, 8, '#7FA08F', '#A8F5C4', '#5BE38F') +
    terminal(140, PLASTIC[1]) + terminal(180, RED[0]) + path('M119 108h7M195 108h7M198.5 104.5v7', null, INK, 2) + scorch(205, 92, 1.4),
  live(g, s) {
    // Before Run `volts` is what the knob says. With the output off, nothing comes out.
    const off = s.on === false, volts = off ? 0 : num(s.volts), amps = off ? 0 : num(s.amps)
    set(g, 'p-volts', 'd', digits(reading(volts, 2), 24, 24, 21)); set(g, 'p-amps', 'd', digits(reading(amps, 3), 24, 53, 21))
    show(g, 'p-output', volts > 0 || amps > 0 ? 1 : 0); show(g, 'p-limit', s.limiting ? 1 : 0); showBroken(g, s)
  },
  grab: [{ control: 'volts', at: [15.2, 3], r: 1.4, turn: [-135, 135] }, { control: 'limit', at: [19.2, 3], r: 1.4, turn: [-135, 135] }, { control: 'on', at: [3.1, 10.4], r: 1.5 }],
}
