import type { Lesson } from '../types'
import { add, at, button, dark, h, hints, led, lit, project, resistor, see, set, swap, u, wait, withTasks } from './helpers'

const CODE = `const int BUTTON = 2;
const int RED = 11;
const int GREEN = 12;
unsigned long last = 0;
int light = LOW;

void setup() {
  pinMode(BUTTON, INPUT);
  pinMode(RED, OUTPUT);
  pinMode(GREEN, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  if (millis() - last > 500) {
    last = millis();
    light = !light;
    digitalWrite(RED, light);
  }
  digitalWrite(GREEN, digitalRead(BUTTON));
}
`
const start = project('Do two things at once', CODE, [
  button('btn1', 2), resistor('r1', 'h4', 'h8', 10000),
  resistor('r2', 'h13', 'h17'), led('led1', 'g17', 'g16', 'red'), resistor('r3', 'h21', 'h25'), led('led2', 'g25', 'g24', 'green'),
], [[u('5V'), h('j2')], [u('GND.1'), h('j8')], [u('GND.2'), h('j16')], [u('GND.3'), h('j24')], [u('2'), h('j4')]])
const tasks = [
  add('Let the board switch the red LED. Connect **pin 11** to its **resistor**.', u('11'), h('j13'), 'Click pin 11 here'),
  add('Let the board switch the green LED. Connect **pin 12** to its **resistor**.', u('12'), h('j21'), 'Click pin 12 here'),
]
const done = withTasks(start, tasks)

const fast = swap(CODE, '> 500', '> 100')
const clock = swap(fast, '    digitalWrite(RED, light);', '    digitalWrite(RED, light);\n    Serial.println(millis() / 1000);')
const two = `const int RED = 11;
const int GREEN = 12;
unsigned long lastRed = 0;
unsigned long lastGreen = 0;
int red = LOW;
int green = LOW;

void setup() {
  pinMode(RED, OUTPUT);
  pinMode(GREEN, OUTPUT);
}

void loop() {
  if (millis() - lastRed > 500) {
    lastRed = millis();
    red = !red;
    digitalWrite(RED, red);
  }
  if (millis() - lastGreen > 200) {
    lastGreen = millis();
    green = !green;
    digitalWrite(GREEN, green);
  }
}
`
const press = (what: string) => [set({ 'btn1.down': true }), wait(0.15), see(lit('led2'), what), set({ 'btn1.down': false }), wait(0.15), see(dark('led2'), 'The green LED went off late after the button was let go.')]

export const twoThings: Lesson = {
  id: 'two-things', kind: 'lesson', n: 10, title: 'Do two things at once', about: 'Blink one LED and still feel the button', shows: ['led', 'button'],
  teaches: ['unsigned', 'millis', '!'],
  start,
  steps: [
    {
      kind: 'predict',
      ask: 'In lesson 1, `delay(1000)` made the board wait. What can the board do **during** a delay?',
      choices: ['Nothing at all', 'Feel a button', 'Change another LED'], answer: 0,
      why: 'During a delay the board only waits. It cannot even feel a button. This lesson shows a better way.',
      look: [at('Button', { part: 'btn1' }), at('Red LED', { part: 'led1' }), at('Green LED', { part: 'led2' })],
    },
    { kind: 'build', intro: 'The red LED will blink all the time. The green LED will copy the button. Both need a signal wire.', tasks },
    {
      kind: 'run',
      say: 'Click **Run**.', then: 'The red LED blinks. Press the button at any moment. Is the green LED ever late?',
      until: { all: [{ blinks: 'led1', atLeast: 2 }, { blinks: 'led2', atLeast: 2 }] },
      point: at('Press this a few times', { part: 'btn1' }),
      pass: 'Never late! The board blinks and feels the button at the same time.',
    },
    {
      kind: 'measure',
      say: 'Look at the voltage at pin 11 while you hold the button. Does the button change the blinking?',
      until: { all: [{ control: 'btn1.down', is: true }, { ref: u('11'), above: 4 }] },
      point: at('Hold this button', { part: 'btn1' }), also: { el: 'volts' },
      pass: 'The voltage goes on jumping between 0 and about 5 V. The button does not disturb it.',
    },
    {
      kind: 'read',
      parts: [
        { at: { line: 'unsigned long last' }, label: 'Remembers a time', say: ['This box stands **above** setup, so it keeps its number each time `loop` starts again.', '`unsigned long` is a box for very big numbers that are never below 0.'] },
        { at: { line: 'millis' }, label: 'Looks at the clock', say: ['`millis()` is a clock. It tells how many thousandths of a second have passed since the start.', 'Now, minus the last time, is how long we have waited. Is it more than 500? If not, the board goes on at once.'] },
        { at: { line: 'last = millis' }, label: 'Writes the time down', say: ['When it is time, we write down the new time. The next 500 start here.'] },
        { at: { line: 'light = !light', to: 'RED, light' }, label: 'Turns it over', say: ['`!` means **not**. If the light was on, it is now off. If it was off, it is now on.'] },
        { at: { line: 'GREEN, digitalRead' }, label: 'Never waits', say: ['The board gets to this line thousands of times each second. That is why the button is never late.'] },
      ],
      quiz: {
        ask: 'The clock says 1700, and `last` is 1400. Is it time to change the red LED?', choices: ['Yes', 'No, only 300 have passed'], answer: 1,
        right: 'Yes, you are right! 1700 minus 1400 is 300, and 300 is not more than 500.', wrong: 'Not quite. 1700 minus 1400 is 300. Is that more than 500?',
        point: at('The question is here', { line: 'millis' }),
      },
    },
    {
      kind: 'fix',
      broken: { project: done, code: swap(CODE, '  digitalWrite(GREEN, digitalRead(BUTTON));', '  digitalWrite(GREEN, digitalRead(BUTTON));\n  delay(400);') },
      say: 'We changed one thing. The green LED is now often late when you press the button. Find out why, and put it right.',
      checks: [
        wait(1.03), ...press('The button was pressed, but the green LED came on late.'), wait(0.4), ...press('The button was pressed, but the green LED came on late.'), wait(0.27), ...press('The button was pressed, but the green LED came on late.'),
        wait(4), see({ blinks: 'led1', atLeast: 2 }, 'The red LED does not blink any more.'),
      ],
      hints: hints(
        { say: 'The wires are fine. Something in the code makes the board wait.', point: at('Look at the code', { el: 'code' }) },
        { say: 'Choose the speed 1/10 and watch which line the board stands still on.', point: at('Slow it down here', { el: 'speed' }) },
        { say: 'There is a `delay(400);` at the end of loop. The board feels nothing during that time. Take the line out.', point: at('Take this line out', { line: 'delay' }) },
      ),
      pass: 'Fixed. One small delay slows everything down. With `millis` you do not need it.',
      answer: { code: CODE },
    },
    {
      kind: 'change',
      edits: [
        {
          say: 'Make the red LED blink five times as fast. Change `500` to `100`, then click **Run** and press the button.',
          point: at('Change the number here', { line: 'millis' }),
          checks: [
            wait(3), see({ blinks: 'led1', atLeast: 9 }, 'The red LED still blinks slowly.'), see({ blinks: 'led1', atMost: 20 }, 'The red LED blinks too fast to see well. Use 100.'),
            ...press('The button was pressed, but the green LED came on late.'),
          ],
          pass: 'Fast blinking, and the button is still never late.',
          answer: fast,
        },
        {
          say: 'The clock can tell you the time in seconds. Divide it by 1000. Type this under the line that changes the red LED, then click **Run**.',
          example: 'Serial.println(millis() / 1000);',
          point: at('Type under this line', { line: 'RED, light' }),
          checks: [wait(4.5), see({ said: '^3\\s*$' }, 'The seconds were not printed. After 3 seconds the board should print 3.'), see({ said: '^\\d{3,}\\s*$', not: true }, 'The numbers are very big. Divide by 1000 to get seconds.')],
          pass: 'A stopwatch! It started when you clicked Run.',
          answer: clock,
        },
      ],
    },
    {
      kind: 'challenge',
      say: 'Your turn. Make **both** LEDs blink, each at its own speed. The red LED changes every 500. The green LED changes every 200. You do not need the button.',
      pieces: [
        { code: 'unsigned long lastGreen = 0;', does: 'A box for the time of the last change. Each LED needs its own.' },
        { code: 'int green = LOW;', does: 'A box for on or off. Each LED needs its own.' },
        { code: 'if (millis() - lastGreen > 200) { }', does: 'Asks: is the last change more than 200 ago?' },
        { code: 'lastGreen = millis();', does: 'Remembers the time of this change.' },
        { code: 'green = !green;', does: 'On becomes off, and off becomes on.' },
        { code: 'digitalWrite(GREEN, green);', does: 'Shows it on the green LED.' },
      ],
      where: 'The new boxes go at the top, above `setup`. All other lines go inside `loop`.',
      checks: [
        wait(6),
        see({ blinks: 'led1', atLeast: 1 }, 'The red LED does not blink.'), see({ blinks: 'led2', atLeast: 1 }, 'The green LED does not blink.'),
        see({ blinks: 'led1', atLeast: 5 }, 'The red LED blinks too slowly. Something makes it wait.'), see({ blinks: 'led1', atMost: 7 }, 'The red LED blinks too fast. It should change every 500.'),
        see({ blinks: 'led2', atLeast: 12 }, 'The green LED does not blink at the right speed. It should change every 200.'), see({ blinks: 'led2', atMost: 17 }, 'The green LED blinks too fast. It should change every 200.'),
      ],
      hints: hints(
        { say: 'Each LED needs its own stopwatch. Look at the box that remembers the time.', point: at('One stopwatch', { line: 'unsigned long last' }) },
        { say: 'Count the boxes for the red LED: one for the last time, and one for on or off. The green LED needs the same two.', point: at('The second box', { line: 'int light' }) },
        { say: 'Make the boxes `lastGreen` and `green`. Then copy the whole `if` block under itself, and use the new boxes, `GREEN` and `200`.', point: at('Copy this block', { line: 'millis', to: 'println' }) },
      ),
      pass: 'You did it! Two clocks, two lights, and no waiting.',
      answer: { code: two },
    },
  ],
}
