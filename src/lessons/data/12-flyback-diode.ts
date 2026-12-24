import type { Expect, Lesson } from '../types'
import { add, at, h, hints, project, reach, see, swap, u, vary, wait, withTasks } from './helpers'
import { motorParts, wiring as w } from './motor'

const CODE = `const int MOTOR = 9;

void setup() {
  pinMode(MOTOR, OUTPUT);
}

void loop() {
  digitalWrite(MOTOR, HIGH);
  delay(30);
  digitalWrite(MOTOR, LOW);
  delay(30);
}
`
const start = project('Tame the spark', CODE, motorParts, [w.ground, w.source, w.hold, w.batPlus, w.batMinus, w.motorPlus, w.motorMinus])
const tasks = [
  add('The end of the diode with the stripe goes to the **+** side of the motor. Connect the **stripe end** of the diode to the long **+** row.', h('j15'), h('tp13')),
  add('Connect **pin 9** to the resistor in front of the **MOSFET**, so the board can switch the motor.', u('9'), h('j26'), 'Click pin 9 here'),
]
const done = withTasks(start, tasks)

const slow = CODE.replaceAll('delay(30)', 'delay(500)')
const count = swap(slow, '  pinMode(MOTOR, OUTPUT);', `  pinMode(MOTOR, OUTPUT);
  Serial.begin(9600);
  for (int i = 3; i > 0; i = i - 1) {
    Serial.println(i);
    delay(500);
  }`)
const bursts = `const int MOTOR = 9;

void setup() {
  pinMode(MOTOR, OUTPUT);
}

void loop() {
  for (int i = 0; i < 5; i = i + 1) {
    digitalWrite(MOTOR, HIGH);
    delay(500);
    digitalWrite(MOTOR, LOW);
    delay(500);
  }
  delay(3000);
}
`
const on: Expect = { ref: 'fet1:G', above: 3 }, off: Expect = { ref: 'fet1:G', below: 1 }
const turns: Expect = { part: 'motor1', key: 'rpm', above: 2000 }

export const flybackDiode: Lesson = {
  id: 'flyback-diode', kind: 'lesson', n: 12, title: 'Tame the spark', about: 'See why every motor needs a diode', shows: ['diode', 'motor'],
  teaches: ['for'], scope: true,
  start,
  steps: [
    {
      kind: 'predict',
      ask: 'Inside a motor is a long wire, rolled up in a coil. A coil does not like a sudden stop. What happens when you switch the motor off very fast?',
      choices: ['A short jump of high voltage', 'Nothing special', 'The motor turns backwards'], answer: 0,
      why: 'The coil pushes to keep the electricity moving. For a moment, the 9 V circuit can jump to many times that. It is called a **spike**.',
      look: [at('Motor', { part: 'motor1' }), at('Diode', { part: 'd1' })],
    },
    { kind: 'build', intro: 'A **diode** is a one-way street for electricity. Here it gives the coil a safe path when the motor is switched off. The stripe shows which end is which.', tasks },
    {
      kind: 'run',
      say: 'Click **Run**.', then: 'The board switches the motor on and off about 16 times each second. Watch it speed up.',
      until: turns,
      point: at('Watch the motor', { part: 'motor1' }),
      pass: 'It spins, even though it is switched off half of the time.',
    },
    {
      kind: 'measure',
      say: 'Open **Instruments** and click **Oscilloscope**. It draws a voltage as a line over time. Click **Pick** next to the yellow **A**, then click hole **i20**, the switched side of the motor. How high does the line go?',
      until: { all: [turns, { ref: h('i20'), above: 0.5 }] },
      point: at('Put probe A here', { ref: h('i20') }), also: { el: 'instruments' },
      pass: 'The line has a flat top, a little above 9 V. The diode catches the spike and leads it back.',
    },
    {
      kind: 'read',
      parts: [
        { at: { line: 'MOTOR, HIGH' }, label: 'Fills the coil', say: ['Electricity flows through the coil. The diode does nothing, because its stripe points to the + side.'] },
        { at: { line: 'MOTOR, LOW' }, label: 'The sudden stop', say: ['The MOSFET closes the way. The coil still pushes.', 'Now the electricity goes round through the diode, and slowly comes to rest.'] },
        { at: { line: 'delay' }, label: 'Again and again', say: ['`30` is very short. The motor does not have time to stop between two pushes.'] },
      ],
      quiz: {
        ask: 'Which way must the stripe of the diode point?', choices: ['To the + side of the motor', 'To the MOSFET side'], answer: 0,
        right: 'Yes! Then it does nothing while the motor runs, and helps when it stops.', wrong: 'Not quite. The other way round, the battery would push straight through the diode.',
        point: at('Look at the diode', { part: 'd1' }),
      },
    },
    {
      kind: 'fix',
      broken: { project: vary(done, { part: reach('diode', 'd1', 'h20', 'h16') }) },
      say: 'The motor still spins, but the spike is back. It could damage the MOSFET. Look at hole **i20** with the oscilloscope, find out why, and put it right.',
      checks: [
        wait(1.5), see(turns, 'The motor does not spin any more.'),
        see({ all: [{ joined: ['d1:K', 'motor1:+'] }, { joined: ['d1:A', 'motor1:-'] }] }, 'The voltage still jumps high each time the motor is switched off.'),
      ],
      hints: hints(
        { say: 'Something should catch the spike. Look at the diode.', point: at('Look here', { part: 'd1' }) },
        { say: 'Each end of the diode must reach one side of the motor. Follow the end with the stripe. Is anything else in its column?', point: at('The red wire ends here', { ref: h('j15') }) },
        { say: 'The stripe end is in column **16**, but the red wire is in column **15**. Move that end to hole **h15**.', point: at('It belongs here', { ref: h('h15') }) },
      ),
      pass: 'Fixed. A motor can seem to work without its diode, until one day the MOSFET breaks.',
      answer: { project: done },
    },
    {
      kind: 'change',
      edits: [
        {
          say: 'Slow it down, so you can see each push. Change both `30` to `500`, then click **Run**.',
          point: at('Change this wait, and the one below', { line: 'delay' }),
          checks: [
            wait(0.35), see(on, 'The motor was already off again. Did you change the first wait?'), wait(0.4), see(off, 'The motor was on again too early. Did you change the second wait?'),
            wait(0.5), see(on, 'The motor did not get its second push after one second.'),
          ],
          pass: 'Now you can hear and see every push.',
          answer: slow,
        },
        {
          say: 'New word: `for`. It counts for you. It has a start, a question, and a step. This one counts down from 3. Type it at the end of `setup`, under a new line `Serial.begin(9600);`. Then click **Run**.',
          example: 'Serial.begin(9600);\nfor (int i = 3; i > 0; i = i - 1) {\n  Serial.println(i);\n  delay(500);\n}',
          point: at('Type under this line', { line: 'pinMode' }),
          checks: [
            wait(1.3), see({ said: '^3\\s+2\\s+1' }, 'The board did not count 3, 2, 1.'), see({ said: '^0', not: true }, 'The board counted too far. The question should be i > 0.'),
            see(off, 'The motor started before the countdown was over. The countdown belongs in setup.'), wait(0.45), see(on, 'The motor did not start after the countdown.'),
          ],
          pass: 'Three, two, one, go! `for` puts the start, the question and the step in one line.',
          answer: count,
        },
      ],
    },
    {
      kind: 'challenge',
      say: 'Your turn. Give the motor **five pushes**: 500 on and 500 off each time. Then let it rest for 3 seconds more, and start again. Use `for`, so you write the push only once.',
      pieces: [
        { code: 'for (int i = 0; i < 5; i = i + 1) { }', does: 'Counts from 0 to 4, so the lines between `{` and `}` run five times.' },
        { code: 'digitalWrite(MOTOR, HIGH);', does: 'The motor gets electricity. With `LOW` it gets none.' },
        { code: 'delay(500);', does: 'Waits for half a second. 3000 is three seconds.' },
      ],
      checks: [
        wait(0.35), see(on, 'The motor was off at the start. The first push should come at once.'),
        ...[2, 3, 4, 5].flatMap(n => [wait(0.4), see(off, 'The motor stayed on between two pushes. It should be off for 500.'), wait(0.6), see(on, `Push number ${n} did not come. There should be five.`)]),
        wait(1), see(off, 'There were more than five pushes.'), wait(1), see(off, 'The rest was too short. The motor should rest for 3 seconds.'),
        wait(1.1), see(off, 'The rest was too short. The motor should rest for 3 seconds.'),
        wait(0.9), see(on, 'The five pushes did not start again after the rest.'),
      ],
      hints: hints(
        { say: 'Your four lines already make one push. They only have to happen five times.', point: at('One push', { line: 'MOTOR, HIGH' }) },
        { say: 'Look at your countdown. How would you change the start, the question and the step to count from 0 up to 5?', point: at('Look at this line', { line: 'i = 3' }) },
        { say: 'In `loop`, put the four lines inside `for (int i = 0; i < 5; i = i + 1) { }`. After its last `}`, write `delay(3000);`.', point: at('Start here', { line: 'void loop' }) },
      ),
      pass: 'You did it! Five strong pushes, and no dangerous spikes.',
      answer: { code: bursts },
    },
  ],
}
