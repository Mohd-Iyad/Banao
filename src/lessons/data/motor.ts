// The motor circuit that lessons 11 to 13 share: a 9 V battery feeds the top + row, and a MOSFET switches the - side of the motor.
import type { Part, Pt } from '../../model/types'
import { h, plug, reach, resistor, stand, u, type W } from './helpers'

export const motorParts: Part[] = [
  stand('motor', 'motor1', [34, 6]), stand('battery9v', 'bat1', [36.5, 27.5]),
  plug('nmos', 'fet1', ['g21', 'g20', 'g19']), resistor('r1', 'h26', 'h21'), resistor('r2', 'i21', 'i25', 10000), reach('diode', 'd1', 'h20', 'h15'),
]
/** Four lanes between the board and the breadboard: the two for the motor go up, the two for the battery go down, and none cross */
export const BENDS = {
  motorPlus: [[18, 24.7], [38, 24.7]], motorMinus: [[19, 25.6], [42, 25.6]], minus: [[26, 26.5], [43.5, 26.5]], plus: [[27, 27.4], [40.5, 27.4]],
} satisfies Record<string, Pt[]>
export const wiring = {
  ground: [u('GND.1'), h('tn15')], source: [h('tn16'), h('j19')], hold: [h('tn21'), h('j25')], signal: [u('9'), h('j26')], stripe: [h('tp13'), h('j15')],
  batPlus: [h('tp24'), 'bat1:+', undefined, BENDS.plus], batMinus: [h('tn23'), 'bat1:-', undefined, BENDS.minus],
  motorPlus: [h('tp16'), 'motor1:+', undefined, BENDS.motorPlus], motorMinus: [h('j20'), 'motor1:-', 'blue', BENDS.motorMinus],
} satisfies Record<string, W>
