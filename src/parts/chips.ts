// The 555 timer, and the chips with logic gates
import type { PartDef, PinDef } from './def'
import { dip, scorch } from './svg'
import { showBroken } from './live'

/** Legs in the order of their numbers: the first half along the bottom from the dot, the others back along the top */
export const legs = (pins: Omit<PinDef, 'at'>[]): PinDef[] => { const n = pins.length / 2; return pins.map((p, i) => ({ ...p, at: i < n ? [i + 1, 4] : [2 * n - i, 1] })) }
export const leg = (id: string, name: string, help: string, role: PinDef['role'] = 'signal') => ({ id, name, help, role })

export const timer555: PartDef = {
  type: 'timer555', name: '555 timer', group: 'Chips', words: ['555', 'ne555', 'chip', 'ic', 'timer', 'blink', 'oscillator', 'clock', 'pulse', 'delay', 'time'],
  help: 'A clock in a chip. With two resistors and a capacitor it blinks a light or makes a sound, without a board and without code.',
  size: [5, 5], anchor: [1, 4], mount: 'legs',
  pins: legs([
    leg('GND', 'GND (ground)', 'The - side of the power for the chip. The dot on the chip marks this leg.', 'ground'),
    leg('TRIG', 'TRIG (start)', 'Starts the timer: OUT goes HIGH when this leg falls below one third of the power.'),
    leg('OUT', 'OUT (output)', 'Goes HIGH and LOW. It is strong enough for an LED with a resistor, or a buzzer.', 'digital'),
    leg('RESET', 'RESET (stop)', 'LOW stops the timer and holds OUT LOW. Connect it to VCC if you do not need it.'),
    leg('CTRL', 'CTRL (fine tuning)', 'Moves the two levels that the timer looks at. You can leave it empty.'),
    leg('THR', 'THR (end)', 'Ends the time: OUT goes LOW when this leg rises above two thirds of the power.'),
    leg('DIS', 'DIS (empty the capacitor)', 'Joined to GND inside the chip while OUT is LOW. It empties the capacitor.', 'passive'),
    leg('VCC', 'VCC (power)', 'The + side of the power for the chip: 5 to 16 volts, such as a 9 V battery.', 'power'),
  ]),
  props: [], controls: [], stateKeys: ['broken'],
  draw: () => dip(4, '555 timer', 7.5, [27, 27.5]) + scorch(42, 16, .7),
  live: showBroken,
}

export interface GateKind { /** "AND" */ sign: string; chip: string; count: 4 | 6; /** Its outputs come first below the gap: 1Y, 1A, 1B */ turned?: boolean; rule(a: boolean, b: boolean): boolean }
export const GATES: Record<string, GateKind> = {
  hc08: { sign: 'AND', chip: '74HC08', count: 4, rule: (a, b) => a && b },
  hc32: { sign: 'OR', chip: '74HC32', count: 4, rule: (a, b) => a || b },
  hc04: { sign: 'NOT', chip: '74HC04', count: 6, rule: a => !a },
  hc00: { sign: 'NAND', chip: '74HC00', count: 4, rule: (a, b) => !(a && b) },
  hc86: { sign: 'XOR', chip: '74HC86', count: 4, rule: (a, b) => a !== b },
  hc02: { sign: 'NOR', chip: '74HC02', count: 4, turned: true, rule: (a, b) => !(a || b) },
}
/** The names of the 14 legs in the order of their numbers. Above the gap, the output comes before its inputs. */
const pinout = ({ count, turned }: GateKind) => {
  const below = Array.from({ length: count / 2 }, (_, i) => i + 1), above = below.map(n => n + count / 2)
  if (turned) return [...below.flatMap(n => [`${n}Y`, `${n}A`, `${n}B`]), 'GND', ...above.flatMap(n => [`${n}A`, `${n}B`, `${n}Y`]), 'VCC']
  return count === 6 ? [...below.flatMap(n => [`${n}A`, `${n}Y`]), 'GND', ...above.flatMap(n => [`${n}Y`, `${n}A`]), 'VCC'] : [...below.flatMap(n => [`${n}A`, `${n}B`, `${n}Y`]), 'GND', ...above.flatMap(n => [`${n}Y`, `${n}A`, `${n}B`]), 'VCC']
}
const gate = (type: string, does: string, output: string, words: string[], group: PartDef['group'] = 'Chips'): PartDef => {
  const { sign, chip, count } = GATES[type]
  return {
    type, name: `${sign} gate (${count === 6 ? 'six' : 'four'} in one chip)`, group, ...(GATES[type].turned ? { body: { model: 'dip14', print: GATES[type].chip } } : {}), words: [chip.toLowerCase(), chip.slice(4), 'gate', 'logic', 'chip', 'ic', ...words], help: `${does} It works without code.`,
    size: [8, 5], anchor: [1, 4], mount: 'legs',
    pins: legs(pinout(GATES[type]).map(id => {
      if (id === 'GND') return leg(id, 'GND (ground)', 'The - side of the power for the chip. Connect it to GND.', 'ground')
      if (id === 'VCC') return leg(id, 'VCC (power)', 'Power for the chip, 2 to 6 volts. Connect it to 5V on an Uno, or to 3V3 on an ESP board.', 'power')
      const n = id[0]
      return id[1] === 'Y' ? leg(id, `${id} (output ${n})`, `Output of gate ${n}. ${output.replaceAll('#', n)}`, 'digital')
        : leg(id, count === 6 ? `${id} (input ${n})` : `${id} (input of gate ${n})`, `${count === 6 ? `The input of gate ${n}` : `One of the two inputs of gate ${n}`}. It must always be joined to something, so that it is HIGH or LOW.`)
    })),
    props: [], controls: [], stateKeys: ['broken'],
    draw: () => dip(7, `${chip} ${sign}`, 8) + scorch(62, 18, .8),
    live: showBroken,
  }
}
export const hc08 = gate('hc08', 'An output goes HIGH only while both of its inputs are HIGH.', 'It is HIGH only while #A and #B are both HIGH.', ['and', 'both'])
export const hc32 = gate('hc32', 'An output goes HIGH while one of its inputs is HIGH, or both.', 'It is HIGH while #A or #B is HIGH, or both.', ['or', 'either'])
export const hc04 = gate('hc04', 'Turns a signal round: HIGH becomes LOW, and LOW becomes HIGH.', 'It is always the opposite of #A.', ['not', 'inverter', 'opposite', 'invert'])
export const hc00 = gate('hc00', 'An output goes LOW only while both of its inputs are HIGH.', 'It is LOW only while #A and #B are both HIGH.', ['nand', 'and', 'not'])
export const hc86 = gate('hc86', 'An output goes HIGH while its two inputs are different.', 'It is HIGH while #A and #B are different.', ['xor', 'different', 'or'])
/** On this chip the output comes before its two inputs. The others have it after them. */
export const hc02 = gate('hc02', 'An output goes HIGH only while both of its inputs are LOW.', 'It is HIGH only while #A and #B are both LOW.', ['nor', 'or', 'not', 'neither'], 'More gates')
