import type { Lesson } from '../types'
import { add, at, button, dark, e, ESP32, h, hints, led, lit, project, resistor, see, set, swap, wait, withTasks } from './helpers'

const CODE = `#include <WiFi.h>

const int LED = 4;
const int BUTTON = 18;

void setup() {
  pinMode(LED, OUTPUT);
  pinMode(BUTTON, INPUT);
  Serial.begin(115200);
  WiFi.begin("Banao-WiFi", "practice");
  while (WiFi.status() != WL_CONNECTED) {
    Serial.println("Waiting");
    delay(300);
  }
  Serial.println("Joined");
  digitalWrite(LED, HIGH);
}

void loop() {
  if (digitalRead(BUTTON) == HIGH) {
    Serial.println(WiFi.localIP());
    delay(500);
  }
}
`
const start = project('Join the Wi-Fi', CODE, [
  resistor('r1', 'h13', 'h18'), led('led1', 'g18', 'g17', 'green'), button('btn1', 21), resistor('r2', 'h23', 'h28', 10000),
], [[e('3V3'), h('tp8')], [e('GND.2'), h('tn9')], [h('tn15'), h('j17')], [h('tp18'), h('j21')], [h('tn24'), h('j28')]], ESP32)
const tasks = [
  add('Let the board switch the status light. Connect **pin 4** to the **resistor of the green LED**.', e('4'), h('j13'), 'Click pin 4 here'),
  add('Let the board feel the button. Connect **pin 18** to the **right side** of the button.', e('18'), h('j23'), 'Click pin 18 here'),
]
const done = withTasks(start, tasks)

const blinks = swap(CODE, '    delay(300);', '    digitalWrite(LED, HIGH);\n    delay(150);\n    digitalWrite(LED, LOW);\n    delay(150);')
const leaves = swap(blinks, '    Serial.println(WiFi.localIP());', '    Serial.println(WiFi.localIP());\n    WiFi.disconnect();')
const honest = swap(leaves, 'void loop() {', 'void loop() {\n  if (WiFi.status() == WL_CONNECTED) {\n    digitalWrite(LED, HIGH);\n  } else {\n    digitalWrite(LED, LOW);\n  }')
const ADDRESS = { said: '192\\.168\\.\\d+\\.\\d+' }

export const wifi: Lesson = {
  id: 'wifi', kind: 'lesson', n: 18, title: 'Join the Wi-Fi', about: 'Take your board online', shows: ['esp32', 'button'],
  teaches: ['WiFi', 'status', 'WL_CONNECTED', 'localIP', 'disconnect'],
  start,
  steps: [
    {
      kind: 'predict',
      ask: 'The ESP32 has a radio inside, so it can join a Wi-Fi. The green LED goes on when the board has joined. When does it light up after you click Run?',
      choices: ['At once', 'After about 2 seconds', 'Only when I press the button'], answer: 1,
      why: 'The board must find the Wi-Fi and say the password first. That takes a moment. Let us build it.',
      look: [at('ESP32', { part: 'esp' }), at('Status light', { part: 'led1' }), at('Button', { part: 'btn1' })],
    },
    {
      kind: 'build',
      intro: 'Banao has its own **practice Wi-Fi**, with the name Banao-WiFi. It is not a real network, and this lesson sends nothing to the internet. A real ESP32 uses the same code to join the Wi-Fi at your home.',
      tasks,
    },
    {
      kind: 'run',
      say: 'Click **Run**.', then: 'Watch the Serial monitor and the green LED.',
      until: { all: [{ said: 'Joined' }, lit('led1')] },
      point: at('Watch this light', { part: 'led1' }),
      pass: 'Your board is on the practice Wi-Fi.',
    },
    {
      kind: 'measure',
      say: 'Every machine on a Wi-Fi has an address. Hold the button for a moment, and find the four numbers in the Serial monitor.',
      until: { all: [{ control: 'btn1.down', is: true }, ADDRESS] },
      point: at('Hold this button', { part: 'btn1' }), also: { el: 'serial' },
      pass: 'This is the **IP address** of your board. Other machines on the same Wi-Fi can find it there.',
    },
    {
      kind: 'read',
      parts: [
        { at: { line: '#include' }, label: 'Help for the radio', say: ['`WiFi` is a library that comes with every ESP32. It works the radio for you.'] },
        { at: { line: 'WiFi.begin' }, label: 'Name and password', say: ['`WiFi.begin` starts to join. First comes the **name** of the Wi-Fi, then the **password**.', 'At home you write your own. Never show a program to others while your real password is in it.'] },
        { at: { line: 'while', to: 'delay' }, label: 'Waits for the radio', say: ['`WiFi.status()` tells how it is going. `WL_CONNECTED` means joined.', '`!=` means is not. So this part goes round and round **as long as** the board has not joined.'] },
        { at: { line: 'Joined', to: 'LED, HIGH' }, label: 'Tells everybody', say: ['The code comes to these lines only when the board has joined. The LED is your status light.'] },
        { at: { line: 'WiFi.localIP' }, label: 'Asks for the address', say: ['`WiFi.localIP()` gives the address of the board. The Wi-Fi chose it when the board joined.'] },
      ],
      quiz: {
        ask: 'The password at your home is wrong in the code. What will a real board do with this program?', choices: ['Join with no password', 'Print Waiting again and again', 'Print Joined after 2 seconds'], answer: 1,
        right: 'Yes! It never joins, so it never gets out of the waiting part.', wrong: 'Not quite. The board stays in the waiting part until it has joined.',
        point: at('Look at this question', { line: 'while' }),
      },
    },
    {
      kind: 'fix',
      broken: { code: swap(CODE, 'Banao-WiFi', 'Banao-Wifi') },
      say: 'We changed one thing. The board waits and waits, and never joins. The name of the Wi-Fi is Banao-WiFi. Find out why, and put it right.',
      checks: [wait(4), see({ said: 'Joined' }, 'The board had not joined the Wi-Fi after 4 seconds.'), see(lit('led1'), 'The status light was off after 4 seconds.')],
      hints: hints(
        { say: 'The Serial monitor says only Waiting. Which line tells the board where to join?', point: at('Look at the Serial monitor', { el: 'serial' }) },
        { say: 'Read the name letter by letter. Big and small letters are not the same for a Wi-Fi.', point: at('Read this name', { line: 'WiFi.begin' }) },
        { say: 'The name must be `Banao-WiFi`, with a big **F**.', point: at('Change one letter here', { line: 'WiFi.begin' }) },
      ),
      pass: 'Fixed. One wrong letter in the name is the most common Wi-Fi fault.',
      answer: { project: done, code: CODE },
    },
    {
      kind: 'change',
      edits: [
        {
          say: 'Let the light **blink** while the board waits. Put these lines in place of `delay(300);`. Then click **Run**.',
          example: 'digitalWrite(LED, HIGH);\ndelay(150);\ndigitalWrite(LED, LOW);\ndelay(150);',
          point: at('Change this line', { line: 'delay(300)' }),
          checks: [
            wait(1.5), see({ blinks: 'led1', atLeast: 2 }, 'The light did not blink while the board was waiting.'),
            wait(2), see({ said: 'Joined' }, 'The board no longer joins the Wi-Fi.'),
            set({}), wait(1), see(lit('led1'), 'The light did not stay on after the board had joined.'), see({ blinks: 'led1', atMost: 0 }, 'The light still blinks after the board has joined.'),
          ],
          pass: 'Many real machines show it like this: blinking means joining, on means joined.',
          answer: blinks,
        },
        {
          say: 'New word: `disconnect`. It makes the board leave the Wi-Fi. Type this under the line that prints the address, and click **Run**. Then press the button two times.',
          example: 'WiFi.disconnect();',
          point: at('Type under this line', { line: 'WiFi.localIP' }),
          checks: [
            wait(3.5), set({ 'btn1.down': true }), wait(0.2), set({ 'btn1.down': false }), wait(0.8),
            set({ 'btn1.down': true }), wait(0.2), see({ said: '\\d+\\.\\d+' }, 'The second press did not print an address.'), see({ said: '^0\\.0\\.0\\.0' }, 'After the first press, the board was still on the Wi-Fi.'),
          ],
          pass: 'After the first press the address is 0.0.0.0. That means: no Wi-Fi. But look at the green light!',
          answer: leaves,
        },
      ],
    },
    {
      kind: 'challenge',
      say: 'Your turn. The board has left the Wi-Fi, but the green light is still on. Make it an **honest** light: on while the board is on the Wi-Fi, and off when it has left.',
      pieces: [
        { code: 'if (WiFi.status() == WL_CONNECTED) { }', does: 'Asks: is the board on the Wi-Fi now?' },
        { code: 'else { }', does: 'Goes after the question. Its lines run only for no.' },
        { code: 'digitalWrite(LED, HIGH);', does: 'The green light goes on. With `LOW` it goes off.' },
      ],
      checks: [
        wait(4), see(lit('led1'), 'The board had joined, but the light was off.'),
        set({}), wait(1), see(lit('led1'), 'The light did not stay on while the board was on the Wi-Fi.'), see({ blinks: 'led1', atMost: 0 }, 'The light blinked while the board was on the Wi-Fi.'),
        set({ 'btn1.down': true }), wait(0.3), see(ADDRESS, 'The button no longer prints the address.'),
        set({ 'btn1.down': false }), wait(1.5), see(dark('led1'), 'The board had left the Wi-Fi, but the light was still on.'),
      ],
      hints: hints(
        { say: 'The light is switched on one time, in `setup`. Who looks after it later?', point: at('This part repeats', { line: 'void loop' }) },
        { say: 'In `loop`, ask the board again and again whether it is on the Wi-Fi. You know the words from the `while` line.', point: at('The words are here', { line: 'while' }) },
        { say: 'Ask `if (WiFi.status() == WL_CONNECTED)`. For yes, switch the LED on. For `else`, switch it off.', point: at('Type under this line', { line: 'void loop' }) },
      ),
      pass: 'You did it! You can trust this light, and you finished all the lessons.',
      answer: { code: honest },
    },
  ],
}
