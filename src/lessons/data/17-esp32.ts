import type { Lesson } from '../types'
import { add, at, dark, e, ESP32, h, hints, led, lit, plug, project, resistor, see, set, swap, vary, wait, withTasks } from './helpers'

const CODE = `const int KNOB = 34;
const int LED = 4;

void setup() {
  pinMode(LED, OUTPUT);
  Serial.begin(115200);
}

void loop() {
  int value = analogRead(KNOB);
  Serial.println(value);
  if (value > 2048) {
    digitalWrite(LED, HIGH);
  } else {
    digitalWrite(LED, LOW);
  }
  delay(100);
}
`
const start = project('Meet the ESP32', CODE, [
  resistor('r1', 'h13', 'h18'), led('led1', 'g18', 'g17'), plug('potentiometer', 'pot1', ['g27', 'g25', 'g23']),
], [[e('GND.2'), h('tn9')], [h('tn15'), h('j17')], [h('tn23'), h('j27')], [h('tp20'), h('j23')]], ESP32)
const tasks = [
  add('Bring electricity to the knob. Connect **3V3** on the board to the long **+** row. The knob is already joined to that row.', e('3V3'), h('tp8'), 'Click 3V3 here', 'Now click this hole'),
  add('Let the board read the knob. Connect **pin 34** to the **middle leg** of the knob.', e('34'), h('j25'), 'Click pin 34 here'),
  add('Let the board switch the light. Connect **pin 4** to the **resistor of the LED**.', e('4'), h('j13'), 'Click pin 4 here'),
]
const done = withTasks(start, tasks)

const later = swap(CODE, '2048', '3000')
const volts = swap(later, '  Serial.println(value);', '  Serial.println(value * 3.3 / 4095);')
const dimmer = swap(volts, '  if (value > 3000) {\n    digitalWrite(LED, HIGH);\n  } else {\n    digitalWrite(LED, LOW);\n  }', '  analogWrite(LED, value / 16);')

export const esp32: Lesson = {
  id: 'esp32', kind: 'lesson', n: 17, title: 'Meet the ESP32', about: 'A new board with finer numbers', shows: ['esp32', 'potentiometer'],
  teaches: [],
  start,
  steps: [
    {
      kind: 'predict',
      ask: 'This board is an **ESP32**. When its pins are on, they give **3.3 V** and not 5 V. The LED and its resistor are the same as before. How bright will the LED be?',
      choices: ['Brighter than on the Uno', 'Darker than on the Uno', 'It will not light up'], answer: 1,
      why: 'Less push means less electricity, so the LED is darker. It is still bright enough to see.',
      look: [at('ESP32', { part: 'esp' }), at('LED', { part: 'led1' })],
    },
    {
      kind: 'build',
      intro: 'This is another board, but it runs the same kind of code. Its pins have plain numbers, with no A in front. Banao runs it with a stand-in chip. That is slower than a real ESP32, but your code does the same things.',
      tasks,
    },
    {
      kind: 'run',
      say: 'Click **Run**.', then: 'Turn the knob to the right until the LED lights up.',
      until: { all: [{ control: 'pot1.turn', above: 0.55 }, lit('led1')] },
      point: at('Turn the knob', { part: 'pot1' }),
      pass: 'Old code, new board. Most of what you know works here too.',
    },
    {
      kind: 'measure',
      say: 'Turn the knob until the voltage is about **1.65 V**. That is half of 3.3 V. Which number does the board print?',
      until: { all: [{ ref: e('34'), above: 1.55, below: 1.75 }, { said: '^(19|20|21)\\d\\d\\s*$' }] },
      point: at('Turn it to 1.65 V', { part: 'pot1' }), also: { el: 'volts' },
      pass: 'It is about 2048. This board counts to 4095, so its steps are finer. A real ESP32 can be a little off.',
    },
    {
      kind: 'read',
      parts: [
        { at: { line: 'KNOB =', to: 'LED =' }, label: 'Pin numbers', say: ['On this board you write only the number that is printed next to the pin.', 'Pins **34, 35, 36 and 39** can only listen. An LED on one of them never lights up.'] },
        { at: { line: 'Serial.begin' }, label: 'Talks faster', say: ['`115200` is how fast the board talks to the computer. Most ESP32 code uses this speed.', 'On a real computer, choose the same speed in the Serial monitor.'] },
        { at: { line: 'int value' }, label: 'Finer numbers', say: ['Here `analogRead` gives a number from **0 to 4095**. On the Uno it was 0 to 1023.', 'A pin of this board must never get more than **3.3 V**. So the knob is on 3V3.'] },
        { at: { line: 'value > 2048', to: 'LED, LOW' }, label: 'Halfway', say: ['Half of 4095 is about 2048. On the Uno, halfway was 512.', 'When you move code to a new board, look at every number like this one.'] },
      ],
      quiz: {
        ask: 'You copy a night light from the Uno. It asks `if (value > 512)`. How far must you turn the knob on the ESP32 now?', choices: ['Halfway, like before', 'Only about an eighth of the way', 'All the way'], answer: 1,
        right: 'Yes! 512 is only an eighth of 4095.', wrong: 'Not quite. This board counts to 4095, so 512 comes much sooner.',
        point: at('Look at this number', { line: 'value > 2048' }),
      },
    },
    {
      kind: 'fix',
      broken: { project: vary(done, { wire: ['w5', e('VIN'), h('tp8')] }) },
      say: 'We changed one thing. With the knob in the middle, the number is far more than 2048. When you turn it further, the board breaks. Find out why, and put it right.',
      checks: [
        set({ 'pot1.turn': 0.5 }), wait(1), see({ ref: e('34'), above: 1.4, below: 1.9 }, 'With the knob in the middle, pin 34 did not get about 1.65 volts.'),
        set({ 'pot1.turn': 1 }), wait(1), see({ ref: e('34'), above: 3, below: 3.5 }, 'With the knob all the way right, pin 34 did not get about 3.3 volts.'),
      ],
      hints: hints(
        { say: 'Put the knob in the middle and look at the voltage under the Serial monitor. It was 1.65 V before.', point: at('Look at the voltage', { el: 'volts' }) },
        { say: 'The knob shares out the voltage it gets. Follow the red wire back to the board. Which pin is it on?', point: at('This wire', { wire: 'w5' }) },
        { say: 'VIN gives 5 volts. That is too much for the pins of this board. Move the end of the wire from **VIN** to **3V3**.', point: at('This end of the wire', { ref: e('VIN') }) },
      ),
      pass: 'Fixed. On a real ESP32, 5 volts on a pin can break the board.',
      answer: { project: done },
    },
    {
      kind: 'change',
      edits: [
        {
          say: 'Let the LED come on later. On this line, change `2048` to `3000`. Then click **Run**.',
          point: at('Change the number here', { line: 'value > 2048' }),
          checks: [
            set({ 'pot1.turn': 0.6 }), wait(0.8), see(dark('led1'), 'The LED was already on at about 2450.'),
            set({ 'pot1.turn': 0.9 }), wait(0.8), see(lit('led1'), 'The LED stayed off when the knob was almost all the way right.'),
          ],
          pass: 'Now the knob must go about three quarters of the way.',
          answer: later,
        },
        {
          say: 'Print volts in place of the number. All of 4095 means 3.3 V, so we can work it out. Put this line in place of `Serial.println(value);`, then click **Run**.',
          example: 'Serial.println(value * 3.3 / 4095);',
          point: at('Change this line', { line: 'Serial.println' }),
          checks: [
            set({ 'pot1.turn': 0.5 }), wait(1), see({ said: '^1\\.[5-7]\\d*\\s*$' }, 'With the knob in the middle, the board did not print about 1.65.'),
            set({ 'pot1.turn': 1 }), wait(1), see({ said: '^3\\.[23]\\d*\\s*$' }, 'With the knob all the way right, the board did not print about 3.30.'),
            see({ said: '^\\d{3}', not: true }, 'The board still prints the big number too. Put the new line in its place.'),
          ],
          pass: 'You made a volt meter. Compare it with the voltage below.',
          answer: volts,
        },
      ],
    },
    {
      kind: 'challenge',
      say: 'Your turn. Make a **dimmer**. The LED must follow the knob all the way, from off to fully bright. Use `analogWrite`. It goes from 0 to 255 on this board too.',
      pieces: [
        { code: 'analogWrite(LED, 255);', does: 'Sets how bright the LED is, from 0 to 255. A box can stand in place of the number.' },
        { code: 'value / 16', does: 'Makes the knob number 16 times smaller: 0 to 4095 becomes 0 to 255.' },
      ],
      checks: [
        set({ 'pot1.turn': 0 }), wait(0.8), see(dark('led1'), 'The LED was not off when the knob was all the way left.'),
        set({ 'pot1.turn': 0.25 }), wait(0.8), see({ part: 'led1', key: 'bright', above: 0.05 }, 'The LED was off when the knob was a quarter of the way.'),
        see({ part: 'led1', key: 'bright', below: 0.2 }, 'The LED was already very bright when the knob was only a quarter of the way.'),
        set({ 'pot1.turn': 0.5 }), wait(0.8), see({ part: 'led1', key: 'bright', above: 0.15, below: 0.3 }, 'The LED was not at half when the knob was in the middle.'),
        set({ 'pot1.turn': 1 }), wait(0.8), see({ part: 'led1', key: 'bright', above: 0.38 }, 'The LED was not fully bright when the knob was all the way right.'),
      ],
      hints: hints(
        { say: 'You do not need the question any more. One line can do the work, like in lesson 3.', point: at('These lines only know on and off', { line: 'value > 3000', to: 'LED, LOW' }) },
        { say: 'The knob gives up to 4095, and the LED takes up to 255. By what must you divide?', point: at('This number goes up to 4095', { line: 'int value' }) },
        { say: '4096 divided by 256 is 16. Put `analogWrite(LED, value / 16);` in place of the whole question.', point: at('Put it here', { line: 'value > 3000', to: 'LED, LOW' }) },
      ),
      pass: 'You did it! You moved an old project to a new board.',
      answer: { code: dimmer },
    },
  ],
}
