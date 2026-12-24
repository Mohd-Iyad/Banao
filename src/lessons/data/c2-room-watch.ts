import type { Lesson } from '../types'
import { add, at, dark, h, hints, led, lightFor, lit, plug, project, quiet, resistor, see, set, sounds, swap, u, wait } from './helpers'

const CODE = `#include <DHT.h>

const int LIGHT = A0;
const int LED = 13;
const int BUZZER = 8;
DHT dht(2, DHT11);

void setup() {
  pinMode(LED, OUTPUT);
  pinMode(BUZZER, OUTPUT);
  Serial.begin(9600);
  dht.begin();
}

void loop() {
  int darkness = analogRead(LIGHT);
  Serial.println(darkness);
  float temp = dht.readTemperature();
  Serial.println(temp);
  delay(500);
}
`
const start = project('Room Watch', CODE, [
  plug('ldr', 'ldr1', ['g5', 'g4', 'g3', 'g2']), plug('dht11', 'dht1', ['g11', 'g10', 'g9']),
  resistor('r1', 'h15', 'h20'), led('led1', 'g20', 'g19'), plug('buzzer', 'buz1', ['g26', 'g23']),
], [[u('5V'), h('tp14')], [u('GND.1'), h('tn15')], [h('tp5'), h('j5')], [h('tn4'), h('j4')], [h('tp10'), h('j11')], [h('tn8'), h('j9')], [h('tn16'), h('j19')], [h('tn20'), h('j23')]])
const tasks = [
  add('Let the board read the light. Connect **A0** to the leg **AO** of the light sensor.', u('A0'), h('j2'), 'Click A0 here'),
  add('Let the board read the air. Connect **pin 2** to the leg **DATA** of the air sensor.', u('2'), h('j10'), 'Click pin 2 here'),
  add('Let the board switch the LED. Connect **pin 13** to its **resistor**.', u('13'), h('j15'), 'Click pin 13 here'),
  add('Let the board make a sound. Connect **pin 8** to the **+ leg** of the buzzer.', u('8'), h('j26'), 'Click pin 8 here'),
]
const bright = swap(CODE, '  delay(500);', `  if (darkness < 300) {
    digitalWrite(LED, HIGH);
  } else {
    digitalWrite(LED, LOW);
  }
  delay(500);`)
const answer = swap(CODE, '  delay(500);', `  if (darkness < 300 && temp > 30) {
    digitalWrite(LED, HIGH);
    tone(BUZZER, 1000);
  } else {
    digitalWrite(LED, LOW);
    noTone(BUZZER);
  }
  delay(500);`)
const calm = { all: [dark('led1'), quiet('buz1')] }

export const roomWatch: Lesson = {
  id: 'room-watch', kind: 'challenge', n: 2, title: 'Room Watch', about: 'Warn when two things happen at once', shows: ['dht11', 'ldr'], teaches: [],
  start,
  steps: [
    { kind: 'build', intro: 'Strong sun makes a hot room even hotter. This circuit will tell you when to close the curtain. Connect the four signal wires.', tasks },
    {
      kind: 'run',
      say: 'Click **Run**. The code only shows two numbers for now: first the darkness, then the temperature.', then: 'In **Sensors and controls**, make the room **bright** and **hotter than 30 degrees**. Watch both numbers.',
      until: { all: [{ control: 'ldr1.light', above: 0.75 }, { control: 'dht1.temp', above: 30 }, { said: '^(3[1-9]|[45]\\d)\\.' }] },
      point: at('Move the sliders here', { el: 'sensors' }),
      pass: 'Both sensors work. Remember: when it is bright, the first number is small.',
    },
    {
      kind: 'read',
      parts: [
        { at: { line: 'int darkness', to: 'println' }, label: 'How dark is it?', say: ['`analogRead` measures the light sensor. The box `darkness` keeps the number, and the next line prints it.', 'A bigger number means a darker room. A bright room gives a small number.'] },
        { at: { line: 'float temp', to: 'println' }, label: 'How hot is it?', say: ['The air sensor answers in degrees. `float` makes a box for numbers with a point, such as 24.5.'] },
        { at: { line: 'delay' }, label: 'A short rest', say: ['The board waits for half a second, and then `loop` starts again. So both numbers are always fresh.', 'Nothing here uses the LED or the buzzer yet. You will add that.'] },
      ],
      quiz: {
        ask: 'The sun shines into the room. What is in the box `darkness`?', choices: ['A small number', 'A big number', 'The temperature'], answer: 0,
        right: 'Yes! Bright means a small number.', wrong: 'Not quite. The number says how dark it is.',
        point: at('This line fills the box', { line: 'int darkness' }),
      },
    },
    {
      kind: 'change',
      edits: [
        {
          say: 'Start with one question: is it bright? Below 300 means bright. Type these lines above `delay(500);`, then click **Run** and move the light slider.',
          example: 'if (darkness < 300) {\n  digitalWrite(LED, HIGH);\n} else {\n  digitalWrite(LED, LOW);\n}',
          point: at('Type above this line', { line: 'delay' }),
          checks: [
            set({ 'ldr1.light': 0.95 }), wait(1.4), see(lit('led1'), 'The room was bright, but the LED was off.'),
            set({ 'ldr1.light': 0.1 }), wait(1.4), see(dark('led1'), 'The room was dark, but the LED was on.'),
          ],
          pass: 'The LED now knows if the room is bright. It does not know if the room is hot.',
          answer: bright,
        },
      ],
    },
    {
      kind: 'challenge',
      say: 'Now add the heat. The alarm must come on only when the room is bright **and** hotter than 30 degrees. Let the **buzzer** sound together with the LED.',
      pieces: [
        { code: 'temp > 30', does: 'Asks: is the room hotter than 30 degrees?' },
        { code: '&&', does: 'Means **and**. Put it between two questions. Both answers must be yes.' },
        { code: 'tone(BUZZER, 1000);', does: 'The buzzer sounds.' },
        { code: 'noTone(BUZZER);', does: 'The buzzer is silent.' },
      ],
      checks: [
        set({ 'ldr1.light': 0.1, 'dht1.temp': 24 }), wait(1.4), see(calm, 'The alarm was on when the room was dark and cool.'),
        set({ 'ldr1.light': 0.95 }), wait(1.2), see(calm, 'The alarm was on when the room was bright but cool.'),
        set({ 'dht1.temp': 36 }), wait(3), see(lit('led1'), 'The room was bright and hot, but the LED was off.'), see(sounds('buz1'), 'The room was bright and hot, but the buzzer was silent.'),
        set({ 'ldr1.light': 0.1 }), wait(1.2), see(calm, 'The alarm was on when the room was hot but dark.'),
        set({ 'ldr1.light': lightFor(400) }), wait(1.2), see(calm, 'The alarm was on when the darkness was about 400. That is not bright enough.'),
        set({ 'ldr1.light': lightFor(200) }), wait(1.2), see({ all: [lit('led1'), sounds('buz1')] }, 'The alarm was off when the darkness was about 200 and the room was hot.'),
        set({ 'dht1.temp': 28 }), wait(3), see(calm, 'The alarm was on at 28 degrees. That is not hot enough.'),
      ],
      hints: hints(
        { say: 'The temperature is already in the box `temp`. Your question can ask about two boxes at once.', point: at('Make this question longer', { line: 'darkness < 300' }) },
        { say: 'Click Run, and make all four kinds of room with the sliders in **Sensors and controls**. In how many of them should the alarm sound? Which sign means and?', point: at('Look at the numbers', { el: 'serial' }) },
        { say: 'Ask `if (darkness < 300 && temp > 30)`. Under the line that turns the LED on, add `tone(BUZZER, 1000);`. In `else`, add `noTone(BUZZER);`.', point: at('Change these lines', { line: 'darkness < 300', to: 'LOW' }) },
      ),
      pass: 'You did it! Two yes answers, one alarm. Time to close the curtain.',
      answer: { code: answer },
    },
  ],
}
