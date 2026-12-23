// Voltage regulators: they make a steady voltage out of a higher one
import type { PartDef, PinDef } from './def'
import { text, to220 } from './svg'
import { showBroken } from './live'

const leg = (id: string, x: number, name: string, help: string, role: PinDef['role']): PinDef => ({ id, name, help, at: [x, 8.5], role })
const regulator = (type: string, print: string, size: number, name: string, words: string[], help: string, pins: PinDef[]): PartDef => ({
  type, name, group: 'Power', words: ['regulator', 'voltage', 'volts', 'chip', 'ic', 'steady', 'power', ...words], help, size: [4, 9], anchor: [1, 8.5], mount: 'legs', pins,
  props: [], controls: [], stateKeys: ['broken'],
  draw: () => to220(text(20, 35, print, { size, weight: 700 }) + pins.map(p => text(p.at[0] * 10 + 2.5, 54, p.id, { size: 7, anchor: 'start', up: true })).join('')),
  live: showBroken,
})
export const reg7805 = regulator('reg7805', '7805', 12, '5 V regulator (7805)', ['7805', 'l7805', '5v', 'five volts'],
  'Makes a steady 5 volts from a battery of 7 volts or more. What is left over becomes heat.', [
    leg('IN', 1, 'IN (power in)', 'Connect it to the + of a battery of 7 volts or more, and to a small capacitor.', 'power'),
    leg('GND', 2, 'GND (ground)', 'Connect it to the - of the battery. Everything on the 5 volt side needs this ground too.', 'ground'),
    leg('OUT', 3, 'OUT (5 volts)', 'Gives 5 volts, up to 1 amp. Put a small capacitor from here to GND.', 'power'),
  ])
export const lm317 = regulator('lm317', 'LM317', 9.5, 'Adjustable regulator (LM317)', ['317', 'adjustable', 'variable'],
  'Makes the voltage that you choose with two resistors. The power must be about 2 volts higher than that.', [
    leg('ADJ', 1, 'ADJ (sets the voltage)', 'Put one resistor from OUT to here and one from here to GND. The bigger the second one, the higher the voltage.', 'passive'),
    leg('OUT', 2, 'OUT (power out)', 'Gives 1.25 volts more than ADJ has, up to 1.5 amps.', 'power'),
    leg('IN', 3, 'IN (power in)', 'Connect it to the + of the power, about 2 volts higher than you want on OUT.', 'power'),
  ])
