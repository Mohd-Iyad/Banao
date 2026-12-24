import type { Expect, Lesson } from '../types'
import { add, at, h, hints, plug, project, see, set, swap, u, wait, withTasks } from './helpers'
import { motorParts, wiring as w } from './motor'

const CODE = `const int KNOB = A0;
const int MOTOR = 9;

void setup() {
  pinMode(MOTOR, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int value = analogRead(KNOB);
  int speed = map(value, 0, 1023, 0, 255);
  analogWrite(MOTOR, speed);
  Serial.println(speed);
  delay(50);
}
`
const start = project('Choose the speed', CODE, [plug('potentiometer', 'pot1', ['g8', 'g6', 'g4']), ...motorParts],
  [w.ground, w.source, w.hold, w.stripe, w.batPlus, w.batMinus, w.motorPlus, w.motorMinus, [h('tn7'), h('j8')], [u('5V'), h('j4')]])
const tasks = [
  add("Let the board read the knob. Connect **A0** to the **middle leg** of the knob.", u('A0'), h('j6'), 'Click A0 here'),
  add('Let the board work the motor. Connect **pin 9** to the resistor in front of the **MOSFET**.', u('9'), h('j26'), 'Click pin 9 here'),
]
const done = withTasks(start, tasks)

const gentle = swap(CODE, '1023, 0, 255)', '1023, 0, 150)')
const limits = swap(gentle, '  analogWrite(MOTOR, speed);', '  speed = constrain(speed, 40, 100);\n  analogWrite(MOTOR, speed);')
const cut = `const int KNOB = A0;
const int MOTOR = 9;

void setup() {
  pinMode(MOTOR, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int value = analogRead(KNOB);
  int speed = 0;
  if (value > 256) {
    speed = map(value, 256, 1023, 100, 255);
  }
  analogWrite(MOTOR, speed);
  Serial.println(speed);
  delay(50);
}
`
const rpm = (above: number, below = 1e6): Expect => ({ part: 'motor1', key: 'rpm', above, below }), still: Expect = { part: 'motor1', key: 'rpm', below: 300 }
/** Average volts on the gate: 5 V times the share of time it is on */
const gate = (above: number, below: number): Expect => ({ ref: 'fet1:G', above, below })

export const motorSpeed: Lesson = {
  id: 'motor-speed', kind: 'lesson', n: 13, title: 'Choose the speed', about: 'Turn a knob to make a motor faster', shows: ['potentiometer', 'motor'],
  teaches: ['constrain'],
  start,
  steps: [
    {
      kind: 'predict',
      ask: 'A MOSFET is only on or off. How can the board still make the motor run at **half** speed?',
      choices: ['Switch it on and off very fast', 'Use half a battery', 'It is not possible'], answer: 0,
      why: 'On and off, hundreds of times each second. Half of the time on means about half the power. This trick is called **PWM**.',
      look: [at('Knob', { part: 'pot1' }), at('Motor', { part: 'motor1' })],
    },
    { kind: 'build', intro: 'The motor circuit is the same as before, and now it gets a knob. Two signal wires are missing.', tasks },
    {
      kind: 'run',
      say: 'Click **Run**.', then: 'Turn the knob slowly to the right, and watch the motor.',
      until: { all: [{ control: 'pot1.turn', above: 0.8 }, rpm(5000)] },
      point: at('Turn the knob right', { part: 'pot1' }),
      pass: 'The motor follows the knob, like the pedal of a car.',
    },
    {
      kind: 'measure',
      say: 'Turn the knob until the voltage at pin 9 says about **2.5 V**. The meter shows the average.',
      until: { ref: u('9'), above: 2.3, below: 2.7 },
      point: at('Turn it to 2.5 V', { part: 'pot1' }), also: { el: 'volts' },
      pass: 'The pin is never really at 2.5 V. It is at 5 V half of the time, and at 0 V the other half.',
    },
    {
      kind: 'read',
      parts: [
        { at: { line: 'int value' }, label: 'Reads the knob', say: ['You know this one. It gives a number from 0 to 1023.'] },
        { at: { line: 'int speed' }, label: 'Changes the scale', say: ['`analogWrite` needs 0 to 255. `map` turns the scale of the knob into the scale of the motor.'] },
        { at: { line: 'MOTOR, speed' }, label: 'Sets the speed', say: ['`analogWrite` switches the pin about 490 times each second. The number says how much of the time it is on.', '`255` is always on. `128` is half of the time.'] },
      ],
      quiz: {
        ask: 'The knob is halfway. About which number goes to the motor?', choices: ['512', '128', '255'], answer: 1,
        right: 'Yes! Halfway on the scale from 0 to 255 is about 128.', wrong: 'Not quite. Find halfway on the new scale, from 0 to 255.',
        point: at('The new scale is here', { line: 'int speed' }),
      },
    },
    {
      kind: 'fix',
      broken: { project: done, code: swap(CODE, 'int speed = map(value, 0, 1023, 0, 255);', 'int speed = value;') },
      say: 'We changed one line. While you turn the knob, the motor speeds up and drops back again and again. Find out why, and put it right.',
      checks: [
        set({ 'pot1.turn': 0 }), wait(1), see(still, 'The motor was spinning when the knob was all the way left.'),
        set({ 'pot1.turn': 0.3 }), wait(1.5), see(gate(0.6, 2.4), 'With the knob at one third, the motor did not get about one third of the power.'),
        set({ 'pot1.turn': 0.55 }), wait(1.5), see(gate(2.1, 3.5), 'With the knob a little past halfway, the motor did not get about half of the power.'),
        set({ 'pot1.turn': 1 }), wait(2), see(rpm(8000), 'The motor was not at full speed when the knob was all the way right.'),
      ],
      hints: hints(
        { say: 'The wires are fine. Look at the numbers in the Serial monitor while you turn the knob.', point: at('Look at the numbers', { el: 'serial' }) },
        { say: 'The biggest number that `analogWrite` understands is 255. After that it starts from 0 again. How big does this number get?', point: at('Look at this line', { line: 'int speed' }) },
        { say: 'The scale is missing. Write `int speed = map(value, 0, 1023, 0, 255);`.', point: at('Change this line', { line: 'int speed' }) },
      ),
      pass: 'Fixed. Two parts can only work together when their numbers use the same scale.',
      answer: { code: CODE },
    },
    {
      kind: 'change',
      edits: [
        {
          say: 'Make the motor gentle. The fastest speed should be `150`, not `255`. Change the last number in the `map` line, then click **Run**.',
          point: at('Change the last number', { line: 'int speed' }),
          checks: [
            set({ 'pot1.turn': 1 }), wait(1.5), see(gate(0, 4), 'The motor still gets full power when the knob is all the way right.'), see(gate(2.5, 3.4), 'With the knob all the way right, the motor should get 150 of 255.'),
            set({ 'pot1.turn': 0 }), wait(1), see(gate(-1, 0.3), 'The motor still got power when the knob was all the way left.'),
          ],
          pass: 'A gentle motor. It never goes over 150.',
          answer: gentle,
        },
        {
          say: 'New word: `constrain`. It keeps a number between two limits. Below 40 it becomes 40, and above 100 it becomes 100. Type this above the `analogWrite` line, then click **Run**.',
          example: 'speed = constrain(speed, 40, 100);',
          point: at('Type above this line', { line: 'MOTOR, speed' }),
          checks: [
            set({ 'pot1.turn': 1 }), wait(1), see(gate(1.5, 2.3), 'With the knob all the way right, the motor should get 100 and not more.'),
            set({ 'pot1.turn': 0 }), wait(1), see(gate(0.5, 1.1), 'With the knob all the way left, the motor should still get 40.'),
            set({ 'pot1.turn': 0.45 }), wait(1), see(gate(1.1, 1.6), 'Between the limits, the motor should still follow the knob.'),
          ],
          pass: 'Now the motor never stops and never rushes.',
          answer: limits,
        },
      ],
    },
    {
      kind: 'challenge',
      say: 'Your turn. A motor that gets very little power only hums. So below a **quarter** turn of the knob, the motor must be off. From there, the power goes from about **100** up to **255** at the far right.',
      pieces: [
        { code: 'int speed = 0;', does: 'A box for the power. It starts at 0, so the motor is off.' },
        { code: 'if (value > 256) { }', does: 'Asks: is the knob past a quarter turn?' },
        { code: 'speed = map(value, 256, 1023, 0, 255);', does: 'Changes the knob numbers 256 to 1023 into 0 to 255. You can change the last two numbers.' },
      ],
      checks: [
        set({ 'pot1.turn': 0 }), wait(1), see(gate(-1, 0.1), 'The motor got power when the knob was all the way left.'),
        set({ 'pot1.turn': 0.2 }), wait(1), see(gate(-1, 0.1), 'The motor got power below a quarter turn. It should be off there.'),
        set({ 'pot1.turn': 0.3 }), wait(1), see(gate(0.1, 6), 'The motor was off when the knob was past a quarter turn.'), see(gate(1.6, 2.9), 'A little past a quarter turn, the motor should get about 100 of 255.'),
        set({ 'pot1.turn': 0.65 }), wait(1), see(gate(2.4, 4.6), 'In the middle, the power should be between 100 and 255.'),
        set({ 'pot1.turn': 1 }), wait(2), see(gate(4.4, 6), 'The motor did not get full power when the knob was all the way right.'),
        set({ 'pot1.turn': 0.1 }), wait(1), see(gate(-1, 0.1), 'The motor did not switch off when the knob was turned back.'),
      ],
      hints: hints(
        { say: 'There are two cases: below a quarter, and above it. You know the word that chooses.', point: at('Choose before this line', { line: 'MOTOR, speed' }) },
        { say: 'Turn the knob to a quarter and work out the number that `analogRead` gives there. It is a quarter of 1023.', point: at('This is the number to ask about', { line: 'int value' }) },
        { say: 'Start with `int speed = 0;`. Then ask `if (value > 256)`, and inside it write `speed = map(value, 256, 1023, 100, 255);`.', point: at('Change these lines', { line: 'int speed', to: 'speed = constrain' }) },
      ),
      pass: 'You did it! No humming, and a smooth way from slow to fast.',
      answer: { code: cut },
    },
  ],
}
