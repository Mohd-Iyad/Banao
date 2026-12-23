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
  add('Connect the light sensor: **A0** to hole **j2**.', u('A0'), h('j2'), 'Click A0 here'),
  add('Connect the air sensor: **pin 2** to hole **j10**.', u('2'), h('j10'), 'Click pin 2 here'),
  add('Connect the LED: **pin 13** to hole **j15**.', u('13'), h('j15'), 'Click pin 13 here'),
  add('Connect the buzzer: **pin 8** to hole **j26**.', u('8'), h('j26'), 'Click pin 8 here'),
]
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
      say: 'Click **Run**. The code only shows two numbers for now: first the darkness, then the temperature.', then: 'Make the room **bright** and **hotter than 30 degrees**. Watch both numbers.',
      until: { all: [{ control: 'ldr1.light', above: 0.75 }, { control: 'dht1.temp', above: 30 }, { said: '^(3[1-9]|[45]\\d)\\.' }] },
      point: at('Slide both sensors', { refs: [h('g3'), h('g10')] }),
      pass: 'Both sensors work. Remember: when it is bright, the first number is small.',
    },
    {
      kind: 'challenge',
      say: 'Turn on the LED **and** the buzzer only when the room is bright and hot **at the same time**. Bright means that the darkness is below 300. Hot means more than 30 degrees.',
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
        { say: 'Both answers are in boxes: `darkness` and `temp`. Your question goes after both of them.', point: at('Type under these lines', { line: 'float temp', to: 'println' }) },
        { say: 'Try all four kinds of room with the sliders. In how many of them should the alarm sound? Which sign means and?', point: at('Look at the numbers', { el: 'serial' }) },
        { say: 'Ask `if (darkness < 300 && temp > 30)`. For yes, turn on the LED and use `tone`. In `else`, turn off the LED and use `noTone`.', point: at('Type under these lines', { line: 'float temp', to: 'println' }) },
      ),
      pass: 'You did it! Two yes answers, one alarm. Time to close the curtain.',
      answer: { code: answer },
    },
  ],
}
