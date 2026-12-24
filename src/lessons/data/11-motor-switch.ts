import type { Expect, Lesson } from '../types'
import { add, at, h, hints, project, see, set, swap, u, vary, wait, withTasks } from './helpers'
import { BENDS, motorParts, wiring as w } from './motor'

const CODE = `const int MOTOR = 9;

void setup() {
  pinMode(MOTOR, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  digitalWrite(MOTOR, HIGH);
  Serial.println("Motor on");
  delay(2000);
  digitalWrite(MOTOR, LOW);
  Serial.println("Motor off");
  delay(4000);
}
`
const start = project('A switch for a motor', CODE, motorParts, [w.ground, w.source, w.hold, w.stripe, w.batPlus, w.motorPlus, w.motorMinus])
const tasks = [
  add('Join the two grounds. Connect the **-** wire of the battery to the long row marked **-**. GND of the board is in the same row.', 'bat1:-', h('tn23')),
  add('Connect **pin 9** to the resistor in front of the **MOSFET**. This wire tells the MOSFET when to let electricity through.', u('9'), h('j26'), 'Click pin 9 here'),
]
const done = withTasks(start, tasks, { 0: [...BENDS.minus].reverse() })

const longer = swap(swap(CODE, 'delay(2000)', 'delay(3000)'), 'delay(4000)', 'delay(6000)')
const lamp = swap(swap(swap(longer, '  pinMode(MOTOR, OUTPUT);', '  pinMode(MOTOR, OUTPUT);\n  pinMode(LED_BUILTIN, OUTPUT);'),
  '  digitalWrite(MOTOR, HIGH);', '  digitalWrite(MOTOR, HIGH);\n  digitalWrite(LED_BUILTIN, HIGH);'), '  digitalWrite(MOTOR, LOW);', '  digitalWrite(MOTOR, LOW);\n  digitalWrite(LED_BUILTIN, LOW);')
const warn = `const int MOTOR = 9;

void setup() {
  pinMode(MOTOR, OUTPUT);
  pinMode(LED_BUILTIN, OUTPUT);
}

void loop() {
  int count = 0;
  while (count < 3) {
    digitalWrite(LED_BUILTIN, HIGH);
    delay(300);
    digitalWrite(LED_BUILTIN, LOW);
    delay(300);
    count = count + 1;
  }
  digitalWrite(MOTOR, HIGH);
  delay(3000);
  digitalWrite(MOTOR, LOW);
  delay(5000);
}
`
const spins: Expect = { part: 'motor1', key: 'rpm', above: 6000 }, rests: Expect = { part: 'motor1', key: 'rpm', below: 500 }
const small = (on: boolean): Expect => ({ part: 'uno', key: 'L', ...(on ? { above: 0.5 } : { below: 0.1 }) })

export const motorSwitch: Lesson = {
  id: 'motor-switch', kind: 'lesson', n: 11, title: 'A switch for a motor', about: 'Start and stop a motor with a MOSFET', shows: ['motor', 'nmos', 'battery9v'],
  teaches: ['LED_BUILTIN'],
  start,
  steps: [
    {
      kind: 'predict',
      ask: 'An LED needs very little electricity. This motor needs about 20 times more. Can a pin of the board run the motor by itself?',
      choices: ['No, the pin is too weak', 'Yes, a pin can run anything'], answer: 0,
      why: 'A pin is too weak, and the motor could damage the board. So the motor gets its own battery, and the pin only works a strong switch.',
      look: [at('Motor', { part: 'motor1' }), at('Battery', { part: 'bat1' }), at('MOSFET', { part: 'fet1' })],
    },
    { kind: 'build', intro: 'The black part with three legs is a **MOSFET**. Say: moss-fet. It is a switch with no moving parts. A pin can turn it on and off. Two wires are missing.', tasks },
    {
      kind: 'run',
      say: 'Click **Run**.', then: 'Watch the motor for one round: it starts, stops, and starts again.',
      until: { all: [spins, { said: 'Motor on[\\s\\S]*Motor off[\\s\\S]*Motor on' }] },
      point: at('Watch the motor', { part: 'motor1' }),
      pass: 'It spins! The battery gives the power, and pin 9 gives the orders.',
    },
    {
      kind: 'measure',
      say: 'Look at the voltage at hole **g21**. That is the **gate**, the leg that switches the MOSFET. What is it while the motor is on?',
      until: { ref: h('g21'), above: 4 },
      point: at('This is the gate', { ref: h('g21') }), also: { el: 'volts' },
      pass: 'About 5 V on the gate opens the way. At 0 V the way is closed, and the motor rolls to a stop.',
    },
    {
      kind: 'read',
      parts: [
        { at: { line: 'MOTOR =' }, label: 'A name', say: ['`MOTOR` is pin 9. It is joined to the gate of the MOSFET, not to the motor itself.'] },
        { at: { line: 'MOTOR, HIGH', to: 'Motor on' }, label: 'Motor on', say: ['The gate gets 5 V. Now electricity can flow from the battery, through the motor and the MOSFET, back to the battery.'] },
        { at: { line: 'MOTOR, LOW', to: 'Motor off' }, label: 'Motor off', say: ['The gate goes to 0 V and the way is closed. The code is the same as for an LED.'] },
      ],
      quiz: {
        ask: 'Where does the electricity for the motor come from?', choices: ['From pin 9', 'From the battery', 'From the USB cable'], answer: 1,
        right: 'Yes! The pin only works the switch.', wrong: 'Not quite. Follow the red wire from the motor.',
        point: at('Follow the wire from here', { ref: 'motor1:+' }),
      },
    },
    {
      kind: 'fix',
      broken: { project: vary(done, { wire: ['w1', u('GND.1'), h('j17')] }) },
      say: 'We moved one wire. The code says Motor on, but the motor does not move. Find out why, and put it right.',
      checks: [
        wait(1.7), see(spins, 'The code said Motor on, but the motor did not spin.'),
        wait(3.9), see({ part: 'motor1', key: 'rpm', below: 5000 }, 'The motor went on spinning when the code said Motor off.'),
      ],
      hints: hints(
        { say: 'Look at the black wires. The board and the battery must share the same ground.', point: at('GND of the board', { ref: u('GND.1') }) },
        { say: 'Follow the black wire from GND on the board. Does it end in the row marked **-**, with the - of the battery?', point: at('Where does this end go?', { ref: h('j17') }) },
        { say: 'The wire is in hole **j17**, which is joined to nothing. Move it to hole **tn15**, in the row marked **-**.', point: at('It belongs here', { ref: h('tn15') }) },
      ),
      pass: 'Fixed. 5 V means 5 V **more than ground**. Without a shared ground, the MOSFET cannot understand the pin.',
      answer: { project: done },
    },
    {
      kind: 'change',
      edits: [
        {
          say: 'Let the motor run for 3 seconds and rest for 6 seconds. Change both `delay` lines, then click **Run**.',
          point: at('Change this wait, and the one below', { line: 'delay' }),
          checks: [
            wait(2.8), see(spins, 'The motor was not at full speed near the end of the 3 seconds.'),
            set({}), wait(4), see({ said: 'on', not: true }, 'The motor started again too early. The rest should be 6 seconds.'), wait(3.4), see(spins, 'The motor did not start again after 9 seconds.'),
          ],
          pass: 'You decide how long the motor works and rests.',
          answer: longer,
        },
        {
          say: 'New word: `LED_BUILTIN`. It is the name of the small light marked **L** on the board. Make it show when the motor is on. You need three new lines. Then click **Run**.',
          example: 'pinMode(LED_BUILTIN, OUTPUT);\ndigitalWrite(LED_BUILTIN, HIGH);\ndigitalWrite(LED_BUILTIN, LOW);',
          point: at('Put each new line next to its MOTOR line', { line: 'pinMode' }),
          checks: [
            wait(1.5), see(small(true), 'The motor was on, but the small light L was off.'), see(spins, 'The motor does not start any more.'),
            wait(3), see(small(false), 'The motor was off, but the small light L was still on.'),
          ],
          pass: 'Now you can see the order of the board, even when you cannot see the motor.',
          answer: lamp,
        },
      ],
    },
    {
      kind: 'challenge',
      say: 'Your turn. Machines warn people before they start. First the small light L blinks **three times**, 300 on and 300 off, while the motor is still. Then the motor runs for 3 seconds. Then it rests for 5 seconds, and all starts again.',
      pieces: [
        { code: 'digitalWrite(LED_BUILTIN, HIGH);', does: 'The small light L goes on. With `LOW` it goes off.' },
        { code: 'delay(300);', does: 'A short wait.' },
        { code: 'int count = 0;', does: 'A box that counts. It starts at 0.' },
        { code: 'while (count < 3) { }', does: 'Does the lines between `{` and `}` as long as the count is less than 3.' },
        { code: 'count = count + 1;', does: 'Counts one more.' },
        { code: 'delay(5000);', does: 'Waits for 5 seconds.' },
      ],
      checks: [
        wait(0.2), see(small(true), 'The small light L was off at the start. It should blink first.'),
        wait(0.25), see(small(false), 'The small light L did not go off after 300.'), wait(0.35), see(small(true), 'The small light L blinked only once.'),
        wait(0.55), see(small(true), 'The small light L blinked only two times.'), see(rests, 'The motor started before the warning was over.'),
        wait(2.8), see(spins, 'The motor did not run after the warning.'), see(small(false), 'The small light L should be off while the motor runs.'),
        wait(5.4), see({ part: 'motor1', key: 'rpm', below: 1500 }, 'The motor did not get its rest.'),
        wait(0.4), see(small(true), 'The warning did not start again after the rest.'),
      ],
      hints: hints(
        { say: 'You already have the parts: a blink from lesson 1, and a motor that starts and stops.', point: at('It all goes in loop', { line: 'void loop' }) },
        { say: 'You can write the blink three times, or count to 3 with `while` as in lesson 8.', point: at('Start your blinking here', { line: 'void loop' }) },
        { say: 'At the top of `loop`, blink L three times with `delay(300)`. Then motor on, `delay(3000)`, motor off, `delay(5000)`. Take out the other lines for L.', point: at('Start here', { line: 'void loop' }) },
      ),
      pass: 'You did it! A warning first, then the power. Real machines do the same.',
      answer: { code: warn },
    },
  ],
}
