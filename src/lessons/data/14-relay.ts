import type { Expect, Lesson } from '../types'
import type { Pt } from '../../model/types'
import { add, at, h, hints, project, reach, see, stand, swap, u, vary, wait, withTasks } from './helpers'

const CODE = `const int RELAY = 7;

void setup() {
  pinMode(RELAY, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  digitalWrite(RELAY, HIGH);
  Serial.println("Click: on");
  delay(3000);
  digitalWrite(RELAY, LOW);
  Serial.println("Click: off");
  delay(5000);
}
`
const NO: Pt[] = [[55, 6], [55, 1.5], [32, 1.5], [32, 26.5], [26, 26.5]], IN: Pt[] = [[18, -1], [28.5, -1], [28.5, 9]], PLUS: Pt[] = [[52, 15.5], [54, 15.5], [54, 8]]
const start = project('A relay', CODE, [
  stand('relay', 'relay1', [33, 3]), stand('battery9v', 'bat1', [48, 16]), { ...stand('motor', 'motor1', [46, 52]), rot: 180 }, reach('diode', 'd1', 'h23', 'h27'),
], [
  [u('5V'), 'relay1:VCC', undefined, [[15, 22], [29.4, 22], [29.4, 7]]], [u('GND.1'), 'relay1:GND', undefined, [[16, 22.9], [30.3, 22.9], [30.3, 8]]],
  ['bat1:-', h('j23'), 'black', [[55, 14.8], [33, 14.8], [33, 25.5], [22, 25.5]]],
  [h('f27'), 'motor1:+', 'red', [[26, 39.2], [32, 39.2], [32, 36.5], [42, 36.5]]], [h('f23'), 'motor1:-', 'black', [[22, 40], [33, 40], [33, 37.5], [38, 37.5]]],
])
const tasks = [
  add('Connect **pin 7** to **IN** on the relay. This wire tells the relay when to click.', u('7'), 'relay1:IN', 'Click pin 7 here'),
  add('Connect the **+** of the battery to **COM** on the relay.', 'bat1:+', 'relay1:COM'),
  add('Connect **NO** on the relay to the **+ wire of the motor**, next to the stripe of the diode.', 'relay1:NO', h('j27')),
]
const done = withTasks(start, tasks, { 0: IN, 1: PLUS, 2: NO })
const always = vary(done, { wire: ['w8', 'relay1:NC', h('j27')] })
always.wires[7].bends = [[56, 10], [56, 0.6], [32, 0.6], [32, 26.5], [26, 26.5]]

const shorter = swap(swap(CODE, 'delay(3000)', 'delay(1000)'), 'delay(5000)', 'delay(6000)')
const asks = swap(shorter, '  delay(1000);', '  Serial.println(digitalRead(RELAY));\n  delay(1000);')
const pump = `const int RELAY = 7;

void setup() {
  pinMode(RELAY, OUTPUT);
  for (int i = 0; i < 3; i = i + 1) {
    digitalWrite(RELAY, HIGH);
    delay(1000);
    digitalWrite(RELAY, LOW);
    delay(2000);
  }
}

void loop() {
}
`
const on: Expect = { part: 'relay1', key: 'on', is: true }, off: Expect = { part: 'relay1', key: 'on', is: false }
const spins: Expect = { part: 'motor1', key: 'rpm', above: 5000 }, slows: Expect = { part: 'motor1', key: 'rpm', below: 3000 }

export const relayLesson: Lesson = {
  id: 'relay', kind: 'lesson', n: 14, title: 'A relay', about: 'Click a separate circuit on and off', shows: ['relay', 'motor'],
  teaches: [],
  start,
  steps: [
    {
      kind: 'predict',
      ask: 'A **relay** is a switch with a magnet inside. The board turns on the magnet, and the magnet pulls the switch. Do the board and the motor touch each other electrically?',
      choices: ['No, only the magnet joins them', 'Yes, all wires are joined'], answer: 0,
      why: 'The two sides are fully apart. That is why a small board can safely switch a very different circuit.',
      look: [at('Relay', { part: 'relay1' }), at('Motor', { part: 'motor1' })],
    },
    { kind: 'build', intro: 'The left side of the relay belongs to the board. The right side is the switch. **COM** is joined to **NC** at rest, and to **NO** when the magnet pulls.', tasks },
    {
      kind: 'run',
      say: 'Click **Run**.', then: 'Watch the relay and the motor.',
      until: { all: [on, spins] },
      point: at('Watch the relay', { part: 'relay1' }),
      pass: 'Click! The relay closed the circuit, and the motor started.',
    },
    {
      kind: 'measure',
      say: 'Look at the voltage at pin 7, and compare it with the motor. When does the motor get its 9 V?',
      until: { all: [{ ref: u('7'), above: 4 }, on] },
      point: at('This is pin 7', { ref: u('7') }), also: { el: 'volts' },
      pass: 'When pin 7 is at about 5 V, the relay is on and the motor gets 9 V from the battery.',
    },
    {
      kind: 'read',
      parts: [
        { at: { line: 'RELAY, HIGH', to: 'Click: on' }, label: 'Pulls the switch', say: ['`HIGH` turns on the magnet. COM and NO are now joined.', 'NO is short for **normally open**: open while the relay rests.'] },
        { at: { line: 'RELAY, LOW', to: 'Click: off' }, label: 'Lets it go', say: ['`LOW` turns off the magnet. A spring pulls the switch back, and the motor stops.'] },
        { at: { line: 'delay' }, label: 'Takes its time', say: ['A relay has moving parts, so it is slow and it wears out. Never use it with `analogWrite`. For speed, use a MOSFET.'] },
      ],
      quiz: {
        ask: 'You want to change the speed of a motor. What do you use?', choices: ['A relay', 'A MOSFET'], answer: 1,
        right: 'Yes! A MOSFET can switch hundreds of times each second.', wrong: 'Not quite. A relay has moving parts, so it is too slow for that.',
        point: at('A relay needs long waits', { line: 'delay' }),
      },
    },
    {
      kind: 'fix',
      broken: { project: always },
      say: 'We moved one wire. Now the motor runs when it should rest, and rests when it should run. Find out why, and put it right.',
      checks: [
        wait(2.5), see(spins, 'The relay was on, but the motor did not run.'),
        wait(4.5), see(slows, 'The relay was off, but the motor was still running.'),
        wait(3), see(spins, 'The motor did not start again.'),
      ],
      hints: hints(
        { say: 'The code is the same as before. Look at the right side of the relay, where the switch is.', point: at('Look here', { part: 'relay1' }) },
        { say: 'Which pin is joined to COM while the relay rests? Follow the wire that goes to the motor.', point: at('This is COM', { ref: 'relay1:COM' }) },
        { say: 'The wire is on **NC**, which is joined to COM at rest. Move it to **NO**.', point: at('It belongs here', { ref: 'relay1:NO' }) },
      ),
      pass: 'Fixed. NC is useful too: for a lamp that must be on when everything else fails.',
      answer: { project: done },
    },
    {
      kind: 'change',
      edits: [
        {
          say: 'Let the motor run for only 1 second, and rest for 6 seconds. Change both `delay` lines, then click **Run**.',
          point: at('Change this wait, and the one below', { line: 'delay' }),
          checks: [
            wait(0.6), see(on, 'The relay did not switch on at the start.'), wait(0.8), see(off, 'The relay was still on after 1 second.'),
            wait(4.8), see(off, 'The relay came on again before the 6 seconds were over.'), wait(1.2), see(on, 'The relay did not come on again.'),
          ],
          pass: 'Short work, long rest.',
          answer: shorter,
        },
        {
          say: 'The board can ask its **own** pin what it is doing. Type this under `Serial.println("Click: on");`, then click **Run**.',
          example: 'Serial.println(digitalRead(RELAY));',
          point: at('Type under this line', { line: 'Click: on' }),
          checks: [wait(0.8), see({ said: '^1\\s*$' }, 'The board did not print 1 while the relay was on.'), see(on, 'The relay does not switch on any more.')],
          pass: 'The board says 1: my pin is HIGH now. That helps when you look for mistakes.',
          answer: asks,
        },
      ],
    },
    {
      kind: 'challenge',
      say: 'Your turn. A small pump gives water to a plant. It runs for **1 second** and rests for **2 seconds**, so the water can sink in. It does this **three times**. Then it must stay off, or the plant will drown.',
      pieces: [
        { code: 'for (int i = 0; i < 3; i = i + 1) { }', does: 'Counts from 0 to 2, so the lines between `{` and `}` run three times.' },
        { code: 'digitalWrite(RELAY, HIGH);', does: 'The pump runs. With `LOW` it stops.' },
        { code: 'delay(1000);', does: 'Waits for 1 second. 2000 is two seconds.' },
      ],
      where: 'At the end of `setup`, before its last `}`. There it happens only once. Leave `loop` empty.',
      checks: [
        wait(0.5), see(spins, 'The pump did not run in the first second.'), wait(1), see(off, 'The pump was still on after 1 second.'), wait(1.2), see(off, 'The rest was too short. It should be 2 seconds.'),
        wait(0.8), see(on, 'The pump did not run a second time.'), wait(1), see(off, 'The second time, the pump ran for too long.'),
        wait(2), see(on, 'The pump did not run a third time.'), wait(1), see(off, 'The third time, the pump ran for too long.'),
        wait(2), see(off, 'The pump ran more than three times. The plant got too much water.'), wait(3), see(off, 'The pump ran more than three times. The plant got too much water.'),
      ],
      hints: hints(
        { say: 'Something has to happen three times, and then never again. Which part of the code runs only once?', point: at('This part runs once', { line: 'void setup' }) },
        { say: 'You know a word that counts for you. Put one watering inside it.', point: at('One watering starts here', { line: 'RELAY, HIGH' }) },
        { say: 'At the end of `setup`, write `for (int i = 0; i < 3; i = i + 1) { }` with one watering inside. Leave `loop` empty.', point: at('Under this line', { line: 'Serial.begin' }) },
      ),
      pass: 'You did it! The plant is happy, and you finished the motor lessons.',
      answer: { code: pump },
    },
  ],
}
