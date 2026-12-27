// Chips of the Digital lab that remember, count, add and show digits. The legs are in the order of the makers' numbers.
import type { PartDef, PartGroup, PinDef } from './def'
import { leg, legs } from './chips'
import { dip, scorch } from './svg'
import { showBroken } from './live'

type Leg = Omit<PinDef, 'at'>
const ground = (help = 'The - side of the power for the chip. Connect it to GND.') => leg('GND', 'GND (ground)', help, 'ground')
const power = (volts = '2 to 6 volts', help = 'Connect it to 5V on an Uno, or to 3V3 on an ESP board.') => leg('VCC', 'VCC (power)', `Power for the chip, ${volts}. ${help}`, 'power')
const out = (id: string, name: string, help: string) => leg(id, name, help, 'digital')

const chip = (type: string, print: string, group: PartGroup, name: string, words: string[], help: string, pins: Leg[]): PartDef => {
  const n = pins.length / 2
  return {
    type, name, group, words: [print.toLowerCase(), print.replace(/^(74HC|\D+)/, ''), 'chip', 'ic', 'logic', ...words], help, size: [n + 1, 5], anchor: [1, 4], mount: 'legs', pins: legs(pins), body: { model: `dip${2 * n}`, print },
    props: [], controls: [], stateKeys: ['broken'], draw: () => dip(n, print, 9) + scorch(5 * n + 27, 18, .8), live: showBroken,
  }
}

const dPins = (n: number): Record<'clr' | 'd' | 'clk' | 'pre' | 'q' | 'nq', Leg> => ({
  clr: leg(`${n}CLR`, `${n}CLR (clear)`, `LOW makes ${n}Q LOW at once. Connect it to VCC if you do not need it.`),
  d: leg(`${n}D`, `${n}D (data)`, `The bit to remember. It is copied to ${n}Q when the clock goes HIGH.`),
  clk: leg(`${n}CLK`, `${n}CLK (clock)`, `Each time it goes from LOW to HIGH, ${n}D is copied to ${n}Q.`),
  pre: leg(`${n}PRE`, `${n}PRE (set)`, `LOW makes ${n}Q HIGH at once. Connect it to VCC if you do not need it.`),
  q: out(`${n}Q`, `${n}Q (output ${n})`, `The bit that flip-flop ${n} remembers.`),
  nq: out(`${n}NQ`, `${n}NQ (opposite of ${n}Q)`, `HIGH while ${n}Q is LOW, and LOW while it is HIGH.`),
})
const [d1, d2] = [dPins(1), dPins(2)]
export const hc74 = chip('hc74', '74HC74', 'Flip-flops', 'D flip-flop (two in one chip)', ['flip flop', 'flipflop', 'latch', 'memory', 'remember', 'bit', 'divide', 'toggle'],
  'Remembers one bit. It copies D to Q at the moment the clock goes HIGH, and holds it until the next time.',
  [d1.clr, d1.d, d1.clk, d1.pre, d1.q, d1.nq, ground(), d2.nq, d2.q, d2.pre, d2.clk, d2.d, d2.clr, power()])

const jkPins = (n: number): Record<'clk' | 'clr' | 'j' | 'k' | 'q' | 'nq', Leg> => ({
  clk: leg(`${n}CLK`, `${n}CLK (clock)`, `Each time it goes from HIGH to LOW, the chip looks at ${n}J and ${n}K.`),
  clr: leg(`${n}CLR`, `${n}CLR (clear)`, `LOW makes ${n}Q LOW at once. Connect it to VCC if you do not need it.`),
  j: leg(`${n}J`, `${n}J (set)`, `HIGH makes ${n}Q HIGH at the next clock. With ${n}K HIGH too, ${n}Q turns over.`),
  k: leg(`${n}K`, `${n}K (reset)`, `HIGH makes ${n}Q LOW at the next clock. With ${n}J HIGH too, ${n}Q turns over.`),
  q: out(`${n}Q`, `${n}Q (output ${n})`, `The bit that flip-flop ${n} remembers.`),
  nq: out(`${n}NQ`, `${n}NQ (opposite of ${n}Q)`, `HIGH while ${n}Q is LOW, and LOW while it is HIGH.`),
})
const [j1, j2] = [jkPins(1), jkPins(2)]
export const hc73 = chip('hc73', '74HC73', 'Flip-flops', 'JK flip-flop (two in one chip)', ['flip flop', 'flipflop', 'jk', 'toggle', 'memory', 'remember', 'bit', 'divide'],
  'Remembers one bit. When the clock goes LOW, J sets it, K clears it, and both together turn it over.',
  [j1.clk, j1.clr, j1.k, power('2 to 6 volts', 'On this chip it is leg 4, not a corner leg. Connect it to 5V on an Uno, or to 3V3 on an ESP board.'), j2.clk, j2.clr, j2.j, j2.nq, j2.q, j2.k, ground('The - side of the power for the chip. On this chip it is leg 11, not a corner leg.'), j1.q, j1.nq, j1.j])

const worth = (l: string, i: number) => leg(l, `${l} (start value, worth ${2 ** i})`, `This bit goes to Q${l} when LOAD is LOW and the clock goes HIGH. Connect it to GND if you do not need it.`)
const count = (l: string, i: number) => out(`Q${l}`, `Q${l} (output, worth ${2 ** i})`, `The bit of the count that is worth ${2 ** i}.`)
export const hc161 = chip('hc161', '74HC161', 'Counters', 'Counter from 0 to 15', ['counter', 'count', 'binary', '4 bit', 'four bit', 'divide', 'load', 'hex'],
  'Counts clock pulses from 0 to 15 and starts again. Its four outputs show the number in binary.', [
    leg('CLR', 'CLR (clear)', 'LOW makes the count 0 at once. Connect it to VCC if you do not need it.'), leg('CLK', 'CLK (clock)', 'Each time it goes from LOW to HIGH, the count goes up by 1.'),
    ...['A', 'B', 'C', 'D'].map(worth), leg('ENP', 'ENP (count)', 'The chip counts only while ENP and ENT are both HIGH. Connect it to VCC to count always.'), ground(),
    leg('LOAD', 'LOAD (take the start value)', 'While it is LOW, the next clock copies A, B, C and D to the outputs. Connect it to VCC to count.'),
    leg('ENT', 'ENT (count, and carry)', 'The chip counts only while ENP and ENT are both HIGH. RCO works only while it is HIGH.'),
    count('D', 3), count('C', 2), count('B', 1), count('A', 0), out('RCO', 'RCO (carry)', 'HIGH while the count is 15 and ENT is HIGH. Connect it to ENT of the next counter to count further.'), power(),
  ])

const ten = (n: number) => out(`Q${n}`, `Q${n} (output ${n})`, n ? `HIGH only on step ${n}. All the other steps make it LOW.` : 'HIGH only on step 0, where the chip starts and where RST brings it.')
const WIDE = '3 to 18 volts', ANY = 'Connect it to 5V, or to the + of a 9 V battery. Some chips call it VDD.'
export const cd4017 = chip('cd4017', 'CD4017', 'Counters', 'Counter with ten outputs', ['counter', 'count', 'decade', 'running light', 'chaser', 'knight rider', 'sequence', 'ten', 'steps'],
  'Goes through ten outputs, one step for each clock pulse. Only one output is HIGH at a time.', [
    ...[5, 1, 0, 2, 6, 7, 3].map(ten), ground(), ...[8, 4, 9].map(ten), out('CO', 'CO (carry)', 'HIGH on steps 0 to 4, LOW on steps 5 to 9. Connect it to CLK of the next chip to count tens.'),
    leg('INH', 'INH (stop counting)', 'HIGH stops the counting. Connect it to GND to count.'), leg('CLK', 'CLK (clock)', 'Each time it goes from LOW to HIGH, the next output has its turn.'),
    leg('RST', 'RST (back to 0)', 'HIGH goes back to step 0 at once. Connect it to GND, or to an output to use fewer steps.'), power(WIDE, ANY),
  ])

const bar = (l: string) => out(`Q${l}`, `Q${l} (bar ${l.toLowerCase()})`, `Lights bar ${l} of a number display with a shared -. Put a 330 Ω resistor between them.`)
const bit = (l: string, i: number) => leg(l, `${l} (input, worth ${2 ** i})`, `The bit of the digit that is worth ${2 ** i}.`)
const [bA, bB, bC, bD] = ['A', 'B', 'C', 'D'].map(bit)
export const cd4511 = chip('cd4511', 'CD4511', 'Display drivers', 'Number display driver', ['decoder', 'bcd', 'seven segment', '7 segment', 'display', 'digit', 'driver', 'number'],
  'Turns a binary number from 0 to 9 into the bars of a digit. Above 9 it leaves the display dark.', [
    bB, bC, leg('LT', 'LT (test the bars)', 'LOW lights all seven bars, to test them. Connect it to VCC.'), leg('BL', 'BL (dark)', 'LOW makes the display dark. Connect it to VCC.'),
    leg('LE', 'LE (hold)', 'HIGH holds the digit that is shown now. Connect it to GND to follow the inputs.'), bD, bA, ground(), ...['E', 'D', 'C', 'B', 'A', 'G', 'F'].map(bar), power(WIDE, ANY),
  ])

const sum = (i: number) => out(`S${i}`, `S${i} (sum, worth ${2 ** i})`, `The bit of the answer that is worth ${2 ** i}.`)
const add = (l: string, i: number) => leg(l + i, `${l}${i} (number ${l}, worth ${2 ** i})`, `The bit of number ${l} that is worth ${2 ** i}. Connect it to GND for 0.`)
export const hc283 = chip('hc283', '74HC283', 'Adders', 'Adder for two 4-bit numbers', ['adder', 'add', 'plus', 'sum', 'binary', 'arithmetic', 'math', 'full adder', 'carry'],
  'Adds two numbers from 0 to 15. The answer comes out in binary, with a carry when it is above 15.', [
    sum(1), add('B', 1), add('A', 1), sum(0), add('A', 0), add('B', 0), leg('CIN', 'CIN (carry in)', 'HIGH adds 1 more. Connect it to COUT of the chip before this one, or to GND.'), ground(),
    out('COUT', 'COUT (carry out)', 'HIGH when the answer is above 15. It is worth 16.'), sum(3), add('B', 3), add('A', 3), sum(2), add('A', 2), add('B', 2), power(),
  ])

const address = (i: number) => leg(`A${i}`, `A${i} (address, worth ${2 ** i})`, `HIGH adds ${2 ** i} to the address 0x20 of the chip. Connect it to GND or to VCC.`)
const port = (i: number) => out(`P${i}`, `P${i} (pin ${i})`, 'Gives a strong LOW but only a very weak HIGH. Put an LED with its resistor between VCC and this pin.')
export const pcf8574 = chip('pcf8574', 'PCF8574', 'Chips', 'Pin expander (8 more pins)', ['expander', 'i2c', 'wire', 'port', 'more pins', 'gpio', 'io'],
  'Gives the board 8 more pins over the two wires SDA and SCL. Each can switch something or read a button.', [
    ...[0, 1, 2].map(address), ...[0, 1, 2, 3].map(port), ground(), ...[4, 5, 6, 7].map(port), leg('INT', 'INT (news)', 'Goes LOW when an input has changed. It needs a 10 kΩ resistor to VCC. You can leave it empty.', 'digital'),
    leg('SCL', 'SCL (clock)', 'Connect it to A5 on an Uno, 22 on an ESP32 (9 on an S3 or C3), or D1 on an ESP8266.'), leg('SDA', 'SDA (data)', 'Connect it to A4 on an Uno, 21 on an ESP32 (8 on an S3 or C3), or D2 on an ESP8266.'), power('2.5 to 6 volts'),
  ])
