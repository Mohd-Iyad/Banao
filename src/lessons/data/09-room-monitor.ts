import type { Lesson } from '../types'
import { add, at, dark, h, hints, led, lit, plug, project, quiet, resistor, see, set, sounds, swap, u, vary, wait, withTasks } from './helpers'

const CODE = `#include <DHT.h>

const int LIGHT = A0;
const int LED = 13;
const int BUZZER = 8;
const int LIMIT = 500;
DHT dht(2, DHT11);

void setup() {
  pinMode(LED, OUTPUT);
  pinMode(BUZZER, OUTPUT);
  Serial.begin(9600);
  dht.begin();
}

void loop() {
  int darkness = analogRead(LIGHT);
  float temp = dht.readTemperature();
  float damp = dht.readHumidity();
  Serial.print("Darkness: ");
  Serial.print(darkness);
  Serial.print("  Temperature: ");
  Serial.print(temp);
  Serial.print("  Humidity: ");
  Serial.println(damp);
  if (darkness > LIMIT) {
    digitalWrite(LED, HIGH);
  } else {
    digitalWrite(LED, LOW);
  }
  delay(500);
}
`
const start = project('Smart room monitor', CODE, [
  plug('ldr', 'ldr1', ['g5', 'g4', 'g3', 'g2']), plug('dht11', 'dht1', ['g11', 'g10', 'g9']),
  resistor('r1', 'h15', 'h20'), led('led1', 'g20', 'g19'), plug('buzzer', 'buz1', ['g26', 'g23']),
], [[u('5V'), h('tp14')], [u('GND.1'), h('tn15')], [h('tp5'), h('j5')], [h('tn4'), h('j4')], [h('tp10'), h('j11')], [h('tn8'), h('j9')], [h('tn16'), h('j19')], [h('tn20'), h('j23')], [u('13'), h('j15')]])
const tasks = [
  add('Let the board read the light. Connect **A0** to the leg **AO** of the light sensor.', u('A0'), h('j2'), 'Click A0 here'),
  add('Let the board read the air. Connect **pin 2** to the leg **DATA** of the air sensor.', u('2'), h('j10'), 'Click pin 2 here'),
  add('Let the board make a sound. Connect **pin 8** to the **+ leg** of the buzzer.', u('8'), h('j26'), 'Click pin 8 here'),
]
const done = withTasks(start, tasks)

const degrees = swap(CODE, '  Serial.print(temp);', '  Serial.print(temp);\n  Serial.print(" C");')
const warns = swap(degrees, '  Serial.print("Darkness: ");', '  if (temp > 30) {\n    Serial.print("HOT! ");\n  }\n  Serial.print("Darkness: ");')
const alarm = swap(warns, '  delay(500);', '  if (temp > 35 || damp > 80) {\n    tone(BUZZER, 1000);\n  } else {\n    noTone(BUZZER);\n  }\n  delay(500);')

export const roomMonitor: Lesson = {
  id: 'room-monitor', kind: 'lesson', n: 9, title: 'Smart room monitor', about: 'Put your sensors together', shows: ['dht11', 'ldr'],
  teaches: ['print'],
  start,
  steps: [
    {
      kind: 'predict',
      ask: 'Here is everything together: two sensors, an LED and a buzzer. It becomes dark in the room, and the temperature stays the same. What will change?',
      choices: ['Only the LED', 'Only the buzzer', 'The LED and the buzzer'], answer: 0,
      why: 'The LED listens to the light sensor. Each part of the code does its own job.',
      look: [at('Light sensor', { part: 'ldr1' }), at('Air sensor', { part: 'dht1' }), at('LED', { part: 'led1' })],
    },
    { kind: 'build', intro: 'The long rows marked **+** and **-** bring electricity to every part. Only the three signal wires are missing.', tasks },
    {
      kind: 'run',
      say: 'Click **Run**.', then: 'In **Sensors and controls**, slide **Light** to Dark. Watch the LED and the Serial monitor.',
      until: { all: [{ control: 'ldr1.light', below: 0.3 }, lit('led1')] },
      point: at('Slide this to Dark', { el: 'control:ldr1.light' }),
      pass: 'One board looks after two sensors at the same time.',
    },
    {
      kind: 'measure',
      say: 'Now change the air. Slide the **Temperature** above 30, and find it in the Serial monitor.',
      until: { all: [{ control: 'dht1.temp', above: 30 }, { said: 'Temperature: (3[1-9]|[45]\\d)' }] },
      point: at('Slide the temperature up', { el: 'control:dht1.temp' }), also: { el: 'serial' },
      pass: 'The names in each line tell you which number is which.',
    },
    {
      kind: 'read',
      parts: [
        { at: { line: 'LIGHT =', to: 'DHT dht' }, label: 'All the names', say: ['A bigger project has more names. They help you to read it.', 'You have seen every one of these lines before.'] },
        { at: { line: 'int darkness', to: 'float damp' }, label: 'Asks both sensors', say: ['First we ask every sensor and keep the answers in boxes.', 'Then the rest of the code can use them.'] },
        { at: { line: 'Darkness: ' }, label: 'A name, then a number', say: ['`Serial.print` shows something and **stays on the same line**.', 'So the name and the number come out next to each other.'] },
        { at: { line: 'println' }, label: 'Ends the line', say: ['`Serial.println` shows the last number and then starts a **new line**.', 'The letters `ln` are short for line.'] },
        { at: { line: 'darkness > LIMIT', to: 'LED, LOW' }, label: 'Chooses', say: ['This is your night light from lesson 4. Old code is useful in new projects.'] },
      ],
      quiz: {
        ask: 'What do `Serial.print("A");` and `Serial.println("B");` show?', choices: ['AB on one line', 'A and B on two lines', 'Only B'], answer: 0,
        right: 'Yes! print stays on the line, so B comes right after A.', wrong: 'Not quite. The new line comes after println, not after print.',
        point: at('print stays on the line', { line: 'Darkness: ' }),
      },
    },
    {
      kind: 'fix',
      broken: { project: vary(done, { wire: ['w11', u('3'), h('j10')] }), code: swap(CODE, 'darkness > LIMIT', 'darkness < LIMIT') },
      say: 'This time there are **two** mistakes: one in the wires and one in the code. Test each sensor by itself. Then put both right.',
      checks: [
        set({ 'dht1.temp': 21, 'dht1.hum': 44, 'ldr1.light': 1 }), wait(4), see({ said: 'Temperature: 21' }, 'The temperature is still not right in the Serial monitor.'),
        see(dark('led1'), 'The LED was on when the room was bright.'),
        set({ 'ldr1.light': 0 }), wait(2), see(lit('led1'), 'The LED was off when the room was dark.'),
        set({ 'dht1.temp': 33 }), wait(4), see({ said: 'Temperature: 33' }, 'The temperature in the Serial monitor did not change when the air became warmer.'),
      ],
      hints: hints(
        { say: 'Start with the numbers. The temperature says `nan`, so the board gets no answer from the air sensor.', point: at('Start with this sensor', { part: 'dht1' }) },
        { say: 'Which pin does the code name for the air sensor? Then slide **Light** and ask: is the LED on at the right time?', point: at('Look at this line', { line: 'DHT dht' }) },
        { say: 'Move the wire from pin **3** to pin **2**. Then change `<` to `>` in the question about `LIMIT`.', point: at('The question is here', { line: 'darkness < LIMIT' }) },
      ),
      pass: 'Fixed, both of them. Testing one thing at a time is how engineers find faults.',
      answer: { project: done, code: CODE },
    },
    {
      kind: 'change',
      edits: [
        {
          say: 'A number needs a unit. Show a **C** for degrees Celsius after the temperature. Type this line under `Serial.print(temp);`, then click **Run**.',
          example: 'Serial.print(" C");',
          point: at('Type after the temperature', { line: 'Temperature: ', to: 'Humidity: ' }),
          checks: [
            set({ 'dht1.temp': 25 }), wait(3), see({ said: '25(\\.\\d+)?\\s*C' }, 'There is no C after the temperature.'),
            see({ said: 'C\\s+Humidity' }, 'The line is broken in two. Use print, not println, so everything stays on one line.'),
          ],
          pass: 'Now everyone can read your monitor.',
          answer: degrees,
        },
        {
          say: 'A line can start with a warning, but only when it is needed. Type this above the line that prints `"Darkness: "`, then click **Run**.',
          example: 'if (temp > 30) {\n  Serial.print("HOT! ");\n}',
          point: at('Type above this line', { line: 'Darkness: ' }),
          checks: [
            set({ 'dht1.temp': 36 }), wait(4), see({ said: '[Hh][Oo][Tt].*Darkness' }, 'There was no HOT at the start of the line at 36 degrees.'),
            set({ 'dht1.temp': 22 }), wait(3), set({}), wait(2), see({ said: '[Hh][Oo][Tt]', not: true }, 'The board said HOT at 22 degrees.'),
          ],
          pass: 'The warning comes only when the air is hot.',
          answer: warns,
        },
      ],
    },
    {
      kind: 'challenge',
      say: 'Your turn. Add an **alarm**. The buzzer must sound when it is hotter than 35 degrees **or** damper than 80 percent. The LED must go on working as a night light.',
      pieces: [
        { code: 'temp > 35', does: 'Asks: is it too hot?' },
        { code: 'damp > 80', does: 'Asks: is the air too damp?' },
        { code: 'if (question || question) { }', does: '`||` means **or**. The lines between `{` and `}` run when one answer is yes.' },
        { code: 'tone(BUZZER, 1000);', does: 'The buzzer sounds.' },
        { code: 'noTone(BUZZER);', does: 'The buzzer is silent.' },
      ],
      checks: [
        set({ 'ldr1.light': 1, 'dht1.temp': 24, 'dht1.hum': 50 }), wait(1.4), see(quiet('buz1'), 'The buzzer sounded when the air was fine.'), see(dark('led1'), 'The LED was on when the room was bright.'),
        set({ 'dht1.temp': 40 }), wait(2.8), see(sounds('buz1'), 'The buzzer was silent at 40 degrees.'), see(dark('led1'), 'The LED changed when the air became hot. It should only listen to the light.'),
        set({ 'dht1.temp': 24 }), wait(2.8), see(quiet('buz1'), 'The buzzer did not stop when the air became cool again.'),
        set({ 'dht1.hum': 88 }), wait(2.8), see(sounds('buz1'), 'The buzzer was silent at 88 percent humidity.'),
        set({ 'dht1.hum': 72, 'dht1.temp': 33 }), wait(2.8), see(quiet('buz1'), 'The buzzer sounded at 33 degrees and 72 percent. That is too early.'),
        set({ 'ldr1.light': 0 }), wait(1.2), see(lit('led1'), 'The night light no longer comes on in the dark.'), see(quiet('buz1'), 'The buzzer sounded when it became dark. It should only listen to the air.'),
      ],
      hints: hints(
        { say: 'The buzzer needs its own question. Keep the one for the LED as it is.', point: at('Leave this question alone', { line: 'darkness > LIMIT' }) },
        { say: 'Click Run. In **Sensors and controls**, try 40 degrees with 50 percent, then 24 degrees with 88 percent. Both should make a sound. Which sign means or?', point: at('This sensor feels the air', { part: 'dht1' }) },
        { say: 'Above `delay`, ask `if (temp > 35 || damp > 80)`. For yes, use `tone(BUZZER, 1000);`. For `else`, use `noTone(BUZZER);`.', point: at('Type above this line', { line: 'delay' }) },
      ),
      pass: 'You did it! You built a real smart room, and you finished all nine lessons.',
      answer: { code: alarm },
    },
  ],
}
