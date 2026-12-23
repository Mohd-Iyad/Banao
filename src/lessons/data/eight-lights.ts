// A shift register with eight LEDs, tidy on one breadboard. From left to right the LEDs are QH to QA, so they stand like the digits of the number.
import type { Part } from '../../model/types'
import { h, plug, resistor, u, type W } from './helpers'

const OUTS = ['a7', 'a6', 'a5', 'a4', 'a3', 'a2', 'a1', 'h2'], COLORS = ['yellow', 'green', 'blue', 'violet'] as const
const lane = (i: number) => 52 + i * 0.9

export const LIGHTS: Part[] = [
  plug('hc595', 'chip1', ['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7', 'e8', 'f8', 'f7', 'f6', 'f5', 'f4', 'f3', 'f2', 'f1'], undefined, 0),
  ...OUTS.flatMap((_, i) => [plug('led', `led${i + 1}`, [`b${10 + 2 * i}`, `b${11 + 2 * i}`], { color: 'red' }, 0), resistor(`r${i + 1}`, `a${11 + 2 * i}`, `bn${10 + 2 * i - Math.floor((i + 5) / 3) + 1}`, 470)]),
]
/** Power, the two legs that must rest, and a wire from every output to its LED. The three wires from the board are missing. */
export const LIGHT_WIRES: W[] = [
  [u('5V'), h('tp14')], [u('GND.1'), h('tn15')], [h('tp1'), h('j1')], [h('tn4'), h('j4')], [h('tp6'), h('j7')], [h('a8'), h('bn7'), 'black'], [h('tn25'), h('bn25'), 'black', [[30.3, 31], [30.3, 48]]],
  ...OUTS.map((from, i): W => [h(from), h(`a${10 + 2 * i}`), COLORS[i % 4], [...(from === 'h2' ? [[-3.2, 36], [-3.2, lane(i)]] as [number, number][] : [[6 - i, lane(i)]] as [number, number][]), [9 + 2 * i, lane(i)]]]),
]
