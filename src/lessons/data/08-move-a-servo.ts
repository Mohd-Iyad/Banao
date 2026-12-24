import type { Lesson } from '../types'
import type { Pt } from '../../model/types'
import { add, at, h, hints, plug, project, see, set, stand, swap, u, vary, wait, withTasks } from './helpers'

const CODE = `#include <Servo.h>

const int KNOB = A0;
Servo arm;

void setup() {
  arm.attach(9);
  Serial.begin(9600);
}

void loop() {
  int value = analogRead(KNOB);
  int angle = map(value, 0, 1023, 0, 180);
  arm.write(angle);
  Serial.println(angle);
  delay(20);
}
`
const signal = (x: number): Pt[] => [[x, -1], [31.8, -1], [31.8, 39]]
const start = project('Move a servo', CODE, [
  plug('potentiometer', 'pot1', ['g8', 'g6', 'g4']), stand('servo', 'servo1', [35, 33]),
], [[u('5V'), h('tp14')], [u('GND.1'), h('tn15')], [h('tp4'), h('j4')], [h('tn7'), h('j8')], [u('A0'), h('j6')]])
const tasks = [
  add("Give the servo a way back to GND. Connect the long **-** row to the servo's **brown** wire. The row is already joined to GND.", h('tn24'), 'servo1:GND'),
  add("Give the servo electricity. Connect the long **+** row to the servo's **red** wire. The row is already joined to 5V.", h('tp25'), 'servo1:V+'),
  add("Connect **pin 9** to the servo's **orange** wire. This wire tells it where to turn.", u('9'), 'servo1:SIG', 'Click pin 9 here'),
]
const done = withTasks(start, tasks, { 0: [[33.6, 31], [33.6, 37]], 1: [[32.7, 30], [32.7, 38]], 2: signal(15.4) })
const wrongPin = vary(done, { wire: ['w8', u('8'), 'servo1:SIG'] })
wrongPin.wires[7].bends = signal(16.4)

const quarter = swap(CODE, '1023, 0, 180)', '1023, 0, 90)')
const waits = swap(quarter, '  Serial.begin(9600);', `  Serial.begin(9600);
  Serial.println("Turn the knob left");
  while (analogRead(KNOB) > 100) {
    delay(10);
  }
  Serial.println("Go");`)
const counts = swap(waits, '  Serial.println("Go");', `  int count = 0;
  while (count < 5) {
    count = count + 1;
    Serial.println(count);
    delay(300);
  }
  Serial.println("Go");`)
const sweep = `#include <Servo.h>

Servo arm;

void setup() {
  arm.attach(9);
}

void loop() {
  int angle = 0;
  while (angle < 180) {
    arm.write(angle);
    angle = angle + 1;
    delay(20);
  }
  while (angle > 0) {
    arm.write(angle);
    angle = angle - 1;
    delay(20);
  }
}
`
const angle = (from: number, to: number) => ({ part: 'servo1', key: 'angle', above: from, below: to })

export const moveAServo: Lesson = {
  id: 'move-a-servo', kind: 'lesson', n: 8, title: 'Move a servo', about: 'Turn a motor arm with a knob', shows: ['servo', 'potentiometer'],
  teaches: ['Servo', 'attach', 'write', 'map', 'while'],
  start,
  steps: [
    {
      kind: 'predict',
      ask: 'A **servo** is a motor with an arm. It does not spin round and round. It turns to the exact place you ask for. Where could you use one?',
      choices: ['To open and close a small gate', 'To spin a fan', 'To make light'], answer: 0,
      why: 'A gate has to stop at the right place. A servo is good at that. Robots use them for arms and legs.',
      look: [at('Servo', { part: 'servo1' }), at('Knob', { part: 'pot1' })],
    },
    { kind: 'build', intro: 'The servo has three wires, and you connect all of them. The knob is ready.', tasks },
    {
      kind: 'run',
      say: 'Click **Run**.', then: 'Turn the knob all the way right, and watch the arm.',
      until: { all: [{ control: 'pot1.turn', above: 0.9 }, { part: 'servo1', key: 'angle', above: 150 }] },
      point: at('Turn the knob right', { part: 'pot1' }),
      pass: 'The arm follows your hand.',
    },
    {
      kind: 'measure',
      say: 'We measure turning in **degrees**. A square corner is 90 degrees. Turn the knob until the Serial monitor says **90**.',
      until: { all: [angle(85, 95), { said: '^(8[6-9]|9[0-4])\\s*$' }] },
      point: at('Turn it until you see 90', { part: 'pot1' }), also: { el: 'serial' },
      pass: 'The knob is halfway, so the arm is halfway: 90 of 180 degrees.',
    },
    {
      kind: 'read',
      parts: [
        { at: { line: 'Servo.h', to: 'Servo arm' }, label: 'Borrows code', say: ['`Servo` is a library, like the one for the air sensor.', '`Servo arm;` makes a servo and calls it `arm`.'] },
        { at: { line: 'arm.attach' }, label: 'Names the pin', say: ['`arm.attach(9)` says that the servo listens to pin 9. It is in setup, so it happens once.'] },
        { at: { line: 'int angle' }, label: 'Changes the scale', say: ['The knob gives 0 to 1023. The servo needs 0 to 180.', '`map` turns one scale into the other. The first two numbers are the old scale. The last two are the new one.'] },
        { at: { line: 'arm.write' }, label: 'Turns the arm', say: ['`arm.write(angle)` sends the arm to that angle.'] },
        { at: { line: 'delay' }, label: 'Gives it time', say: ['A real arm needs time to move. So we wait a little before we ask again.'] },
      ],
      quiz: {
        ask: 'The knob gives 0. What does `map(value, 0, 1023, 0, 180)` give?', choices: ['0', '90', '1023'], answer: 0,
        right: 'Yes! The start of one scale becomes the start of the other.', wrong: 'Not quite. 0 is the start of the old scale. What is the start of the new one?',
        point: at('Look at the numbers here', { line: 'int angle' }),
      },
    },
    {
      kind: 'fix',
      broken: { project: wrongPin },
      say: 'We changed one thing. The numbers change when you turn the knob, but the arm does not move. Find out why, and put it right.',
      checks: [
        set({ 'pot1.turn': 0 }), wait(2), see(angle(-1, 20), 'The arm did not go to the start when the knob was all the way left.'),
        set({ 'pot1.turn': 1 }), wait(2), see(angle(160, 181), 'The arm did not go to the end when the knob was all the way right.'),
        set({ 'pot1.turn': 0.5 }), wait(2), see(angle(75, 105), 'The arm did not stop in the middle when the knob was halfway.'),
      ],
      hints: hints(
        { say: 'The numbers are right, so the knob is fine. Look at the wire that talks to the servo.', point: at('The signal pin', { ref: 'servo1:SIG' }) },
        { say: 'Which pin does the code name for the servo? Follow the wire to the board and compare.', point: at('Look at this line', { line: 'arm.attach' }) },
        { say: 'The wire is on pin **8**, but the code sends the angle to pin **9**. Move the wire, or change the number in the code.', point: at('This end of the wire', { ref: u('8') }) },
      ),
      pass: 'Fixed. A wire and its line of code must name the same pin.',
      answer: { project: done },
    },
    {
      kind: 'change',
      edits: [
        {
          say: 'Make a gate that opens only to a square corner. In the `map` line, change `180` to `90`. Then click **Run**.',
          point: at('Change the last number', { line: 'int angle' }),
          checks: [
            set({ 'pot1.turn': 1 }), wait(2), see({ part: 'servo1', key: 'angle', below: 170 }, 'The arm still turns all the way to 180 degrees.'),
            see(angle(80, 100), 'With the knob all the way right, the arm did not stop near 90 degrees.'),
            set({ 'pot1.turn': 0 }), wait(2), see(angle(-1, 10), 'The arm did not go back to 0 when the knob was all the way left.'),
          ],
          pass: 'The same knob now moves the arm half as far.',
          answer: quarter,
        },
        {
          say: 'New word: `while`. It repeats the lines in `{ }` **as long as** the answer is yes. You can use it to wait. Type these lines in setup, under `Serial.begin(9600);`. Then click **Run**.',
          example: 'Serial.println("Turn the knob left");\nwhile (analogRead(KNOB) > 100) {\n  delay(10);\n}\nSerial.println("Go");',
          point: at('Type under this line', { line: 'Serial.begin' }),
          checks: [
            set({ 'pot1.turn': 0.8 }), wait(1.5), see({ said: '[Tt]urn' }, 'The board did not ask you to turn the knob.'),
            see({ said: '[Gg]o', not: true }, 'The board did not wait. It said Go before the knob was turned left.'),
            set({ 'pot1.turn': 0 }), wait(1), see({ said: '[Gg]o' }, 'The knob was turned left, but the board did not say Go.'),
            set({ 'pot1.turn': 1 }), wait(2), see({ part: 'servo1', key: 'angle', above: 60 }, 'After Go, the arm did not follow the knob.'),
          ],
          pass: 'The board waits at `while` until you turn the knob left. Only then does it go on.',
          answer: waits,
        },
        {
          say: 'A box can **count**. `count = count + 1` takes the number, adds 1, and puts it back. With `while`, the board can count to five. Type this above the line with `"Go"`, then click **Run**.',
          example: 'int count = 0;\nwhile (count < 5) {\n  count = count + 1;\n  Serial.println(count);\n  delay(300);\n}',
          point: at('Type above this line', { line: 'Go' }),
          checks: [
            set({ 'pot1.turn': 0 }), wait(4), see({ said: '^1\\s+2\\s+3' }, 'The board did not count 1, 2, 3.'),
            see({ said: '^4\\s+5\\s+Go' }, 'The board should stop counting at 5 and then say Go.'),
          ],
          pass: 'It counts to five and goes on. When `count` is 5, the answer is no, so `while` stops.',
          answer: counts,
        },
      ],
    },
    {
      kind: 'challenge',
      say: 'Your turn. Make the arm move **by itself**, slowly, like a fan that looks around. It goes from 0 to 180, one degree at a time, and waits `20` after each. Then it comes back the same way, again and again.',
      pieces: [
        { code: 'int angle = 0;', does: 'A box for the angle. It starts at 0.' },
        { code: 'while (angle < 180) { }', does: 'Does the lines between `{` and `}` again and again, as long as the angle is less than 180. You can also ask `angle > 0`.' },
        { code: 'arm.write(angle);', does: 'Turns the arm to that angle.' },
        { code: 'angle = angle + 1;', does: 'One degree more. With `-` it is one degree less.' },
        { code: 'delay(20);', does: 'Waits a little, so the arm moves slowly.' },
      ],
      where: 'Everything goes inside `loop`, between its `{` and `}`. Take out the old lines there first.',
      checks: [
        set({ 'pot1.turn': 0 }), wait(1), see({ part: 'servo1', key: 'angle', above: 15 }, 'The arm had not started to move after one second.'),
        see({ part: 'servo1', key: 'angle', below: 110 }, 'The arm jumped. It should move one degree at a time.'),
        wait(2.5), see({ part: 'servo1', key: 'angle', above: 125 }, 'The arm did not get to the far side in time. It should turn all the way to 180.'),
        wait(0.7), see({ part: 'servo1', key: 'angle', above: 90 }, 'The arm did not come back slowly from 180.'),
        wait(1.2), see(angle(35, 145), 'The arm did not come back slowly from 180.'),
        wait(1.8), see({ part: 'servo1', key: 'angle', below: 60 }, 'The arm did not come all the way back to 0.'),
        wait(3.5), see({ part: 'servo1', key: 'angle', above: 110 }, 'The arm moved once and then stopped. It should start again.'),
      ],
      hints: hints(
        { say: 'You made the board count to 5. An angle is a number that can count too.', point: at('You count here', { line: 'count = count' }) },
        { say: 'Look at the numbers: how do they get bigger, and how could they get smaller again? You need two while loops.', point: at('This one counts up', { line: 'count < 5' }) },
        { say: 'In `loop`, use `while (angle < 180)` with `angle = angle + 1`. Then use `while (angle > 0)` with `angle = angle - 1`. Write the angle and wait 20 in both.', point: at('Change the lines in loop', { line: 'int angle' }) },
      ),
      pass: 'You did it! The arm looks around by itself. You wrote a real robot movement.',
      answer: { code: sweep },
    },
  ],
}
