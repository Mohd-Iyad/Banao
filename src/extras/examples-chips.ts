// Finished projects with a 555 timer, logic gates and a voltage regulator. The chips do the work, so there is no code.
import { button, h, led, plug, project, resistor, reach, stand, u, type W } from '../lessons/data/helpers'
import type { Part, Project } from '../model/types'
import type { Example } from './examples'

const EMPTY = 'void setup() {\n\n}\n\nvoid loop() {\n\n}\n'
/** A 9 V battery above the breadboard instead of a board. The upper lines of holes are its + and -. */
const onBattery = (title: string, parts: Part[], wires: W[]): Project => {
  const p = project(title, EMPTY, [stand('battery9v', 'bat1', [6, 6]), ...parts], [['bat1:+', h('tp4'), 'red', [[10, 5], [3, 5]]], ['bat1:-', h('tn22'), 'black', [[13, 4], [25, 4]]], ...wires])
  return { ...p, parts: p.parts.filter(x => x.id !== 'uno') }
}
/** The lower lines of holes get their power from the upper ones, round the right-hand end */
const LOWER: W[] = [[h('tn25'), h('bn25'), 'black', [[30.3, 31], [30.3, 48]]], [h('tp25'), h('bp25'), 'red', [[31.2, 30], [31.2, 49]]]]

/** What both timers share: the chip with its power, the capacitor that sets the time, and the LED on OUT */
const TIMER: Part[] = [
  plug('timer555', 'timer1', ['e10', 'e11', 'e12', 'e13', 'f13', 'f12', 'f11', 'f10'], undefined, 0),
  plug('ecap', 'c1', ['g17', 'g16'], { uF: 10 }), resistor('r3', 'b12', 'b20', 470), plug('led', 'led1', ['c20', 'c21'], { color: 'yellow' }, 0),
]
const TIMER_WIRES: W[] = [
  ...LOWER, [h('tp9'), h('j10')], [h('a10'), h('bn9')], [h('a13'), h('bp11')], [h('a21'), h('bn18')], [h('tn14'), h('j16')],
  [h('j12'), h('j17'), 'blue', [[11, 32.6], [16, 32.6]]],
]

const blinker: Example = {
  id: 'timer-blink', about: 'A 555 timer blinks a light with a battery. There is no board and no code.', tryThis: 'Click the big capacitor and choose 1 µF. How fast does it blink now?',
  project: onBattery('Blink without code', [...TIMER, resistor('r1', 'tp10', 'j11', 1000), resistor('r2', 'h11', 'h17', 47_000)], [...TIMER_WIRES, [h('b11'), h('i12'), 'green', [[8, 44], [8, 35]]]]),
}

const lamp: Example = {
  id: 'timer-lamp', about: 'Press the button. The lamp comes on, and after one second a 555 timer turns it off.', tryThis: 'Click the big capacitor and choose 47 µF. Then the lamp stays on for 5 seconds.',
  project: onBattery('A lamp that turns itself off', [...TIMER, button('btn1', 4), resistor('r1', 'tp10', 'j11', 100_000), resistor('r2', 'a11', 'bp10', 10_000)],
    [...TIMER_WIRES, [h('h11'), h('h12'), 'blue'], [h('c6'), h('c11'), 'green'], [h('a4'), h('bn4')]]),
}

const both: Example = {
  id: 'two-buttons', about: 'The light comes on only while you hold both buttons. An AND gate decides that, not the code.', tryThis: 'Take out the AND gate and put an OR gate in its place. What changes?',
  project: project('Two buttons, one light', `// The chip decides by itself, so there is nothing to do here.
// The board only gives it 5 volts.
${EMPTY}`, [button('btn1', 2), button('btn2', 7), resistor('r1', 'a4', 'bn4', 10_000), resistor('r2', 'a9', 'bn8', 10_000),
    plug('hc08', 'gate1', ['e13', 'e14', 'e15', 'e16', 'e17', 'e18', 'e19', 'f19', 'f18', 'f17', 'f16', 'f15', 'f14', 'f13'], undefined, 0), resistor('r3', 'b15', 'b21'), plug('led', 'led1', ['c21', 'c22'], { color: 'green' }, 0)],
  [[u('5V'), h('tp14')], [u('GND.1'), h('tn15')], LOWER[0], [h('tp2'), h('j2')], [h('tp6'), h('j7')], [h('tp11'), h('j13')], [h('a19'), h('bn16')], [h('a22'), h('bn19')],
    [h('c4'), h('c13'), 'yellow'], [h('d9'), h('d14'), 'blue']]),
}

const fiveVolts: Example = {
  id: 'nine-to-five', about: 'A regulator makes a steady 5 volts from a 9 volt battery, as a phone charger does from its plug.', tryThis: 'Open Instruments and choose Meter. Measure the volts on IN, and then on OUT.',
  project: onBattery('9 V to 5 V', [plug('reg7805', 'reg1', ['g16', 'g15', 'g14']), reach('capacitor', 'c1', 'i16', 'i19', { uF: 0.33 }), reach('capacitor', 'c2', 'i14', 'i11', { uF: 0.1 }), led('led1', 'g8', 'g7'), resistor('r1', 'h7', 'h2')],
    [[h('tp14'), h('j16')], [h('tn13'), h('j15')], [h('tn16'), h('j19')], [h('tn10'), h('j11')], [h('j14'), h('j8'), 'red', [[13, 32.6], [7, 32.6]]], [h('tn2'), h('j2')]]),
}

export const CHIP_EXAMPLES: Example[] = [blinker, lamp, both, fiveVolts]
