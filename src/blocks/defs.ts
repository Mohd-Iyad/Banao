// Every block: its words, its places and its colour. Plain data, so the tests and the generator can read it without Blockly.
import { type BoardType, is32 } from '../compiler/boards'
import { type PinJob, type PinUse, usualPin } from './pins'

export type Kind = 'basic' | 'pins' | 'loops' | 'logic' | 'numbers' | 'variables' | 'text' | 'sound' | 'motors' | 'sensors' | 'screen'
/** White words on each of these have a contrast of at least 4.5 to 1. The second colour is for blocks that wait inside another one. */
export const COLOURS: Record<Kind, [name: string, main: string, dark: string]> = {
  basic: ['Basic', '#2A4BA0', '#1E3880'], pins: ['Pins', '#AD4800', '#863800'], loops: ['Loops', '#1F7A3A', '#165A2A'], logic: ['Logic', '#0C6E77', '#08525A'],
  numbers: ['Numbers', '#6B4BB5', '#523793'], variables: ['Variables', '#B02A5B', '#861D43'], text: ['Text and serial', '#84590A', '#634206'], sound: ['Sound', '#93388F', '#702A6D'],
  motors: ['Motors', '#4D5F22', '#394718'], sensors: ['Sensors', '#1D69A0', '#154F79'], screen: ['Screen', '#4A5063', '#343949'],
}

type Num = 'Number'
type Bool = 'Boolean'
type Str = 'String'
export type Arg =
  | { type: 'field_pin'; name: string; job: PinJob; use: PinUse }
  | { type: 'field_dropdown'; name: string; options: [string, string][] }
  | { type: 'field_number'; name: string; value: number; min: number; max: number }
  | { type: 'field_input'; name: string; text: string }
  | { type: 'field_variable'; name: string; variable: string }
  | { type: 'input_value'; name: string; check?: (Num | Bool | Str)[]; /** What waits in the empty place */ empty?: Empty }
  | { type: 'input_statement'; name: string }
  | { type: 'input_end_row' } | { type: 'input_dummy' }
export type Empty = [type: string, fields: Record<string, string | number>]
export interface Def {
  type: string; kind: Kind; message: string; args: Arg[]; tip: string | Partial<Record<'uno' | 'esp32' | 'esp8266', string>>
  /** Leave out for a block that stands in a row of blocks */
  gives?: (Num | Bool | Str)[]
  hat?: true
}

const pin = (name: string, job: PinJob, use: PinUse): Arg => ({ type: 'field_pin', name, job, use })
const pick = (name: string, ...options: [string, string][]): Arg => ({ type: 'field_dropdown', name, options })
const num = (name: string, n: number): Arg => ({ type: 'input_value', name, check: ['Number'], empty: ['number', { NUM: n }] })
const truth = (name: string, empty: 'true' | 'false'): Arg => ({ type: 'input_value', name, check: ['Boolean'], empty: ['truth', { VALUE: empty }] })
const any = (name: string, text: string): Arg => ({ type: 'input_value', name, empty: ['text', { TEXT: text }] })
const inside = (name: string): Arg => ({ type: 'input_statement', name })
const row: Arg = { type: 'input_end_row' }, box: Arg = { type: 'field_variable', name: 'VAR', variable: 'count' }
const N: Num[] = ['Number'], B: Bool[] = ['Boolean']
export const BIG = 2147483647
const NOTES: [string, string][] = [['C', '262'], ['D', '294'], ['E', '330'], ['F', '349'], ['G', '392'], ['A', '440'], ['B', '494'], ['high C', '523'], ['high D', '587'], ['high E', '659'], ['high F', '698'], ['high G', '784'], ['low C', '131'], ['low G', '196']]
const note: Arg = { type: 'input_value', name: 'NOTE', check: ['Number'], empty: ['note', { NOTE: '262' }] }
const sensor = pick('KIND', ['DHT11', 'DHT11'], ['DHT22', 'DHT22'])

export const DEFS: Def[] = [
  { type: 'start', kind: 'basic', hat: true, message: 'when it starts', args: [], tip: 'The blocks under this run one time, when the board starts.' },
  { type: 'forever', kind: 'basic', hat: true, message: 'forever', args: [], tip: 'The blocks under this run from top to bottom, again and again.' },
  { type: 'wait_s', kind: 'basic', message: 'wait %1 seconds', args: [num('TIME', 1)], tip: 'Does nothing for this many seconds. 0.5 is half a second.' },
  { type: 'wait_ms', kind: 'basic', message: 'wait %1 milliseconds', args: [num('TIME', 500)], tip: 'Does nothing for this long. 1000 milliseconds are 1 second.' },

  { type: 'pin_set', kind: 'pins', message: 'turn pin %1 %2', args: [pin('PIN', 'out', 'led'), pick('STATE', ['on', 'HIGH'], ['off', 'LOW'])], tip: 'Turns a pin on or off, and with it the light or part that is joined to it.' },
  { type: 'pin_dim', kind: 'pins', message: 'set brightness of pin %1 to %2', args: [pin('PIN', 'dim', 'dim'), { type: 'input_value', name: 'LEVEL', check: ['Number'], empty: ['level', { NUM: 128 }] }], tip: 'Dims a light. 0 is off, 128 is half and 255 is fully on. Only some pins can do this, so only those are in the list.' },
  { type: 'pin_button', kind: 'pins', message: 'button on pin %1 is pressed', args: [pin('PIN', 'press', 'button')], gives: B, tip: 'Yes while the button is pressed. Join the button to this pin and to GND. No resistor is needed: the board itself keeps the pin on (pull-up) until the button joins it to GND.' },
  { type: 'pin_read', kind: 'pins', message: 'pin %1 is on', args: [pin('PIN', 'read', 'read')], gives: B, tip: 'Yes while something gives power to this pin, such as a motion sensor.' },
  { type: 'pin_measure', kind: 'pins', message: 'measure pin %1', args: [pin('PIN', 'measure', 'knob')], gives: N, tip: { uno: 'Measures the voltage on a pin as a number from 0 to 1023. 0 is no voltage and 1023 is 5 volts.', esp32: 'Measures the voltage on a pin as a number from 0 to 4095. 0 is no voltage and 4095 is 3.3 volts.', esp8266: 'Measures the voltage on the pin as a number from 0 to 1023. 0 is no voltage and 1023 is 3.3 volts.' } },

  { type: 'repeat', kind: 'loops', message: 'repeat %1 times %2 %3', args: [num('TIMES', 10), row, inside('DO')], tip: 'Runs the blocks inside this many times, then goes on.' },
  { type: 'while_do', kind: 'loops', message: 'while %1 %2 %3', args: [truth('IF', 'false'), row, inside('DO')], tip: 'Runs the blocks inside again and again, as long as this is true.' },
  { type: 'wait_until', kind: 'loops', message: 'wait until %1', args: [truth('IF', 'true')], tip: 'Stops here until this is true, for example until a button is pressed.' },
  { type: 'count_with', kind: 'loops', message: 'count with %1 from %2 to %3 %4 %5', args: [box, num('FROM', 1), num('TO', 10), row, inside('DO')], tip: 'Runs the blocks inside once for each number. The variable holds the number.' },

  { type: 'if_do', kind: 'logic', message: 'if %1 then %2 %3', args: [truth('IF', 'true'), row, inside('DO')], tip: 'Runs the blocks inside only if this is true.' },
  { type: 'if_else', kind: 'logic', message: 'if %1 then %2 %3 else %4 %5', args: [truth('IF', 'true'), row, inside('DO'), row, inside('ELSE')], tip: 'Runs the first blocks if this is true, and the other blocks if it is not.' },
  { type: 'compare', kind: 'logic', message: '%1 %2 %3', args: [num('A', 0), pick('OP', ['=', '=='], ['is not', '!='], ['<', '<'], ['≤', '<='], ['>', '>'], ['≥', '>=']), num('B', 0)], gives: B, tip: 'Compares two numbers. < means smaller than, > means larger than.' },
  { type: 'both', kind: 'logic', message: '%1 %2 %3', args: [truth('A', 'true'), pick('OP', ['and', '&&'], ['or', '||']), truth('B', 'true')], gives: B, tip: 'and: true if both are true. or: true if one of them is true.' },
  { type: 'opposite', kind: 'logic', message: 'not %1', args: [truth('A', 'true')], gives: B, tip: 'Turns true into false, and false into true.' },
  { type: 'truth', kind: 'logic', message: '%1', args: [pick('VALUE', ['true', 'true'], ['false', 'false'])], gives: B, tip: 'Always true, or always false.' },

  { type: 'number', kind: 'numbers', message: '%1', args: [{ type: 'field_number', name: 'NUM', value: 0, min: -BIG, max: BIG }], gives: N, tip: 'A number. Click it to type another one.' },
  { type: 'level', kind: 'numbers', message: '%1', args: [{ type: 'field_number', name: 'NUM', value: 128, min: 0, max: 255 }], gives: N, tip: 'A number from 0 to 255.' },
  { type: 'angle', kind: 'numbers', message: '%1', args: [{ type: 'field_number', name: 'NUM', value: 90, min: 0, max: 180 }], gives: N, tip: 'An angle from 0 to 180 degrees.' },
  { type: 'sum', kind: 'numbers', message: '%1 %2 %3', args: [num('A', 1), pick('OP', ['+', '+'], ['-', '-'], ['×', '*'], ['÷', '/']), num('B', 1)], gives: N, tip: 'Adds, subtracts, multiplies or divides two numbers. 7 ÷ 2 gives 3.5.' },
  { type: 'rest', kind: 'numbers', message: 'what is left of %1 ÷ %2', args: [num('A', 7), num('B', 2)], gives: N, tip: 'What is left after dividing whole numbers. 7 ÷ 2 leaves 1.' },
  { type: 'random', kind: 'numbers', message: 'random number from %1 to %2', args: [num('FROM', 1), num('TO', 6)], gives: N, tip: 'A different whole number each time, like a dice.' },
  { type: 'map', kind: 'numbers', message: 'change %1 %2 from %3 to %4 %5 into %6 to %7', args: [num('VALUE', 512), row, num('A', 0), num('B', 1023), row, num('C', 0), num('D', 255)], gives: N, tip: 'Moves a number from one range into another (map). For example 0 to 1023 from a knob becomes 0 to 255 for a light.' },
  { type: 'keep', kind: 'numbers', message: 'keep %1 between %2 and %3', args: [num('VALUE', 50), num('LOW', 0), num('HIGH', 100)], gives: N, tip: 'A number that is too small or too large becomes the nearest one that is allowed (constrain).' },
  { type: 'round', kind: 'numbers', message: 'round %1', args: [num('A', 2.6)], gives: N, tip: 'The nearest whole number. 2.6 becomes 3.' },
  { type: 'clock', kind: 'numbers', message: 'milliseconds since the start', args: [], gives: N, tip: 'How long the board has been running. 1000 is one second.' },

  { type: 'var_set', kind: 'variables', message: 'set %1 to %2', args: [box, { type: 'input_value', name: 'VALUE', check: ['Number', 'Boolean'], empty: ['number', { NUM: 0 }] }], tip: 'Puts a number in the variable. What was in it before is gone.' },
  { type: 'var_change', kind: 'variables', message: 'change %1 by %2', args: [box, num('BY', 1)], tip: 'Adds this number to the variable. Use -1 to count down.' },
  { type: 'var_get', kind: 'variables', message: '%1', args: [box], gives: ['Number', 'Boolean'], tip: 'The number that is in the variable now.' },

  { type: 'serial_line', kind: 'text', message: 'print %1 and a new line', args: [any('VALUE', 'Hello')], tip: 'Shows this in the Serial monitor. The next thing starts on a new line.' },
  { type: 'serial_print', kind: 'text', message: 'print %1', args: [any('VALUE', 'Hello')], tip: 'Shows this in the Serial monitor. The next thing comes right behind it.' },
  { type: 'serial_value', kind: 'text', message: 'print name %1 and value %2', args: [{ type: 'field_input', name: 'NAME', text: 'light' }, num('VALUE', 0)], tip: 'Shows a name and a number on one line, such as light: 512. The graph of the Serial monitor can draw these.' },
  { type: 'text', kind: 'text', message: '“ %1 ”', args: [{ type: 'field_input', name: 'TEXT', text: '' }], gives: ['String'], tip: 'Letters and words. Click to type.' },
  { type: 'join', kind: 'text', message: 'join %1 %2', args: [any('A', 'I see '), any('B', '')], gives: ['String'], tip: 'Puts two pieces together: text, numbers or both.' },

  { type: 'play', kind: 'sound', message: 'play note %1 on pin %2 %3 for %4 milliseconds', args: [note, pin('PIN', 'out', 'buzzer'), { type: 'input_dummy' }, num('TIME', 300)], tip: 'Plays a note on a buzzer and waits until it ends. Put some of these under each other to make a tune.' },
  { type: 'tone', kind: 'sound', message: 'start note %1 on pin %2', args: [note, pin('PIN', 'out', 'buzzer')], tip: 'Starts a note on a buzzer. It goes on until you stop it.' },
  { type: 'tone_stop', kind: 'sound', message: 'stop the sound on pin %1', args: [pin('PIN', 'out', 'buzzer')], tip: 'Makes the buzzer quiet.' },
  { type: 'note', kind: 'sound', message: '%1', args: [pick('NOTE', ...NOTES)], gives: N, tip: 'A note. Its number says how often the sound swings in one second.' },

  { type: 'servo', kind: 'motors', message: 'turn servo on pin %1 to %2 degrees', args: [pin('PIN', 'out', 'servo'), { type: 'input_value', name: 'ANGLE', check: ['Number'], empty: ['angle', { NUM: 90 }] }], tip: 'Turns the arm of a servo to an angle from 0 to 180. It needs a moment to get there, so put a wait after it.' },
  { type: 'motor', kind: 'motors', message: 'motor on pins IN1 %1 IN2 %2 goes %3', args: [pin('IN1', 'out', 'in1'), pin('IN2', 'out', 'in2'), pick('WAY', ['forward', 'forward'], ['backward', 'backward'], ['nowhere (stop)', 'stop'])], tip: 'Turns a motor that is joined to a motor driver. A motor needs too much power to be joined to a pin directly.' },
  { type: 'motor_speed', kind: 'motors', message: 'set motor speed on pin EN %1 to %2', args: [pin('PIN', 'dim', 'speed'), { type: 'input_value', name: 'SPEED', check: ['Number'], empty: ['level', { NUM: 200 }] }], tip: 'How fast the motor of a motor driver turns, from 0 to 255.' },

  { type: 'distance', kind: 'sensors', message: 'distance in cm, trig %1 echo %2', args: [pin('TRIG', 'out', 'trig'), pin('ECHO', 'read', 'echo')], gives: N, tip: 'How far away something is, from a distance sensor. It gives 400 if nothing is near.' },
  { type: 'temperature', kind: 'sensors', message: 'temperature from %1 on pin %2', args: [sensor, pin('PIN', 'out', 'dht')], gives: N, tip: 'The temperature in degrees Celsius. The sensor measures anew every 2 seconds.' },
  { type: 'humidity', kind: 'sensors', message: 'humidity from %1 on pin %2', args: [sensor, pin('PIN', 'out', 'dht')], gives: N, tip: 'How much water is in the air, from 0 to 100 percent.' },

  { type: 'lcd', kind: 'screen', message: 'write %1 on LCD line %2', args: [any('TEXT', 'Hello'), pick('ROW', ['1', '0'], ['2', '1'])], tip: 'Writes on the LCD screen with four wires (GND, VCC, SDA, SCL). 16 letters fit on a line.' },
  { type: 'lcd_clear', kind: 'screen', message: 'clear the LCD', args: [], tip: 'Takes everything off the LCD screen.' },
  { type: 'oled', kind: 'screen', message: 'write %1 on OLED line %2', args: [any('TEXT', 'Hello'), pick('ROW', ['1', '0'], ['2', '1'], ['3', '2'], ['4', '3'])], tip: 'Writes on the small OLED screen. 10 letters fit on a line.' },
  { type: 'oled_clear', kind: 'screen', message: 'clear the OLED', args: [], tip: 'Takes everything off the OLED screen.' },
]
const byType = new Map(DEFS.map(d => [d.type, d]))
export const defOf = (type: string) => byType.get(type)
export const tipFor = (d: Def, board: BoardType) => typeof d.tip === 'string' ? d.tip : d.tip[(is32(board) ? 'esp32' : board) as 'uno'] ?? d.tip.uno!

/** What each category holds. A few blocks are in two of them, where a beginner looks for them. `#`: a heading. */
export const DRAWERS: [Kind, string[]][] = [
  ['basic', ['pin_set', 'wait_s', 'wait_ms', 'serial_line']],
  ['pins', ['#Switch', 'pin_set', 'pin_dim', '#Read', 'pin_button', 'pin_read', 'pin_measure']],
  ['loops', ['repeat', 'while_do', 'wait_until', 'count_with']],
  ['logic', ['if_do', 'if_else', '#True or not true', 'compare', 'both', 'opposite', 'truth']],
  ['numbers', ['number', 'sum', 'random', 'map', 'keep', 'round', 'rest', 'clock']],
  ['variables', []],
  ['text', ['#Serial monitor', 'serial_line', 'serial_print', 'serial_value', '#Text', 'text', 'join']],
  ['sound', ['play', 'tone', 'tone_stop', 'note']],
  ['motors', ['#Servo', 'servo', '#Motor with a motor driver', 'motor', 'motor_speed']],
  ['sensors', ['pin_button', 'pin_measure', 'distance', 'temperature', 'humidity']],
  ['screen', ['#LCD screen', 'lcd', 'lcd_clear', '#OLED screen', 'oled', 'oled_clear']],
]

export interface Saved { type: string; id?: string; x?: number; y?: number; deletable?: false; fields?: Record<string, unknown>; inputs?: Record<string, { block?: Saved; shadow?: Saved }>; next?: { block: Saved } }
/** A new block with the usual pins of this board, and something in every empty place */
export function fresh(type: string, board: BoardType, set: { fields?: Record<string, unknown>; inputs?: Record<string, Saved> } = {}): Saved {
  const fields: Record<string, unknown> = {}, inputs: NonNullable<Saved['inputs']> = {}
  for (const a of defOf(type)!.args) {
    if (a.type === 'field_pin') fields[a.name] = usualPin(board, a.use)
    else if (a.type === 'input_value' && a.empty) inputs[a.name] = { shadow: { type: a.empty[0], fields: { ...a.empty[1] } } }
  }
  for (const [name, block] of Object.entries(set.inputs ?? {})) inputs[name] = { ...inputs[name], block }
  return { type, fields: { ...fields, ...set.fields }, ...(Object.keys(inputs).length && { inputs }) }
}
