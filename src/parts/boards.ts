// The parts that run code, and what their pins are for. Everything that asks "is this a board?" asks here.
import { type BoardType, is32, isAvr } from '../compiler/boards'
import type { Part, Project } from '../model/types'
import { espNumber, espPin, SPECS } from '../sim/board/specs'

export const isBoard = (type: string | undefined): type is BoardType => !!type && Object.hasOwn(SPECS, type)
/** Boards full of holes. They only join, so everything that looks for real parts leaves them out. */
export const isBread = (type: string | undefined): boolean => type === 'breadboard' || type === 'breadboard63'
/** Only the first board runs the code */
export const boardOf = (p: Project): Part | undefined => p.parts.find(x => isBoard(x.type))
/** The kind of this board, or of the first one */
export const typeOf = (p: Project, id?: string): BoardType => (p.parts.find(x => x.id === id && isBoard(x.type))?.type ?? boardType(p)) as BoardType
export const boardType = (p: Project): BoardType => (boardOf(p)?.type ?? 'uno') as BoardType
/** Pins that the code can use */
export const codePin = (type: string | undefined, pin: string) => isBoard(type) && SPECS[type].pins.includes(pin)
/** Pins that can measure a voltage */
export const canMeasure = (type: string | undefined, pin: string) => codePin(type, pin) && (isAvr(type!) ? pin[0] === 'A' : espPin(type as BoardType, espNumber(type as BoardType, pin)).analog)
/** Supply pins, the strongest first */
export const plusPins = (type: BoardType) => isAvr(type) ? ['5V', '3V3', 'VIN'] : ['VIN', '3V3']
/** The pin to take power from, for a part that needs at least this many volts */
export const powerPin = (type: string | undefined, volts: number) => !isBoard(type) || isAvr(type) ? '5V' : volts > 3.3 ? 'VIN' : '3V3'
/** Pins that can only measure: they never switch or read HIGH and LOW */
export const onlyMeasures = (type: string | undefined, pin: string) => type === 'nano' && (pin === 'A6' || pin === 'A7')
/** A pin that can measure, for tips */
export const measurePin = (type: string | undefined) => type === 'esp32' ? '34' : is32(type ?? '') ? '1' : 'A0'
