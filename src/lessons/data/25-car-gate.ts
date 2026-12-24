import type { Pt } from '../../model/types'
import type { Expect, Lesson } from '../types'
import { add, at, dark, h, hints, led, lit, plug, project, resistor, see, set, stand, swap, u, vary, wait, withTasks } from './helpers'

const GOOD = `#include <Servo.h>

const int TRIG = 7;
const int ECHO = 6;
const int LED = 13;
Servo gate;

void setup() {
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
  pinMode(LED, OUTPUT);
  gate.attach(9);
  Serial.begin(9600);
}

void loop() {
  digitalWrite(TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  long echo = pulseIn(ECHO, HIGH);
  int distance = echo / 58;
  Serial.println(distance);
  if (distance > 0 && distance < 20) {
    digitalWrite(LED, HIGH);
    gate.write(90);
  } else {
    digitalWrite(LED, LOW);
    gate.write(0);
  }
  delay(200);
}
`
/** The code fault: the gate never closes */
const CODE = swap(GOOD, 'gate.write(0)', 'gate.write(90)')
const signal: Pt[] = [[15.4, -1], [31.8, -1], [31.8, 39]]
/** The wiring fault: the red wire of the sensor (w1) comes from the - row */
const start = project('Car gate', CODE, [
  plug('hcsr04', 'sonar1', ['c11', 'c10', 'c9', 'c8']), resistor('r1', 'h15', 'h20'), led('led1', 'g20', 'g19', 'green'), stand('servo', 'servo1', [35, 33]),
], [
  [h('tn12'), h('e11'), 'red'], [h('tn8'), h('e8'), 'black'], [u('7'), h('e10')], [u('6'), h('e9')], [u('13'), h('j15')], [h('tn18'), h('j19'), 'black'],
  [h('tn24'), 'servo1:GND', 'black', [[33.6, 31], [33.6, 37]]], [h('tp25'), 'servo1:V+', 'red', [[32.7, 30], [32.7, 38]]], [u('9'), 'servo1:SIG', 'yellow', signal],
])
const tasks = [
  add('Plug the red wire in again: **5V** on the board to the long **+** row. It feeds every part.', u('5V'), h('tp14'), 'Click 5V here'),
  add('Plug the black wire in again: **GND** on the board to the long **-** row. It is the way back for every part.', u('GND.1'), h('tn15'), 'Click GND here'),
]
const repaired = vary(withTasks(start, tasks), { wire: ['w1', h('tp12'), h('e11')] })

const open: Expect = { part: 'servo1', key: 'angle', above: 70 }, shut: Expect = { part: 'servo1', key: 'angle', below: 20 }
const early = swap(GOOD, 'distance < 20', 'distance < 40')
const polite = swap(early, '    gate.write(90);', '    gate.write(90);\n    delay(2000);')
const honest = swap(polite, '  Serial.println(distance);', '  if (distance > 400) {\n    Serial.println("Nothing there");\n  } else {\n    Serial.println(distance);\n  }')

export const carGate: Lesson = {
  id: 'car-gate', kind: 'lesson', n: 25, title: 'Detective: the car gate', about: 'This one has more than one secret', shows: ['hcsr04', 'servo'],
  teaches: [],
  start,
  steps: [
    {
      kind: 'predict',
      ask: 'This gate should open when a car is near, and close when the car is gone. A green LED shows that it is open. But it does not work. You find a fault and repair it. What do you do then?',
      choices: ['Test everything again', 'Nothing, the work is done', 'Change a few more things to be safe'], answer: 0,
      why: 'One fault can hide another one. So a detective tests again after every repair. Let us look at the gate.',
      look: [at('Distance sensor', { part: 'sonar1' }), at('Gate', { part: 'servo1' }), at('Green LED', { part: 'led1' })],
    },
    { kind: 'build', intro: '**Step 1: power.** Two wires were pulled out to carry the project. Bring the power back.', tasks },
    {
      kind: 'run',
      say: '**Step 2: look.** Click **Run**.', then: 'A car comes: in **Sensors and controls**, slide the **Distance** to about 10 cm. Look at the LED, the gate and the numbers in the Serial monitor. Which of them are right?',
      until: { all: [{ control: 'sonar1.cm', above: 1, below: 20 }, { said: '\\d+\\s+\\d+\\s+\\d+' }] },
      point: at('Slide this to 10 cm', { el: 'control:sonar1.cm' }),
      pass: 'The gate is open. But the LED does not stay on, and the numbers are not 10. Remember these symptoms.',
    },
    {
      kind: 'measure',
      say: '**Step 3: measure.** Send the car far away: slide the **Distance** above 200 cm. Read the numbers in the Serial monitor again, and the voltage of the long **+** row.',
      until: { all: [{ control: 'sonar1.cm', above: 200 }, { ref: h('tp14'), above: 4.5 }] },
      point: at('Slide this above 200 cm', { el: 'control:sonar1.cm' }), also: { el: 'volts' },
      pass: 'The + row has 5 V, so the board gives power. But the numbers do not follow the car. They make no sense, near or far.',
    },
    {
      kind: 'read',
      parts: [
        { at: { line: 'TRIG =', to: 'LED =' }, label: 'Which pin is which', say: ['**Step 4: compare the code with the wires.** Find these three pins on the board. Follow each wire to its end.', 'The gate is on pin 9. You see that number in `setup`.'] },
        { at: { line: 'TRIG, HIGH', to: 'Serial.println(distance)' }, label: 'Asks the sensor', say: ['The sensor shouts, and the board waits for the echo. You know this from lesson 7.', 'If the numbers make no sense, the sensor is not doing its job, or its wires are not right.'] },
        { at: { line: 'distance > 0', to: 'gate.write' }, label: 'A car is near', say: ['This happens between 1 and 19 cm. The LED goes on, and the gate turns to 90 degrees. That is open.'] },
        { at: { line: '} else {', to: 'delay(200)' }, label: 'No car is near', say: ['This happens in all other cases, also when the number makes no sense. What should the LED and the gate do then?'] },
      ],
      quiz: {
        ask: 'The numbers make no sense, near and far. The code needs them for everything else. Where do you search first?', choices: ['At the gate', 'At the distance sensor and its wires', 'At the LED'], answer: 1,
        right: 'Yes! Start at the beginning of the chain. The rest cannot work without a good number.', wrong: 'Not quite. The LED and the gate wait for the number. Who makes the number?',
        point: at('The number comes from here', { line: 'pulseIn' }),
      },
    },
    {
      kind: 'fix', unseen: true, broken: {},
      say: '**Step 5: repair.** With a car at 10 cm, the LED is on and the gate is open. Without a car, the LED is off and the gate is closed. Change **one** thing, click **Run** and test both. Then ask yourself: is everything right now?',
      checks: [
        set({ 'sonar1.cm': 10 }), wait(2.6), see(lit('led1'), 'A car stood at 10 cm, but the LED stayed off. The numbers in the Serial monitor should be about 10.'), see(open, 'A car stood at 10 cm, but the gate did not open.'),
        set({ 'sonar1.cm': 200 }), wait(2.6), see(dark('led1'), 'The car was gone, but the LED was still on.'), see(shut, 'The LED is right now. But the car was gone, and the gate was still open.'),
        set({ 'sonar1.cm': 10 }), wait(2), see(open, 'A second car came, but the gate did not open.'),
      ],
      hints: hints(
        { say: 'Start with the sensor. Open **Instruments** and choose **Meter**. Put the red tip on hole **d11**, at the leg called VCC, and the black tip on GND. A sensor needs 5 V there.', point: at('VCC is here', { ref: h('d11') }) },
        { say: 'The sensor gets 0 V. Its red wire starts in the **-** row. Move that end from **tn12** to **tp12**, in the **+** row. Test again. Now the LED is right. Is the gate right too?', point: at('Move this end', { ref: h('tn12') }) },
        { say: 'The gate opens, but it never closes. Read both parts of the question: both turn the gate to 90. In the `else` part, change `90` to `0`.', point: at('Look in the else part', { line: '} else {', to: 'gate.write' }) },
      ),
      pass: 'You found both: a wire in the wrong row, and a wrong angle in the code. The first fault was hiding the second one.',
      answer: { project: repaired, code: GOOD },
    },
    {
      kind: 'change',
      edits: [
        {
          say: 'Notice cars earlier. Change `20` to `40` in the question, then click **Run**.',
          point: at('Change the number here', { line: 'distance < 20' }),
          checks: [
            set({ 'sonar1.cm': 30 }), wait(1.6), see(open, 'A car stood at 30 cm, but the gate did not open.'),
            set({ 'sonar1.cm': 60 }), wait(1.6), see(shut, 'The gate was open, but the car was still 60 cm away.'),
          ],
          pass: 'Now the driver does not have to wait.',
          answer: early,
        },
        {
          say: 'A long car needs time. Keep the gate open for 2 seconds more. Type this under `gate.write(90);`, then click **Run**.',
          example: 'delay(2000);',
          point: at('Type under this line', { line: 'gate.write(90)' }),
          checks: [
            set({ 'sonar1.cm': 30 }), wait(0.8), see(open, 'A car came, but the gate did not open.'),
            set({ 'sonar1.cm': 100 }), wait(0.8), see(open, 'The gate closed as soon as the car moved on. It should wait 2 seconds.'),
            wait(3), see(shut, 'The car was gone for a long time, but the gate was still open.'),
          ],
          pass: 'The gate gives every car time to drive through.',
          answer: polite,
        },
      ],
    },
    {
      kind: 'challenge',
      say: 'Your turn. This sensor can see as far as 400 cm. If nothing is in front of it, the number is bigger, and it tells you nothing. Then print **Nothing there** in place of the number. In all other cases, print the number as before. To test it, slide the **Distance** all the way to **Nothing there**.',
      pieces: [
        { code: 'if (distance > 400) { }', does: 'Asks: is the number too big for this sensor? What stands between `{` and `}` happens only then.' },
        { code: 'Serial.println("Nothing there");', does: 'Prints these words in the Serial monitor.' },
        { code: 'else { }', does: 'What stands in here happens in all other cases.' },
      ],
      checks: [
        set({ 'sonar1.cm': 0 }), wait(1), set({}), wait(1.5), see({ said: '[Nn]othing there' }, 'Nothing was in front of the sensor, but the board did not print Nothing there.'), see({ said: '^\\d', not: true }, 'Nothing was in front of the sensor, but the board still printed a number.'), see(shut, 'Nothing was in front of the sensor, but the gate was open.'),
        set({ 'sonar1.cm': 100 }), wait(1.6), set({}), wait(1), see({ said: '[Nn]othing there', not: true }, 'A car was 100 cm away, but the board printed Nothing there.'), see({ said: '^\\d' }, 'A car was 100 cm away, but the board did not print the number.'), see(shut, 'No car was near, but the gate was open.'),
        set({ 'sonar1.cm': 30 }), wait(1), see(open, 'A car came, but the gate did not open.'),
      ],
      hints: hints(
        { say: 'You need a question with `>`. Ask it before the board prints the number.', point: at('This line prints the number', { line: 'Serial.println(distance)' }) },
        { say: 'Now there are two cases. In one the board prints words, and in the other it prints the number. That is a job for `else`.', point: at('This line goes into the else part', { line: 'Serial.println(distance)' }) },
        { say: 'Write `if (distance > 400) {`, then `Serial.println("Nothing there");`, then `} else {`. Under the line `Serial.println(distance);`, write `}`.', point: at('Type above and below this line', { line: 'Serial.println(distance)' }) },
      ),
      pass: 'You did it! You can find a fault, and your project now tells the next detective what it sees.',
      answer: { code: honest },
    },
  ],
}
