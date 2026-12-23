// The motor circuit that lessons 11 to 13 share: a 9 V battery feeds the top + row, and a MOSFET switches the - side of the motor.
import type { Part, Pt } from '../../model/types'
import { h, plug, reach, resistor, stand, u, type W } from './helpers'

export const motorParts: Part[] = [
  { ...stand('battery9v', 'bat1', [46, 23]), rot: 180 }, { ...stand('motor', 'motor1', [50, 48]), rot: 180 },
  plug('nmos', 'fet1', ['g21', 'g20', 'g19']), resistor('r1', 'h26', 'h21'), resistor('r2', 'i21', 'i25', 10000), reach('diode', 'd1', 'h20', 'h15'),
]
export const BENDS = {
  plus: [[27, 24.2], [42, 24.2]], minus: [[26, 25.1], [39, 25.1]], motorPlus: [[28, 26], [46, 26]], motorMinus: [[19, 27], [42, 27]],
} satisfies Record<string, Pt[]>
export const wiring = {
  ground: [u('GND.1'), h('tn15')], source: [h('tn16'), h('j19')], hold: [h('tn21'), h('j25')], signal: [u('9'), h('j26')], stripe: [h('tp13'), h('j15')],
  batPlus: [h('tp24'), 'bat1:+', undefined, BENDS.plus], batMinus: [h('tn23'), 'bat1:-', undefined, BENDS.minus],
  motorPlus: [h('tp25'), 'motor1:+', undefined, BENDS.motorPlus], motorMinus: [h('j20'), 'motor1:-', 'blue', BENDS.motorMinus],
} satisfies Record<string, W>
