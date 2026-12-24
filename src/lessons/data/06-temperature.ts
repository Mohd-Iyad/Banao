import type { Lesson } from '../types'
import { add, at, dark, h, hints, led, lit, plug, project, resistor, see, set, swap, u, vary, wait, withTasks } from './helpers'

const CODE = `#include <DHT.h>

const int SENSOR = 2;
const int LED = 13;
DHT dht(SENSOR, DHT11);

void setup() {
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
  dht.begin();
}

void loop() {
  float temp = dht.readTemperature();
  float damp = dht.readHumidity();
  Serial.println(temp);
  Serial.println(damp);
  if (temp > 30) {
    digitalWrite(LED, HIGH);
  } else {
    digitalWrite(LED, LOW);
  }
  delay(2000);
}
`
const start = project('Temperature and humidity', CODE, [
  plug('dht11', 'dht1', ['g10', 'g9', 'g8']), resistor('r1', 'h15', 'h20'), led('led1', 'g20', 'g19'),
], [[u('GND.2'), h('j19')], [u('13'), h('j15')]])
const tasks = [
  add('Give the sensor electricity. Connect **5V** on the board to its leg **VCC**.', u('5V'), h('j10'), 'Click 5V here'),
  add('Give the electricity a way back. Connect **GND** on the board to the leg **GND** of the sensor.', u('GND.1'), h('j8'), 'Click GND here'),
  add('Let the board hear the sensor. Connect **pin 2** to the leg **DATA**. Both numbers come down this one wire.', u('2'), h('j9'), 'Click pin 2 here'),
]
const done = withTasks(start, tasks)

const cooler = swap(CODE, 'temp > 30', 'temp > 26')
const nice = swap(cooler, '  delay(2000);', '  if (temp > 18 && temp < 26) {\n    Serial.println("Nice");\n  }\n  delay(2000);')
const inside = swap(nice, '  delay(2000);', '  if (temp < 5 || temp > 40) {\n    Serial.println("Stay inside");\n  }\n  delay(2000);')
const fan = swap(CODE, 'if (temp > 30) {', 'if (temp > 30 || damp > 70) {')

export const temperature: Lesson = {
  id: 'temperature', kind: 'lesson', n: 6, title: 'Temperature and humidity', about: 'Measure the air around you', shows: ['dht11'],
  teaches: ['include', 'DHT', 'DHT11', 'float', 'readTemperature', 'readHumidity', '&&', '||'],
  start,
  steps: [
    {
      kind: 'predict',
      ask: 'The blue sensor feels two things: how warm the air is, and how much water is in it. Water in the air is called **humidity**. When is humidity high?',
      choices: ['In a bathroom after a hot shower', 'In a dry desert', 'In a freezer'], answer: 0,
      why: 'A hot shower fills the air with tiny drops of water. The sensor calls that high humidity.',
      look: [at('Air sensor', { part: 'dht1' })],
    },
    { kind: 'build', intro: 'Three wires are missing. The names are printed next to the legs of the sensor.', tasks },
    {
      kind: 'run',
      say: 'Click **Run**.', then: 'In **Sensors and controls**, slide the **Temperature** above 30 and watch the LED. The sensor is slow, so wait a moment.',
      until: { all: [{ control: 'dht1.temp', above: 30 }, lit('led1')] },
      point: at('Slide the temperature up', { el: 'control:dht1.temp' }),
      pass: 'Above 30 degrees the warning LED comes on.',
    },
    {
      kind: 'measure',
      say: 'Look at the Serial monitor. The first number is the temperature, the second is the humidity. Slide the **Humidity** above 70 and find the number that changes.',
      until: { all: [{ control: 'dht1.hum', above: 70 }, { said: '^(7[1-9]|[89]\\d)\\.\\d\\d\\s*$' }] },
      point: at('Slide the humidity up', { el: 'control:dht1.hum' }), also: { el: 'serial' },
      pass: 'You read a sensor. Humidity goes from 0 to 100, in percent. More than 70 feels sticky.',
    },
    {
      kind: 'read',
      parts: [
        { at: { line: 'DHT.h' }, label: 'Borrows code', say: ['This sensor speaks a difficult language. Somebody already wrote code that understands it.', 'Ready-made code is called a **library**. `#include` borrows it.'] },
        { at: { line: 'DHT dht' }, label: 'Names the sensor', say: ['This line makes a helper called `dht`. It says which pin the sensor is on, and which kind it is: a `DHT11`.', '`dht.begin()` in setup wakes the sensor up.'] },
        { at: { line: 'float temp', to: 'float damp' }, label: 'Asks for numbers', say: ['`dht.readTemperature()` gives the temperature in degrees. `dht.readHumidity()` gives the humidity.', '`int` can only hold whole numbers. `float` can hold numbers with a point, such as 24.50.'] },
        { at: { line: 'temp > 30' }, label: 'Asks a question', say: ['You know this from the night light. Is it warmer than 30? Then the LED turns on.'] },
        { at: { line: 'delay' }, label: 'Lets it rest', say: ['This sensor needs about two seconds between readings. So we wait 2000.'] },
      ],
      quiz: {
        ask: 'Which box can hold the number 24.5?', choices: ['An int box', 'A float box', 'Both'], answer: 1,
        right: 'Yes! float is for numbers with a point.', wrong: 'Not quite. An int box holds only whole numbers, so 24.5 would become 24.',
        point: at('Look at the first word', { line: 'float temp' }),
      },
    },
    {
      kind: 'fix',
      broken: { project: vary(done, { wire: ['w5', u('3'), h('j9')] }) },
      say: 'We changed one thing. The Serial monitor now says `nan`. That is short for **not a number**: the board gets no answer. Find out why, and put it right.',
      checks: [
        set({ 'dht1.temp': 21, 'dht1.hum': 44 }), wait(1.5), see({ said: '^21' }, 'The board still does not print the right temperature.'), see({ said: '^44' }, 'The board still does not print the right humidity.'),
        set({ 'dht1.temp': 38 }), wait(3), see(lit('led1'), 'The LED did not come on when it was hot.'),
      ],
      hints: hints(
        { say: 'The sensor has electricity. Look at the wire that carries its answer.', point: at('The answer wire starts here', { ref: h('j9') }) },
        { say: 'Which pin does the code name for the sensor? Follow the wire to the board. Is it the same pin?', point: at('Look at this line', { line: 'SENSOR =' }) },
        { say: 'The wire is on pin **3**, but the code listens to pin **2**. Move the wire to pin 2, or change the number in the code.', point: at('This end of the wire', { ref: u('3') }) },
      ),
      pass: 'Fixed. When you see nan, check the wire of the sensor first.',
      answer: { project: done },
    },
    {
      kind: 'change',
      edits: [
        {
          say: 'Warn a little earlier. Change `30` to `26`, then click **Run** and try 28 degrees.',
          point: at('Change the number here', { line: 'temp > 30' }),
          checks: [
            set({ 'dht1.temp': 28 }), wait(1.5), see(lit('led1'), 'The LED was still off at 28 degrees.'),
            set({ 'dht1.temp': 24 }), wait(3), see(dark('led1'), 'The LED was on at 24 degrees. That is too early.'),
          ],
          pass: 'The warning now comes above 26 degrees.',
          answer: cooler,
        },
        {
          say: 'New sign: `&&`. It means **and**. Both questions must be yes. Type this above `delay`, then click **Run**.',
          example: 'if (temp > 18 && temp < 26) {\n  Serial.println("Nice");\n}',
          point: at('Type above this line', { line: 'delay' }),
          checks: [
            set({ 'dht1.temp': 22 }), wait(1.5), see({ said: '[A-Za-z]{3}' }, 'No word was printed at 22 degrees.'),
            set({ 'dht1.temp': 35 }), wait(3), set({}), wait(2.6), see({ said: '[A-Za-z]{3}', not: true }, 'The word was printed at 35 degrees too. That is too hot to be nice.'),
            set({ 'dht1.temp': 10 }), wait(3), set({}), wait(2.6), see({ said: '[A-Za-z]{3}', not: true }, 'The word was printed at 10 degrees too. That is too cold to be nice.'),
          ],
          pass: 'Nice means warmer than 18 **and** cooler than 26. One yes is not enough.',
          answer: nice,
        },
        {
          say: 'New sign: `||`. It means **or**. One yes is enough. Find the `|` key near Enter and press it twice. Type this above `delay`, then click **Run**.',
          example: 'if (temp < 5 || temp > 40) {\n  Serial.println("Stay inside");\n}',
          point: at('Type above this line', { line: 'delay' }),
          checks: [
            set({ 'dht1.temp': 2 }), wait(1.5), see({ said: '[Ss]tay' }, 'The board did not say Stay inside at 2 degrees.'),
            set({ 'dht1.temp': 45 }), wait(3), see({ said: '[Ss]tay' }, 'The board did not say Stay inside at 45 degrees.'),
            set({ 'dht1.temp': 22 }), wait(3), set({}), wait(2.6), see({ said: '[Ss]tay', not: true }, 'The board said Stay inside at 22 degrees.'),
          ],
          pass: 'Too cold **or** too hot: both make the board speak.',
          answer: inside,
        },
      ],
    },
    {
      kind: 'challenge',
      say: 'Your turn. The LED tells you to switch on a fan. It must light when the air is **hot, damp, or both**. Hot is more than 30 degrees. Damp is more than 70 percent.',
      pieces: [
        { code: 'temp > 30', does: 'Asks: is it hot?' },
        { code: 'damp > 70', does: 'Asks: is the air damp?' },
        { code: '||', does: 'Means **or**. Put it between two questions. One yes is enough.' },
      ],
      checks: [
        set({ 'dht1.temp': 22, 'dht1.hum': 45 }), wait(1.5), see(dark('led1'), 'The LED was on when the air was cool and dry.'),
        set({ 'dht1.temp': 33, 'dht1.hum': 45 }), wait(3), see(lit('led1'), 'The LED was off at 33 degrees. That is hot, even when the air is dry.'),
        set({ 'dht1.temp': 22, 'dht1.hum': 75 }), wait(3), see(lit('led1'), 'The LED was off at 75 percent. That is damp, even when the air is cool.'),
        set({ 'dht1.temp': 35, 'dht1.hum': 85 }), wait(3), see(lit('led1'), 'The LED was off when the air was hot and damp.'),
        set({ 'dht1.temp': 28, 'dht1.hum': 65 }), wait(3), see(dark('led1'), 'The LED was on at 28 degrees and 65 percent. That is not hot and not damp.'),
      ],
      hints: hints(
        { say: 'Look at the question that switches the LED. It only asks about the temperature.', point: at('Look at this question', { line: 'temp > 26' }) },
        { say: 'Click Run, and make all four kinds of air with the sliders in **Sensors and controls**. When should the LED be on? Is one yes enough, or do you need both?', point: at('This sensor feels the air', { part: 'dht1' }) },
        { say: 'One yes is enough, so use `||`. Ask `if (temp > 30 || damp > 70)`.', point: at('Change this question', { line: 'temp > 26' }) },
      ),
      pass: 'You did it! One LED now listens to two numbers.',
      answer: { code: fan },
    },
  ],
}
