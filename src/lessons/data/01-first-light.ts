import type { Lesson } from '../types'
import { add, at, dark, h, hints, led, lit, plug, project, resistor, see, swap, u, vary, wait, withTasks } from './helpers'

const CODE = `void setup() {
  pinMode(13, OUTPUT);
}

void loop() {
  digitalWrite(13, HIGH);
  delay(1000);
  digitalWrite(13, LOW);
  delay(1000);
}
`
const start = project('First light', CODE, [
  resistor('r1', 'h15', 'h10'), led('led1', 'g10', 'g9'),
  resistor('r2', 'h17', 'h22'), led('led2', 'g22', 'g21', 'green'),
], [[u('GND.1'), h('j9')], [u('13'), h('j15')]])

const tasks = [
  add('Bring electricity to the green LED. Connect the **resistor of the red LED** to the **resistor of the green LED**. The yellow wire from pin 13 already reaches the red one.', h('i15'), h('i17')),
  add('Now give the electricity a way back. Connect **GND** on the board to the **short leg** of the green LED. GND is short for ground.', u('GND.2'), h('j21'), 'Click GND here'),
]
const done = withTasks(start, tasks)

const fast = CODE.replaceAll('1000', '200')
const flash = swap(CODE.replaceAll('1000', '200'), 'LOW);\n  delay(200)', 'LOW);\n  delay(1500)')
const heartbeat = `void setup() {
  pinMode(13, OUTPUT);
}

void loop() {
  digitalWrite(13, HIGH);
  delay(200);
  digitalWrite(13, LOW);
  delay(200);
  digitalWrite(13, HIGH);
  delay(200);
  digitalWrite(13, LOW);
  delay(1000);
}
`

export const firstLight: Lesson = {
  id: 'first-light', kind: 'lesson', n: 1, title: 'First light', about: 'Make an LED turn on and blink', shows: ['led', 'resistor'],
  teaches: ['void', 'setup', 'loop', 'pinMode', 'OUTPUT', 'digitalWrite', 'HIGH', 'LOW', 'delay'],
  start,
  steps: [
    {
      kind: 'predict',
      ask: 'The small red light is called an **LED**. The code turns it on, waits, turns it off, waits, and starts again. What will the red LED do?',
      choices: ['Blink', 'Stay on', 'Stay off'], answer: 0,
      why: 'It blinks: on for one second, then off for one second. Click **Run** above the code to see it.',
      look: [at('Red LED', { part: 'led1' }), at('Code', { el: 'code' })],
    },
    {
      kind: 'build',
      intro: 'Now build your own light. The white board with holes is a **breadboard**. The 5 holes above each other in one half of a column are joined inside. The green LED needs two wires.',
      tasks,
    },
    {
      kind: 'run',
      say: 'Click **Run**. It is the blue button above the code.',
      then: 'Watch the green LED.',
      until: { all: [{ blinks: 'led1', atLeast: 1 }, { blinks: 'led2', atLeast: 1 }] },
      point: at('Watch this LED', { part: 'led2' }),
      pass: 'You built a circuit! A **circuit** is a loop. Electricity leaves pin 13, goes through the LED, and comes back to GND.',
    },
    {
      kind: 'measure',
      say: 'The push that moves electricity is called **voltage**. We measure it in volts, or V. Look at the voltage at pin 13 when the LEDs are on.',
      until: { ref: u('13'), above: 4 },
      point: at('This is pin 13', { ref: u('13') }), also: { el: 'volts' },
      pass: 'Pin 13 gives about 5 V when it is on, and 0 V when it is off. It drops a little while it lights the LEDs. 5 V is too strong for an LED alone, so the resistor slows the electricity down.',
    },
    {
      kind: 'read',
      parts: [
        { at: { line: 'void setup', to: 'pinMode' }, label: 'Runs once', say: ['The board does everything in `setup` **one time**, when it starts.', '`void` is a word that starts a block of code. You can leave it as it is.', '`pinMode(13, OUTPUT)` says that pin 13 sends electricity **out**.'] },
        { at: { line: 'void loop' }, label: 'Repeats', say: ['The board does everything in `loop` **again and again**, from top to bottom, until you click Stop.', 'The `{` and `}` show where it begins and ends.'] },
        { at: { line: '13, HIGH' }, label: 'Turns it on', say: ['`digitalWrite` switches a pin on or off.', '`HIGH` means on. The pin gives about 5 V and the LEDs light up.'] },
        { at: { line: 'delay' }, label: 'Waits', say: ['`delay` makes the board wait. The number says how long.', '`1000` is one second. `500` is half a second.', 'Each line ends with `;`. It is like the full stop in a sentence.'] },
        { at: { line: '13, LOW' }, label: 'Turns it off', say: ['`LOW` means off. The pin gives 0 V and the LEDs go dark.', 'Then the board waits again, and `loop` starts from the top.'] },
      ],
      quiz: {
        ask: 'How long does `delay(2000)` wait?', choices: ['Half a second', '2 seconds', '2000 seconds'], answer: 1,
        right: 'Yes! 1000 is one second, so 2000 is two seconds.', wrong: 'Not quite. Remember that 1000 is one second.',
        point: at('A line like this one', { line: 'delay' }),
      },
    },
    {
      kind: 'fix',
      broken: { project: vary(done, { part: plug('led', 'led2', ['g21', 'g22'], { color: 'green' }, 0) }) },
      say: 'We changed one thing. The green LED no longer blinks. Find out why, and put it right.',
      checks: [
        wait(4.2),
        see({ blinks: 'led1', atLeast: 1 }, 'The red LED has stopped blinking too. It was fine before, so check what you moved.'),
        see({ blinks: 'led2', atLeast: 1 }, 'The green LED is still dark all the time.'),
      ],
      hints: hints(
        { say: 'The wires are fine. Look closely at the green LED.', point: at('Look here', { part: 'led2' }) },
        { say: 'Move the mouse over each leg of the green LED. An LED only works when electricity enters its **long** leg.', point: at('Which leg is here?', { ref: h('g22') }) },
        { say: 'The green LED is the wrong way round. Click it, then click **Rotate** two times. Drag it until its long leg is in hole **g22** and its short leg is in hole **g21**.', point: at('The long leg goes here', { ref: h('g22') }) },
      ),
      pass: 'Fixed. Electricity can only go through an LED one way: in at the long leg, out at the short leg.',
      answer: { project: done },
    },
    {
      kind: 'change',
      edits: [
        {
          say: 'Make the LEDs blink faster. On both `delay` lines, change `1000` to `200`. Then click **Run**.',
          point: at('Change this number, and the one below', { line: 'delay' }),
          checks: [
            wait(3),
            see({ blinks: 'led1', atLeast: 1 }, 'The LEDs did not blink. Check that there is still one line with HIGH and one with LOW.'),
            see({ blinks: 'led1', atLeast: 5 }, 'The LEDs still blink slowly. There are two `delay` lines to change.'),
            see({ blinks: 'led1', atMost: 12 }, 'That is too fast to see well. Use 200 on both lines.'),
          ],
          pass: 'You changed what the board does! It now blinks five times in two seconds.',
          answer: fast,
        },
        {
          say: 'The two waits do not have to be the same. Make a lighthouse: a short flash, then a long dark time. Change the **second** `delay` to `1500`, then click **Run**.',
          example: 'digitalWrite(13, LOW);\ndelay(1500);',
          point: at('Change the wait after this line', { line: '13, LOW' }),
          checks: [
            wait(0.12), see(lit('led1'), 'The LED was dark at the start. The flash should come first.'),
            wait(0.6), see(dark('led1'), 'The LED stayed on for a long time. The long wait belongs after the line with LOW.'),
            wait(4.4),
            see({ blinks: 'led1', atMost: 4 }, 'The dark time is still short. Change the second wait to 1500.'),
            see({ blinks: 'led1', atLeast: 2 }, 'The LED flashed only once. Try 1500 for the long wait.'),
          ],
          pass: 'A lighthouse! The first wait is the time the LED is on. The second is the time it is off.',
          answer: flash,
        },
      ],
    },
    {
      kind: 'challenge',
      say: 'Your turn. Make a **heartbeat**. The LED blinks two times quickly, 200 on and 200 off. Then it stays off for one second. Then it starts again. You can add more lines inside `loop`. Click **Run** to check your answer.',
      pieces: [
        { code: 'digitalWrite(13, HIGH);', does: 'The LED goes on.' },
        { code: 'digitalWrite(13, LOW);', does: 'The LED goes off.' },
        { code: 'delay(200);', does: 'The board waits. 200 is short. 1000 is one second.' },
      ],
      checks: [
        wait(1),
        see({ blinks: 'led1', atLeast: 1 }, 'The LED did not come on in the first second. The two quick blinks come first.'),
        see({ blinks: 'led1', atLeast: 2 }, 'The LED blinked only once. A heartbeat has two quick blinks.'),
        see({ blinks: 'led1', atMost: 2 }, 'The LED blinked more than two times before its rest.'),
        see(dark('led1'), 'The LED was on when it should be resting.'),
        wait(0.35), see(dark('led1'), 'The rest was too short. The LED should stay off for one second.'),
        wait(3.65),
        see({ blinks: 'led1', atLeast: 5 }, 'The heartbeat did not go on. It should start again after the rest.'),
        see({ blinks: 'led1', atMost: 8 }, 'The LED blinked too many times. Check the long rest.'),
      ],
      hints: hints(
        { say: 'You already have the lines for one blink. A heartbeat has two.', point: at('One blink starts here', { line: '13, HIGH' }) },
        { say: 'Count the waits. Two blinks need four of them, and only the last one is long.', point: at('Which wait is the long one?', { line: 'delay' }) },
        { say: 'Write the four lines of one blink again under the first four. Use `delay(200)` three times and `delay(1000)` at the end.', point: at('Add your lines inside loop', { line: 'void loop' }) },
      ),
      pass: 'You did it! The board follows your lines in order, so more lines make a longer pattern.',
      answer: { code: heartbeat },
    },
  ],
}
