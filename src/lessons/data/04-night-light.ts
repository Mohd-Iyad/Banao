import type { Lesson } from '../types'
import { add, at, dark, full, h, hints, led, lightFor, lit, plug, project, resistor, see, set, swap, u, wait, withTasks } from './helpers'

const CODE = `const int SENSOR = A0;
const int LED = 9;
const int LIMIT = 500;

void setup() {
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int darkness = analogRead(SENSOR);
  Serial.println(darkness);
  if (darkness > LIMIT) {
    digitalWrite(LED, HIGH);
  } else {
    digitalWrite(LED, LOW);
  }
  delay(100);
}
`
const start = project('Automatic night light', CODE, [
  plug('ldr', 'ldr1', ['g10', 'g9', 'g8', 'g7']), resistor('r1', 'h15', 'h20'), led('led1', 'g20', 'g19', 'yellow'),
], [[u('GND.1'), h('j9')], [u('GND.2'), h('j19')], [u('9'), h('j15')]])
const tasks = [
  add('Give the sensor electricity. Connect **5V** on the board to the leg called **VCC**. VCC means: electricity comes in here.', u('5V'), h('j10'), 'Click 5V here'),
  add('Connect **A0** on the board to the leg called **AO**. This wire carries the answer of the sensor.', u('A0'), h('j7'), 'Click A0 here'),
]
const done = withTasks(start, tasks)

const later = swap(CODE, 'LIMIT = 500', 'LIMIT = 700')
const words = swap(later, '  delay(100);', `  if (darkness > 800) {
    Serial.println("Night");
  } else if (darkness > 400) {
    Serial.println("Evening");
  } else {
    Serial.println("Day");
  }
  delay(100);`)
const levels = `const int SENSOR = A0;
const int LED = 9;

void setup() {
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int darkness = analogRead(SENSOR);
  Serial.println(darkness);
  if (darkness > 700) {
    analogWrite(LED, 255);
  } else if (darkness > 300) {
    analogWrite(LED, 50);
  } else {
    analogWrite(LED, 0);
  }
  delay(100);
}
`

export const nightLight: Lesson = {
  id: 'night-light', kind: 'lesson', n: 4, title: 'Automatic night light', about: 'Turn a light on when it gets dark', shows: ['ldr', 'led'],
  teaches: ['else if'],
  start,
  steps: [
    {
      kind: 'predict',
      ask: 'The green part is a **sensor**. A sensor is a part that feels something, and this one feels light. What will the LED do when the room gets dark?',
      choices: ['Turn on', 'Turn off', 'Nothing'], answer: 0,
      why: 'It turns on by itself, like a street lamp. Let us finish the circuit.',
      look: [at('Light sensor', { part: 'ldr1' }), at('LED', { part: 'led1' })],
    },
    { kind: 'build', intro: 'The light sensor has two missing wires. The names of its legs are printed next to them.', tasks },
    {
      kind: 'run',
      say: 'Click **Run**.', then: 'A panel opens: **Sensors and controls**. Move its **Light** slider to Dark, and watch the LED.',
      until: { all: [{ control: 'ldr1.light', below: 0.3 }, lit('led1')] },
      point: at('Slide this to Dark', { el: 'control:ldr1.light' }),
      pass: 'It is dark, so the LED turned on. Nobody pressed anything.',
    },
    {
      kind: 'measure',
      say: 'Now slide slowly to **Bright**. Watch the voltage and the number in the Serial monitor. Do they go up or down?',
      until: { all: [{ control: 'ldr1.light', above: 0.8 }, { ref: u('A0'), below: 2 }] },
      point: at('Slide this to Bright', { el: 'control:ldr1.light' }), also: { el: 'volts' },
      pass: 'They go **down**. For this sensor, a big number means dark and a small number means bright.',
    },
    {
      kind: 'read',
      parts: [
        { at: { line: 'LIMIT =' }, label: 'The limit', say: ['We choose a number and give it a name: `LIMIT`. It is the border between bright and dark.', 'If you want to change it later, you only change this line.'] },
        { at: { line: 'int darkness', to: 'Serial.println' }, label: 'Feels the light', say: ['`analogRead` gives a number from 0 to 1023. We keep it in a box called `darkness`.', 'The bigger the number, the darker the room.'] },
        { at: { line: 'darkness > LIMIT' }, label: 'Asks', say: ['`>` means more than. The question is: is the darkness **more than** the limit?'] },
        { at: { line: 'LED, HIGH', to: 'LED, LOW' }, label: 'Chooses', say: ['If the answer is yes, it is dark, so the LED turns on.', '`else` means otherwise. Then it is bright, so the LED turns off.'] },
      ],
      quiz: {
        ask: 'The limit is 500. The sensor gives **620**. What does the LED do?', choices: ['It turns off', 'It turns on', 'It blinks'], answer: 1,
        right: 'Yes! 620 is more than 500, so it is dark.', wrong: 'Not quite. Is 620 more than 500? Then the answer is yes.',
        point: at('Look at the question', { line: 'darkness > LIMIT' }),
      },
    },
    {
      kind: 'fix',
      broken: { project: done, code: swap(CODE, 'darkness > LIMIT', 'darkness < LIMIT') },
      say: 'We changed one small thing. Now the LED is on in a bright room and off in the dark. Find out why, and put it right.',
      checks: [
        set({ 'ldr1.light': 1 }), wait(1), see(dark('led1'), 'The LED was on when the room was bright.'),
        set({ 'ldr1.light': 0 }), wait(1), see(lit('led1'), 'The LED stayed off when the room was dark.'),
        set({ 'ldr1.light': 1 }), wait(1), see(dark('led1'), 'The LED did not go off when the room became bright again.'),
      ],
      hints: hints(
        { say: 'All the wires are fine. The mistake is in the code, where the board makes its choice.', point: at('Look at the code', { el: 'code' }) },
        { say: 'Click Run and slide **Light** to Dark. Is the number big or small? Now read the question in the code again.', point: at('Read this question', { line: 'darkness < LIMIT' }) },
        { say: 'The sign is the wrong way round. `<` means less than. Dark is a big number, so use `>`.', point: at('Change the sign here', { line: 'darkness < LIMIT' }) },
      ),
      pass: 'Fixed. One small sign can turn a whole machine around. Always test both dark and bright.',
      answer: { code: CODE },
    },
    {
      kind: 'change',
      edits: [
        {
          say: 'The LED comes on a bit too early. Let it wait until it is darker. Change the limit from `500` to `700`, then click **Run**.',
          point: at('Change the number here', { line: 'LIMIT =' }),
          checks: [
            set({ 'ldr1.light': 1 }), wait(1), see(dark('led1'), 'The LED was on when the room was bright.'),
            set({ 'ldr1.light': 0 }), wait(1), see(lit('led1'), 'The LED stayed off when the room was completely dark.'),
            set({ 'ldr1.light': lightFor(600) }), wait(1), see(dark('led1'), 'The LED still comes on when the number is about 600.'),
            set({ 'ldr1.light': lightFor(820) }), wait(1), see(lit('led1'), 'The LED was still off when the number was about 820. It waits too long.'),
          ],
          pass: 'You moved the border. The LED now waits until the number passes 700.',
          answer: later,
        },
        {
          say: 'You can ask a second question with `else if`. The board asks it only when the first answer is **no**. Type this above `delay`, then click **Run** and move the slider.',
          example: `if (darkness > 800) {
  Serial.println("Night");
} else if (darkness > 400) {
  Serial.println("Evening");
} else {
  Serial.println("Day");
}`,
          point: at('Type above this line', { line: 'delay' }),
          checks: [
            set({ 'ldr1.light': 0 }), wait(1), see({ said: '^[Nn]ight' }, 'The board did not say Night when it was completely dark.'),
            set({ 'ldr1.light': 1 }), wait(0.4), set({}), wait(1), see({ said: '^[Dd]ay' }, 'The board did not say Day when it was bright.'),
            see({ said: '^[Nn]ight|^[Ee]vening', not: true }, 'The board said more than one word at the same time.'),
            set({ 'ldr1.light': lightFor(600) }), wait(0.4), set({}), wait(1), see({ said: '^[Ee]vening' }, 'The board did not say Evening when the number was about 600.'),
            see({ said: '^[Nn]ight|^[Dd]ay', not: true }, 'In the evening the board said another word too.'),
          ],
          pass: 'Three answers from two questions. Slide from Bright to Dark and watch the words.',
          answer: words,
        },
      ],
    },
    {
      kind: 'challenge',
      say: 'Your turn. Make a light with **three levels**. Above 700 it is night: the LED is fully on. From 300 to 700 it is evening: the LED is dim. Below 300 it is day: the LED is off.',
      pieces: [
        { code: 'darkness > 700', does: 'Asks: is it night?' },
        { code: 'darkness > 300', does: 'Asks: is it darker than day?' },
        { code: 'else if (question) { }', does: 'One more question, for when the first answer was no.' },
        { code: 'analogWrite(LED, 255);', does: 'The LED is fully on. A smaller number is dimmer: 50 is dim, 0 is off.' },
      ],
      checks: [
        set({ 'ldr1.light': 0 }), wait(1), see(lit('led1'), 'The LED was off at night.'), see(full('led1'), 'The LED was not fully on at night.'),
        set({ 'ldr1.light': 1 }), wait(1), see(dark('led1'), 'The LED was still on during the day.'),
        set({ 'ldr1.light': lightFor(500) }), wait(1), see(lit('led1'), 'The LED was off in the evening. It should be dim.'),
        see({ part: 'led1', key: 'bright', below: 0.45 }, 'In the evening the LED was as bright as at night. It should be dim.'),
        set({ 'ldr1.light': lightFor(800) }), wait(1), see(full('led1'), 'The LED was still dim when the number was about 800.'),
        set({ 'ldr1.light': lightFor(200) }), wait(1), see(dark('led1'), 'The LED was still on when the number was about 200.'),
      ],
      hints: hints(
        { say: 'You need one choice with three answers. You wrote one like it for the words Night, Evening and Day.', point: at('The choice is made here', { line: 'darkness > LIMIT' }) },
        { say: '`digitalWrite` only knows on and off. Which word sets how bright an LED is? Its numbers go from 0 to 255.', point: at('This line can only turn it on', { line: 'LED, HIGH' }) },
        { say: 'Use `if (darkness > 700)`, then `else if (darkness > 300)`, then `else`. Put `analogWrite` in each, with 255, 50 and 0.', point: at('Change this question', { line: 'darkness > LIMIT' }) },
      ),
      pass: 'You did it! Night, evening and day each have their own light.',
      answer: { code: levels },
    },
  ],
}
