import type { Lesson } from '../types'
import { add, at, button, dark, h, hints, led, lit, project, resistor, see, set, swap, u, vary, wait, withTasks } from './helpers'

const CODE = `const int BUTTON = 2;
const int LED = 13;

void setup() {
  pinMode(BUTTON, INPUT);
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int pressed = digitalRead(BUTTON);
  digitalWrite(LED, pressed);
  Serial.println(pressed);
  delay(50);
}
`
const start = project('Push button', CODE, [
  button('btn1', 5), resistor('r2', 'h7', 'h12', 10000),
  resistor('r1', 'h18', 'h23'), led('led1', 'g23', 'g22'),
], [[u('GND.1'), h('j12')], [u('GND.2'), h('j22')], [u('13'), h('j18')]])
const tasks = [
  add('Bring electricity to the button. Connect **5V** on the board to the **left side** of the button.', u('5V'), h('j5'), 'Click 5V here'),
  add('Let the board feel the button. Connect **pin 2** to the **right side** of the button.', u('2'), h('j7'), 'Click pin 2 here'),
]
const done = withTasks(start, tasks)

const hello = swap(CODE, '  Serial.begin(9600);', '  Serial.begin(9600);\n  Serial.println("Hello");')
const late = swap(hello, '  digitalWrite(LED, pressed);', '  delay(1000);\n  digitalWrite(LED, pressed);')
const blinker = `const int BUTTON = 2;
const int LED = 13;

void setup() {
  pinMode(BUTTON, INPUT);
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
  Serial.println("Hello");
}

void loop() {
  int pressed = digitalRead(BUTTON);
  digitalWrite(LED, pressed);
  Serial.println(pressed);
  delay(200);
  digitalWrite(LED, LOW);
  delay(200);
}
`

export const pushButton: Lesson = {
  id: 'push-button', kind: 'lesson', n: 2, title: 'Push button', about: 'Switch an LED on with a button', shows: ['button', 'led'],
  teaches: ['const', 'int', 'digitalRead', 'INPUT', 'Serial', 'begin', 'println'],
  start,
  steps: [
    {
      kind: 'predict',
      ask: 'This code looks at the button and copies it to the LED. What happens when you **hold** the button and then let go?',
      choices: ['The LED is on while I hold it', 'The LED stays on after I let go', 'The LED blinks'], answer: 0,
      why: 'The LED copies the button. It is on while you hold the button, and off when you let go. Let us build it.',
      look: [at('Button', { part: 'btn1' }), at('LED', { part: 'led1' })],
    },
    {
      kind: 'build',
      intro: 'A button joins its left and right side while you press it. Two wires are missing. **5V** is the pin that always gives electricity.',
      tasks,
    },
    {
      kind: 'run',
      say: 'Click **Run**. It is the blue button above the code.',
      then: 'Hold the push button down with the mouse, and watch the LED.',
      until: { all: [{ control: 'btn1.down', is: true }, lit('led1')] },
      point: at('Hold this button down', { part: 'btn1' }),
      pass: 'The LED is on while you hold the button. The board feels the press and copies it.',
    },
    {
      kind: 'measure',
      say: 'Hold the button again. Look at the voltage at pin 2, and at the number in the Serial monitor.',
      until: { ref: u('2'), above: 4 },
      point: at('Hold this button down', { part: 'btn1' }), also: { el: 'volts' },
      pass: 'Pressed is about 5 V, and the code prints 1. When you let go it is 0 V, and the code prints 0.',
    },
    {
      kind: 'read',
      parts: [
        { at: { line: 'BUTTON =', to: 'LED =' }, label: 'Names', say: ['The first two lines give **names** to pins. `BUTTON` means pin 2. `LED` means pin 13.', '`int` means a whole number. `const` means it never changes.'] },
        { at: { line: 'INPUT', to: 'Serial.begin' }, label: 'Gets ready', say: ['`INPUT` says that the button pin **listens**. The LED pin is `OUTPUT`, so it sends.', '`Serial.begin(9600)` starts the Serial monitor. The board can now show you messages.'] },
        { at: { line: 'int pressed' }, label: 'Feels the button', say: ['`digitalRead` looks at the button pin. It gives `HIGH` or `LOW`, which are the numbers 1 and 0.', 'The number goes into a box called `pressed`, so we can use it later.'] },
        { at: { line: 'LED, pressed' }, label: 'Copies it', say: ['This line gives the LED whatever is in the box.', 'If the box holds 1, the LED is on. If it holds 0, the LED is off.'] },
        { at: { line: 'Serial.println', to: 'delay' }, label: 'Shows, then waits', say: ['`Serial.println` shows the number in the Serial monitor, on a new line.', '`delay(50)` waits a tiny moment before `loop` starts again.'] },
      ],
      quiz: {
        ask: 'You are not touching the button. What is in the box `pressed`?', choices: ['0', '1', '13'], answer: 0,
        right: 'Yes! Not pressed is LOW, and LOW is 0.', wrong: 'Not quite. Click Run, leave the button alone, and look at the Serial monitor.',
        point: at('This line fills the box', { line: 'int pressed' }),
      },
    },
    {
      kind: 'fix',
      broken: { project: vary(done, { part: resistor('r2', 'h7', 'h11', 10000) }) },
      say: 'We changed one thing. Now the LED can come on when nobody touches the button. Find out why, and put it right.',
      checks: [
        set({ 'btn1.down': true }), wait(0.5), see(lit('led1'), 'The LED did not come on when the button was pressed.'),
        set({ 'btn1.down': false }), wait(0.4), see(dark('led1'), 'The LED was on when nobody pressed the button.'),
        wait(0.35), see(dark('led1'), 'The LED was on when nobody pressed the button.'),
        wait(0.35), see(dark('led1'), 'The LED was on when nobody pressed the button.'),
        see({ blinks: 'led1', atMost: 0 }, 'The LED flickered when nobody pressed the button.'),
        see({ any: [{ ref: u('2'), below: 1 }, { ref: u('2'), above: 4 }] }, 'Pin 2 is not held at 0 V when the button is up.'),
      ],
      hints: hints(
        { say: 'Look at the resistor next to the button. It should join pin 2 to GND.', point: at('Look here', { part: 'r2' }) },
        { say: 'Let go of the button and look at the voltage at pin 2. It should be 0 V, but nothing holds it there.', point: at('This is pin 2', { ref: u('2') }) },
        { say: 'The resistor ends in column **11**, but the black GND wire is in column **12**. Move the resistor leg to hole **h12**.', point: at('The leg belongs here', { ref: h('h12') }) },
      ),
      pass: 'Fixed. A pin that is joined to nothing picks up random signals. This resistor holds it at 0 V until you press.',
      answer: { project: done },
    },
    {
      kind: 'change',
      edits: [
        {
          say: 'The board can print words too. Words need quote marks around them. Type this line under `Serial.begin(9600);`, then click **Run**.',
          example: 'Serial.println("Hello");',
          point: at('Type under this line', { line: 'Serial.begin' }),
          checks: [wait(1), see({ said: '[A-Za-z]' }, 'No words were printed. Check the quote marks around Hello.'), see({ said: '^\\s*[Hh]ello\\W*\\s[^A-Za-z]*$' }, 'The word is printed again and again. Put the new line in setup, because setup runs once.')],
          pass: 'The board said Hello one time, because `setup` runs once.',
          answer: hello,
        },
        {
          say: 'A box **remembers**. Type a new line, `delay(1000);`, between the line that fills the box and the line that uses it. Then click **Run** and hold the button.',
          example: 'int pressed = digitalRead(BUTTON);\ndelay(1000);\ndigitalWrite(LED, pressed);',
          point: at('Type under this line', { line: 'int pressed' }),
          checks: [
            wait(2), set({ 'btn1.down': true }), wait(0.5), see(dark('led1'), 'The LED still came on at once. Put the long wait between the two lines.'),
            wait(2.2), see(lit('led1'), 'The LED did not come on, even after a while.'),
            set({ 'btn1.down': false }), wait(3), see(dark('led1'), 'The LED did not go off after the button was let go.'),
          ],
          pass: 'The LED is late! The box kept the answer for one second, and only then did the board use it.',
          answer: late,
        },
      ],
    },
    {
      kind: 'challenge',
      say: 'Your turn. Make the LED **blink** while you hold the button. When nobody presses, it must stay off. You know all the words for this: the box `pressed`, `LOW` and `delay`. Click **Run** to check your answer.',
      pieces: [
        { code: 'delay(200);', does: 'The board waits for a short moment.' },
        { code: 'digitalWrite(LED, LOW);', does: 'The LED goes off.' },
        { code: 'digitalWrite(LED, HIGH);', does: 'The LED goes on.' },
      ],
      checks: [
        set({ 'btn1.down': false }), wait(3), see({ all: [dark('led1'), { blinks: 'led1', atMost: 0 }] }, 'The LED came on when nobody pressed the button.'),
        set({ 'btn1.down': true }), wait(6),
        see({ any: [lit('led1'), { blinks: 'led1', atLeast: 1 }] }, 'The LED stayed off when the button was held.'),
        see({ blinks: 'led1', atLeast: 2 }, 'The LED came on, but nobody could see it blink. It has to go off for a moment while the button is held.'),
        see({ blinks: 'led1', atMost: 60 }, 'The LED blinks too fast to see. Try longer waits.'),
        set({ 'btn1.down': false }), wait(3), set({}), wait(2), see({ all: [dark('led1'), { blinks: 'led1', atMost: 0 }] }, 'The LED did not stay off after the button was let go.'),
      ],
      hints: hints(
        { say: 'You made an LED blink in lesson 1. A blink is on, wait, off, wait.', point: at('This line turns it on', { line: 'LED, pressed' }) },
        { say: 'The line with `pressed` turns the LED on only when the button is held. What must happen after a short wait?', point: at('The LED comes on here', { line: 'LED, pressed' }) },
        { say: 'After the LED comes on, wait `200`. Then write `digitalWrite(LED, LOW);` and wait `200` again.', point: at('Add your lines under this one', { line: 'LED, pressed' }) },
      ),
      pass: 'You did it! On, wait, off, wait. When the button is up, the box holds 0, so on also means off.',
      answer: { code: blinker },
    },
  ],
}
