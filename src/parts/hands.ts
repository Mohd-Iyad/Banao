// The rotary encoder: a knob that turns for ever, with clicks
import type { PartDef, PartState, PinDef } from './def'
import { BOARD, CREAM, INK, METAL, NAVY, YELLOW } from './palette'
import { circ, group, headerDown, mountHole, path, pcb, rect, scorch } from './svg'
import { num, set, show, showBroken } from './live'

const ground = (x: number, y: number): PinDef => ({ id: 'GND', name: 'GND (ground)', help: 'Connect it to GND on the board.', at: [x, y], role: 'ground' })
const power = (x: number, y: number): PinDef => ({ id: 'VCC', name: 'VCC (power)', help: 'Connect it to 5V, or to 3V3 on an ESP board. On a real one it can say + or +5V.', at: [x, y], role: 'power' })

/** Clicks in one full turn */
export const CLICKS = 20
export const clickTurn = (v: PartState[string] | undefined) => num(v) * 360 / CLICKS % 360
/** A curved arrow beside the knob */
const curved = (side: 1 | -1) => { const x = (v: number) => (50 + side * v).toFixed(1); return `M${x(31.5)} 25A36 36 0 0 ${side > 0 ? 1 : 0} ${x(37)} 53M${x(29.6)} 45.5L${x(37)} 54L${x(43.6)} 45` }
export const encoder: PartDef = {
  type: 'encoder', name: 'Turning knob with clicks (rotary encoder)', group: 'Inputs', words: ['rotary', 'encoder', 'knob', 'dial', 'ky-040', 'menu', 'volume', 'turn'],
  help: 'A knob that turns for ever, with a small click for each step. The code counts the steps. You can also press it.',
  size: [10, 13], anchor: [3, 12.5], mount: 'legs',
  pins: [
    { id: 'CLK', name: 'CLK (step)', help: 'Goes LOW and HIGH again for each click. When you turn right, it changes before DT.', at: [3, 12.5], role: 'digital' },
    { id: 'DT', name: 'DT (which way)', help: 'Does the same as CLK. When you turn left, it changes before CLK, so the code knows which way.', at: [4, 12.5], role: 'digital' },
    { id: 'SW', name: 'SW (button)', help: 'Joined to GND while you press the knob. Use INPUT_PULLUP for its pin in the code.', at: [5, 12.5], role: 'digital' },
    power(6, 12.5), ground(7, 12.5),
  ],
  props: [],
  controls: [
    { id: 'left', name: 'Turn left', short: 'Left', kind: 'press' }, { id: 'down', name: 'Press the knob', short: 'Press', kind: 'press' }, { id: 'right', name: 'Turn right', short: 'Right', kind: 'press' },
  ],
  stateKeys: ['pos', 'down', 'broken'],
  draw: () => pcb(.75, .75, 98.5, 113, 5, NAVY) + [[8.5, 87], [91.5, 87]].map(([x, y]) => mountHole(x, y, 3.2)).join('') + rect(24, 17, 52, 58, 3, METAL[0], INK) + rect(25.6, 70, 48.8, 3.6, 1.4, METAL[2]) +
    path(curved(-1) + curved(1), null, INK, 7) + path(curved(-1) + curved(1), null, YELLOW[0], 3.6) +
    group('p-knob', circ(50, 45, 24, BOARD[2], INK) + path(Array.from({ length: 10 }, (_, i) => { const a = (i * 36 + 18) * Math.PI / 180; return `M${(50 + 19.6 * Math.sin(a)).toFixed(1)} ${(45 - 19.6 * Math.cos(a)).toFixed(1)}L${(50 + 22.8 * Math.sin(a)).toFixed(1)} ${(45 - 22.8 * Math.cos(a)).toFixed(1)}` }).join(''), null, BOARD[1], 1.8) + circ(50, 45, 17, BOARD[0], INK, 1.2) + group('p-pressed', circ(50, 45, 17, YELLOW[0], INK, 1.4), 'opacity="0"') + rect(48, 23, 4, 15, 2, CREAM, INK, 1), 'transform="rotate(0 50 45)"') +
    headerDown(['CLK', 'DT', 'SW', 'VCC', 'GND'], 30, 106, 125) + scorch(84, 100, .8),
  live(g, s) { set(g, 'p-knob', 'transform', `rotate(${Math.round(clickTurn(s.pos) * 10) / 10} 50 45)`); show(g, 'p-pressed', s.down ? 1 : 0); showBroken(g, s) },
  grab: [{ control: 'left', at: [1.4, 4.5], r: 1.4 }, { control: 'down', at: [5, 4.5], r: 2.1 }, { control: 'right', at: [8.6, 4.5], r: 1.4 }],
}
