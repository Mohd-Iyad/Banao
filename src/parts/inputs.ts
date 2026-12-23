import type { PartDef } from './def'
import { BOARD, COPPER, CREAM, INK, METAL, PLASTIC, YELLOW } from './palette'
import { circ, group, lead, path, rect, scorch } from './svg'
import { num, set, show, showBroken } from './live'

export const button: PartDef = {
  type: 'button', name: 'Push button', group: 'Inputs', words: ['switch', 'press', 'key', 'tactile'],
  help: 'Joins its left and right sides while you hold it down. Put it across the middle gap of the breadboard.',
  size: [4, 5], anchor: [1, 1], mount: 'legs',
  pins: [
    { id: '1a', name: 'Left side, top leg', help: 'Always joined to the leg below it.', at: [1, 1], role: 'passive' },
    { id: '1b', name: 'Left side, bottom leg', help: 'Always joined to the leg above it.', at: [1, 4], role: 'passive' },
    { id: '2a', name: 'Right side, top leg', help: 'Always joined to the leg below it. Joins the left side when you press.', at: [3, 1], role: 'passive' },
    { id: '2b', name: 'Right side, bottom leg', help: 'Always joined to the leg above it. Joins the left side when you press.', at: [3, 4], role: 'passive' },
  ],
  joined: [['1a', '1b'], ['2a', '2b']],
  props: [], controls: [{ id: 'down', name: 'Press', kind: 'press' }], stateKeys: ['down', 'broken'],
  draw: () => [10, 30].map(x => lead(`M${x} 16V10`) + lead(`M${x} 34V40`)).join('') +
    rect(6, 13, 28, 24, 3, PLASTIC[0], INK) + rect(8.2, 15, 23.6, 18.4, 2, METAL[0]) + rect(8.2, 30.6, 23.6, 2.8, 1.2, METAL[2]) +
    [[10.8, 17.6], [29.2, 17.6], [10.8, 29], [29.2, 29]].map(([x, y]) => circ(x, y, 1.2, PLASTIC[1])).join('') + circ(20, 24.6, 8.4, INK) +
    group('p-cap', circ(20, 24, 7.6, YELLOW[0], INK, 1.2) + path('M13.7 26.5a6.8 6.8 0 0 0 12.6 0a9 9 0 0 1 -12.6 0z', YELLOW[2]) + path('M15.8 22a4.8 4.8 0 0 1 3.6 -2.8', null, YELLOW[1], 1.6)) +
    group('p-pressed', circ(20, 24.6, 6.4, YELLOW[2], INK, 1.2), 'opacity="0" pointer-events="none"') + scorch(20, 25, .8),
  live(g, s) { show(g, 'p-cap', s.down ? 0 : 1); show(g, 'p-pressed', s.down ? 1 : 0); showBroken(g, s) },
  grab: [{ control: 'down', at: [2, 2.4], r: 1 }],
}

export const slideSwitch: PartDef = {
  type: 'switch', name: 'Slide switch', group: 'Inputs', words: ['on off', 'toggle', 'spdt', 'slider', 'power switch'],
  help: 'Joins its middle leg to the left leg or to the right leg, and stays where you put it.',
  size: [4, 5], anchor: [1, 4.5], mount: 'legs',
  pins: [
    { id: '1', name: 'Left leg', help: 'Joined to the middle leg while the switch is on the left.', at: [1, 4.5], role: 'passive' },
    { id: '2', name: 'Middle leg', help: 'Always joined to one of its neighbours. Connect it to a digital pin, to read the switch.', at: [2, 4.5], role: 'passive' },
    { id: '3', name: 'Right leg', help: 'Joined to the middle leg while the switch is on the right.', at: [3, 4.5], role: 'passive' },
  ],
  props: [], controls: [{ id: 'right', name: 'Switch', kind: 'switch', default: false, on: 'Right', off: 'Left' }], stateKeys: ['right', 'broken'],
  draw: () => [10, 20, 30].map(x => lead(`M${x} 28V45`)).join('') + rect(2, 9, 36, 22, 2.5, METAL[0], INK) + rect(3.6, 26.6, 32.8, 3.2, 1.2, METAL[2]) + rect(5, 10.6, 30, 1.6, .8, METAL[1]) + rect(6.5, 14, 27, 10.6, 1.6, PLASTIC[2], INK, 1.1) +
    group('p-knob', rect(8, 10.5, 11, 14.6, 1.8, YELLOW[0], INK, 1.2) + rect(9.2, 22, 8.6, 2.2, 1, YELLOW[2]) + path('M11.6 13.6v7M15.4 13.6v7', null, YELLOW[2], 1.5), 'transform="translate(0 0)"') + scorch(20, 20, .7),
  live(g, s) { set(g, 'p-knob', 'transform', `translate(${s.right ? 13 : 0} 0)`); showBroken(g, s) },
  grab: [{ control: 'right', at: [2, 1.9], r: 1.6 }],
}

const [CX, CY] = [40, 35]
const ray = (deg: number, from: number, to: number) => {
  const a = deg * Math.PI / 180, at = (r: number) => `${(CX + r * Math.sin(a)).toFixed(2)} ${(CY - r * Math.cos(a)).toFixed(2)}`
  return `M${at(from)}L${at(to)}`
}
const each = (n: number, make: (i: number) => string) => Array.from({ length: n }, (_, i) => make(i)).join('')

/** The knob turns 270 degrees: 0 is fully left, 1 fully right */
export const KNOB = { from: -135, to: 135 }
export const potentiometer: PartDef = {
  type: 'potentiometer', name: 'Potentiometer (knob)', group: 'Inputs', words: ['knob', 'dial', 'turn', 'pot', 'variable resistor', 'volume'],
  help: 'A knob you can turn. Its middle leg gives a voltage between the two outside legs.',
  size: [8, 9], anchor: [2, 8.5], mount: 'legs',
  pins: [
    { id: 'GND', name: 'GND leg', help: 'Connect it to GND. The middle leg reads 0 volts when the knob is fully left.', at: [2, 8.5], role: 'passive' },
    { id: 'SIG', name: 'Middle leg (signal)', help: 'Its voltage changes when you turn the knob. Connect it to an analog pin like A0.', at: [4, 8.5], role: 'passive' },
    { id: 'VCC', name: 'Power leg', help: 'Connect it to 5V, or to 3V3 on an ESP board.', at: [6, 8.5], role: 'passive' },
  ],
  props: [{ id: 'ohms', name: 'Resistance', kind: 'number', default: 10_000, min: 100, max: 1_000_000, unit: 'Ω', choices: [1000, 5000, 10_000, 50_000, 100_000] }],
  controls: [{ id: 'turn', name: 'Knob', kind: 'slider', default: .5, min: 0, max: 1, step: .01, unit: '', low: 'Left', high: 'Right' }],
  stateKeys: ['turn', 'broken'],
  draw: () => [20, 40, 60].map(x => lead(`M${x} 60V85`)).join('') +
    path('M13 50h54v17a3 3 0 0 1 -3 3h-48a3 3 0 0 1 -3 -3z', COPPER[1], INK) + rect(14.4, 65.4, 51.2, 3.4, 1.4, COPPER[0]) + [20, 40, 60].map(x => circ(x, 64.2, 2.2, METAL[0], INK, .9)).join('') +
    circ(CX, CY, 33, METAL[0], INK) + path('M8.6 41a32 32 0 0 0 62.8 0a34 34 0 0 1 -62.8 0z', METAL[2]) + path(each(11, i => ray(KNOB.from + i * 27, i % 5 ? 26.6 : 25.6, 29.4)), null, INK, 1.4) +
    group('p-knob', circ(CX, CY, 22.5, BOARD[2], INK) + path(each(12, i => ray(i * 30 + 15, 18.4, 21.4)), null, BOARD[1], 1.8) + circ(CX, CY, 16, BOARD[0], INK, 1.2) + rect(CX - 2, CY - 21, 4, 15, 2, CREAM, INK, 1)) + scorch(60, 57),
  live(g, s) { set(g, 'p-knob', 'transform', `rotate(${Math.round((KNOB.from + Math.min(1, Math.max(0, num(s.turn, .5))) * (KNOB.to - KNOB.from)) * 10) / 10} ${CX} ${CY})`); showBroken(g, s) },
  grab: [{ control: 'turn', at: [4, 3.5], r: 2.3, turn: [KNOB.from, KNOB.to] }],
}
