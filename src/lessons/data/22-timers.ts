import type { Lesson } from '../types'
import { add, at, h, hints, led, plug, project, resistor, see, set, swap, u, wait, withTasks } from './helpers'

const CODE = `#include <TimerOne.h>

const int KNOB = A0;
const int RED = 11;
const int GREEN = 12;
volatile int light = LOW;
volatile int beats = 0;

void tick() {
  light = !light;
  digitalWrite(RED, light);
  beats = beats + 1;
}

void setup() {
  pinMode(RED, OUTPUT);
  pinMode(GREEN, OUTPUT);
  Serial.begin(9600);
  Timer1.initialize(500000);
  Timer1.attachInterrupt(tick);
}

void loop() {
  Serial.println(beats);
  digitalWrite(GREEN, HIGH);
  delay(1500);
  digitalWrite(GREEN, LOW);
  delay(1500);
}
`
const start = project('A steady beat', CODE, [
  plug('potentiometer', 'pot1', ['g8', 'g6', 'g4']),
  resistor('r1', 'h13', 'h17'), led('led1', 'g17', 'g16', 'red'), resistor('r2', 'h21', 'h25'), led('led2', 'g25', 'g24', 'green'),
], [[u('5V'), h('tp14')], [u('GND.1'), h('tn15')], [h('tp4'), h('j4')], [h('tn7'), h('j8')], [h('tn17'), h('j16')], [h('tn23'), h('j24')], [u('A0'), h('j6'), 'blue']])
const tasks = [
  add('Let the board switch the red LED. Connect **pin 11** to its **resistor**.', u('11'), h('j13'), 'Click pin 11 here'),
  add('Let the board switch the green LED. Connect **pin 12** to its **resistor**.', u('12'), h('j21'), 'Click pin 12 here'),
]
const done = withTasks(start, tasks)

const quick = swap(CODE, '500000', '250000')
const speeds = swap(quick, '  digitalWrite(GREEN, LOW);\n  delay(1500);\n', '  digitalWrite(GREEN, LOW);\n  delay(1500);\n  Timer1.setPeriod(100000);\n')
const knob = swap(speeds, '  Timer1.setPeriod(100000);', '  long time = map(analogRead(KNOB), 0, 1023, 100000, 1000000);\n  Timer1.setPeriod(time);')
const green = see({ blinks: 'led2', atLeast: 1 }, 'The green LED does not blink any more.')

export const timers: Lesson = {
  id: 'timers', kind: 'lesson', n: 22, title: 'A steady beat', about: 'Do something again and again without waiting', shows: ['led', 'potentiometer'],
  teaches: ['Timer1', 'initialize', 'setPeriod'],
  start,
  steps: [
    {
      kind: 'predict',
      ask: 'In `loop`, only the green LED is mentioned, and there are two long waits. The red LED gets a **timer**, set to half a second. What does the red LED do?',
      choices: ['It changes every half second', 'It changes when the waits are over', 'It stays off'], answer: 0,
      why: 'A timer is a small clock inside the chip. It taps the board on the shoulder at every beat, even during a delay. Let us build it.',
      look: [at('Red LED', { part: 'led1' }), at('Green LED', { part: 'led2' })],
    },
    { kind: 'build', intro: 'The timer will blink the red LED. `loop` will blink the green LED. The knob gets its job at the end.', tasks },
    {
      kind: 'run',
      say: 'Click **Run**.', then: 'Watch both LEDs. Does the red one ever stop while the green one waits?',
      until: { all: [{ blinks: 'led1', atLeast: 3 }, { blinks: 'led2', atLeast: 1 }] },
      point: at('Watch the red LED', { part: 'led1' }),
      pass: 'The red LED never waits. The timer keeps the beat, and loop does not even know about it.',
    },
    {
      kind: 'measure',
      say: 'The board counts the beats and prints the number once in each round of `loop`. How much bigger is each number than the one before? Wait for **18**.',
      until: { said: '^18\\s*$' },
      point: at('Read the numbers here', { el: 'serial' }), also: { el: 'serial' },
      pass: 'Always 6 more. One round takes 3 seconds, and there are 2 beats in each second.',
    },
    {
      kind: 'read',
      parts: [
        { at: { line: '#include' }, label: 'Help for the timer', say: ['`TimerOne` is a library for one of the clocks inside the chip.', 'It works on the Uno. Other boards have other libraries for this.'] },
        { at: { line: 'Timer1.initialize' }, label: 'Sets the beat', say: ['`Timer1.initialize` sets the time between two beats. It counts in **millionths** of a second.', 'So 1000000 is one second, and `500000` is half a second.'] },
        { at: { line: 'Timer1.attachInterrupt' }, label: 'What to do', say: ['This is an interrupt, as in lesson 21. But now the clock calls, not a button. At every beat the board runs `tick`.'] },
        { at: { line: 'void tick', to: 'beats = beats' }, label: 'One beat', say: ['`tick` turns the light over and counts one more. Then the board goes back to `loop`.', 'Keep it short, and never use `delay` in here.'] },
        { at: { line: 'volatile int light', to: 'volatile int beats' }, label: 'Two boxes', say: ['The interrupt changes these boxes, so they need the word `volatile`.'] },
        { at: { line: 'void loop', to: '1500' }, label: 'Does its own work', say: ['`loop` can be as slow as it likes. The red LED is not mentioned here at all.', 'While the library keeps the beat, `analogWrite` does not work on pins 9 and 10. They use the same clock.'] },
      ],
      quiz: {
        ask: 'You want one beat every 2 seconds. Which number goes into `Timer1.initialize`?', choices: ['2', '2000', '2000000'], answer: 2,
        right: 'Yes! One second is 1000000, so two seconds are 2000000.', wrong: 'Not quite. The timer counts in millionths of a second. One second is 1000000.',
        point: at('The number goes here', { line: 'Timer1.initialize' }),
      },
    },
    {
      kind: 'fix',
      broken: { project: done, code: swap(CODE, '500000', '500') },
      say: 'We changed one thing. The red LED should change every half second, but now it glows weakly and does not blink. Find out why, and put it right.',
      checks: [wait(4.5), see({ blinks: 'led1', atLeast: 3 }, 'The red LED does not blink so that you can see it.'), see({ blinks: 'led1', atMost: 6 }, 'The red LED blinks too fast. It should change every half second.'), green],
      hints: hints(
        { say: 'Look at the numbers in the Serial monitor. How many beats are there in 3 seconds now?', point: at('Look at the numbers', { el: 'serial' }) },
        { say: 'The LED is so fast that your eye sees only a weak light. Which number sets the time between two beats?', point: at('Look at this number', { line: 'Timer1.initialize' }) },
        { say: '`delay` counts in thousandths of a second, but the timer counts in millionths. Write `500000` in place of `500`.', point: at('Change the number here', { line: 'Timer1.initialize' }) },
      ),
      pass: 'Fixed. With this timer, half a second is 500000.',
      answer: { code: CODE },
    },
    {
      kind: 'change',
      edits: [
        {
          say: 'Make the red LED two times as fast. Change `500000` to `250000`, then click **Run**.',
          point: at('Change the number here', { line: 'Timer1.initialize' }),
          checks: [wait(4), see({ blinks: 'led1', atLeast: 6 }, 'The red LED still blinks slowly.'), see({ blinks: 'led1', atMost: 10 }, 'The red LED blinks too fast. Use 250000.'), green],
          pass: 'Only the red LED became faster. The green one goes on as before.',
          answer: quick,
        },
        {
          say: 'New word: `setPeriod`. It changes the beat while the code runs. Type this at the end of `loop`, under the last `delay`. Then click **Run** and watch for more than 3 seconds.',
          example: 'Timer1.setPeriod(100000);',
          point: at('Type under the last delay', { line: 'GREEN, LOW', to: 'delay' }),
          checks: [
            wait(2.8), see({ blinks: 'led1', atLeast: 4 }, 'The red LED does not blink at the start.'), see({ blinks: 'led1', atMost: 8 }, 'The red LED was fast from the start. The new line goes to the end of loop.'),
            wait(0.7), set({}), wait(3), see({ blinks: 'led1', atLeast: 12 }, 'After 3 seconds the red LED did not become faster.'),
          ],
          pass: 'After the first round of loop, the beat becomes faster.',
          answer: speeds,
        },
      ],
    },
    {
      kind: 'challenge',
      say: 'Your turn. Let the **knob** set the beat of the red LED. All the way left, a beat takes `100000`, a tenth of a second. All the way right it takes `1000000`, one second. The green LED must go on blinking.',
      pieces: [
        { code: 'long time = 100000;', does: 'A box for the time. A `long` box has room for big numbers.' },
        { code: 'map(analogRead(KNOB), 0, 1023, 100000, 1000000)', does: 'Reads the knob and changes its number, 0 to 1023, into a time. It can stand in place of the `100000`.' },
        { code: 'Timer1.setPeriod(time);', does: 'Sets the beat to the time in the box.' },
      ],
      checks: [
        set({ 'pot1.turn': 0 }), wait(3.3), set({}), wait(3), see({ blinks: 'led1', atLeast: 12 }, 'The knob was all the way left, but the red LED was slow.'), see({ blinks: 'led1', atMost: 18 }, 'The knob was all the way left, and the red LED was too fast to count.'), green,
        set({ 'pot1.turn': 1 }), wait(3.3), set({}), wait(4.2), see({ blinks: 'led1', atMost: 3 }, 'The knob was all the way right, but the red LED was too fast.'), see({ blinks: 'led1', atLeast: 1 }, 'The knob was all the way right, and the red LED did not blink at all.'),
      ],
      hints: hints(
        { say: 'You know the line that changes the beat. Now its number must come from the knob.', point: at('This number must change', { line: 'Timer1.setPeriod' }) },
        { say: 'The knob gives 0 to 1023. The timer needs 100000 to 1000000. In lesson 8 you used `map` to change one range into another.', point: at('The knob', { part: 'pot1' }) },
        { say: 'Above `setPeriod`, write `long time = map(analogRead(KNOB), 0, 1023, 100000, 1000000);`. Then write `time` between the brackets of `setPeriod`.', point: at('Type above this line', { line: 'Timer1.setPeriod' }) },
      ),
      pass: 'You did it! You built a metronome, the clock that musicians use.',
      answer: { code: knob },
    },
  ],
}
