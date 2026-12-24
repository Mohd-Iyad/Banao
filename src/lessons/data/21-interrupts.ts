import type { Lesson } from '../types'
import { add, at, button, dark, h, hints, led, lit, project, resistor, see, set, swap, u, vary, wait, withTasks } from './helpers'

const CODE = `const int BUTTON = 2;
const int YELLOW = 11;
const int GREEN = 12;
volatile int pressed = LOW;

void notice() {
  pressed = HIGH;
  digitalWrite(GREEN, HIGH);
}

void setup() {
  pinMode(BUTTON, INPUT);
  pinMode(YELLOW, OUTPUT);
  pinMode(GREEN, OUTPUT);
  Serial.begin(9600);
  attachInterrupt(digitalPinToInterrupt(BUTTON), notice, RISING);
}

void loop() {
  digitalWrite(YELLOW, digitalRead(BUTTON));
  delay(3000);
  if (pressed == HIGH) {
    pressed = LOW;
    Serial.println("Somebody pressed");
    delay(500);
    digitalWrite(GREEN, LOW);
  }
}
`
const start = project('Notice at once', CODE, [
  button('btn1', 2), resistor('r1', 'h4', 'h8', 10000),
  resistor('r2', 'h13', 'h17'), led('led1', 'g17', 'g16', 'yellow'), resistor('r3', 'h21', 'h25'), led('led2', 'g25', 'g24', 'green'),
], [[u('5V'), h('j2')], [u('GND.1'), h('j8')], [u('GND.2'), h('j16')], [u('GND.3'), h('j24')], [u('11'), h('j13')]])
const tasks = [
  add('Let the board feel the button. Connect **pin 2** to the **right side** of the button.', u('2'), h('j4'), 'Click pin 2 here'),
  add('Let the board switch the green LED. Connect **pin 12** to its **resistor**.', u('12'), h('j21'), 'Click pin 12 here'),
]
const done = withTasks(start, tasks)

const slower = swap(CODE, 'delay(3000)', 'delay(6000)')
const counts = swap(swap(swap(slower, 'volatile int pressed = LOW;', 'volatile int pressed = LOW;\nvolatile int count = 0;'), '  pressed = HIGH;', '  pressed = HIGH;\n  count = count + 1;'), 'println("Somebody pressed")', 'println(count)')
const stop = `const int BUTTON = 2;
const int YELLOW = 11;
const int GREEN = 12;
volatile int pressed = LOW;

void notice() {
  pressed = HIGH;
  digitalWrite(YELLOW, LOW);
  digitalWrite(GREEN, HIGH);
}

void setup() {
  pinMode(BUTTON, INPUT);
  pinMode(YELLOW, OUTPUT);
  pinMode(GREEN, OUTPUT);
  attachInterrupt(digitalPinToInterrupt(BUTTON), notice, RISING);
}

void loop() {
  if (pressed == LOW) {
    digitalWrite(YELLOW, HIGH);
  }
  delay(1000);
  digitalWrite(YELLOW, LOW);
  delay(1000);
}
`

export const interrupts: Lesson = {
  id: 'interrupts', kind: 'lesson', n: 21, title: 'Notice at once', about: 'A button that works even during a delay', shows: ['button', 'led'],
  teaches: ['volatile', 'attachInterrupt', 'digitalPinToInterrupt', 'RISING'],
  start,
  steps: [
    {
      kind: 'predict',
      ask: 'The yellow LED copies the button. But after each look at the button, the board waits 3 seconds with `delay(3000)`. You press for a moment in the middle of the wait. What does the yellow LED do?',
      choices: ['It goes on at once', 'Nothing', 'It blinks'], answer: 1,
      why: 'During a delay the board does not look at the button, so it misses your press. The green LED will use a trick, called an **interrupt**.',
      look: [at('Button', { part: 'btn1' }), at('Yellow LED', { part: 'led1' }), at('Green LED', { part: 'led2' })],
    },
    { kind: 'build', intro: 'Both LEDs listen to the same button. Yellow does it the old way, and green does it the new way. Two wires are missing.', tasks },
    {
      kind: 'run',
      say: 'Click **Run**.', then: 'Press the button for a moment and let go. Look at the yellow LED first. Did it notice you? Now look at the green LED.',
      until: { blinks: 'led2', atLeast: 1 },
      point: at('Press this for a moment', { part: 'btn1' }),
      pass: 'The green LED noticed you at once. The yellow LED notices you only if you hold the button until the wait is over.',
    },
    {
      kind: 'measure',
      say: 'Wait until the green LED is off. Then hold the button and watch the voltage at pin 12. How long does it take to jump?',
      until: { all: [{ control: 'btn1.down', is: true }, { ref: u('12'), above: 4 }] },
      point: at('Hold this button', { part: 'btn1' }), also: { el: 'volts' },
      pass: 'It jumps to about 5 V as soon as you press. A real board needs only a few millionths of a second.',
    },
    {
      kind: 'read',
      parts: [
        { at: { line: 'digitalRead(BUTTON)', to: 'delay(3000)' }, label: 'The old way', say: ['The board looks at the button **once**, and then it waits 3 seconds. A short press in between is lost.'] },
        { at: { line: 'attachInterrupt' }, label: 'The new way', say: ['`attachInterrupt` makes a deal: when the button changes, stop what you are doing and run `notice`.', '`RISING` means the moment when the pin goes from `LOW` to `HIGH`. That is when you press.'] },
        { at: { line: 'digitalPinToInterrupt' }, label: 'Only two pins', say: ['`digitalPinToInterrupt(BUTTON)` finds the interrupt that belongs to the pin.', 'On this board only pins **2** and **3** can do this.'] },
        { at: { line: 'void notice', to: 'GREEN, HIGH' }, label: 'Runs at once', say: ['`notice` is your own part of the code. `loop` never calls it. The button does.', 'Keep it short. The rest of the code stands still until it is finished. Never use `delay` in here.'] },
        { at: { line: 'volatile' }, label: 'Can change at any time', say: ['`volatile` tells the board: this box can change at any moment, so always look inside again.', 'Every box that an interrupt changes needs this word.'] },
        { at: { line: 'pressed == HIGH', to: 'GREEN, LOW' }, label: 'Later, in loop', say: ['After the wait, `loop` finds the note that `notice` left in the box. It prints a line and switches the green LED off.'] },
      ],
      quiz: {
        ask: 'The board is in the middle of `delay(3000)`. You press the button. What does the board do?', choices: ['It ends the delay and starts loop again', 'It runs notice, then goes on with the delay', 'It runs notice after the delay'], answer: 1,
        right: 'Yes! The board jumps to notice, and then goes back to where it was.', wrong: 'Not quite. The board jumps to notice at once, and then goes back to the same place.',
        point: at('The board is here', { line: 'delay(3000)' }),
      },
    },
    {
      kind: 'fix',
      broken: { project: vary(done, { wire: ['w6', u('4'), h('j4')] }), code: swap(CODE, 'BUTTON = 2', 'BUTTON = 4') },
      say: 'We moved the button to another pin, in the wires **and** in the code. If you hold the button, the yellow LED still works. But the green LED never goes on. Find out why, and put it right.',
      checks: [
        wait(0.7), set({ 'btn1.down': true }), wait(0.2), see(lit('led2'), 'The button was pressed, but the green LED stayed off.'),
        set({ 'btn1.down': false }), wait(4), set({ 'btn1.down': true }), wait(3.8), see(lit('led1'), 'The button was held for a long time, but the yellow LED stayed off.'),
      ],
      hints: hints(
        { say: 'The yellow LED works, so the button and its wires are good. Only the interrupt does not come. What does it need?', point: at('Look at this line', { line: 'attachInterrupt' }) },
        { say: 'Not every pin can do this. Which pins on this board have an interrupt?', point: at('This is the pin now', { ref: u('4') }) },
        { say: 'Only pins 2 and 3 have an interrupt. Move the wire from pin **4** to pin **2**. Then write `BUTTON = 2` in the code.', point: at('Change the number here', { line: 'BUTTON =' }) },
      ),
      pass: 'Fixed. An interrupt works only on pin 2 or pin 3.',
      answer: { project: done, code: CODE },
    },
    {
      kind: 'change',
      edits: [
        {
          say: 'Make the wait twice as long. Change `3000` to `6000` and click **Run**. Does the green LED still notice you at once?',
          point: at('Change the number here', { line: 'delay(3000)' }),
          checks: [
            wait(0.7), set({ 'btn1.down': true }), wait(0.2), see(lit('led2'), 'The button was pressed, but the green LED did not go on at once.'),
            set({ 'btn1.down': false }), wait(4), see(lit('led2'), 'The green LED went off too soon. The wait should be 6 seconds.'),
          ],
          pass: 'The wait does not matter any more. The button always comes first.',
          answer: slower,
        },
        {
          say: 'Now count the presses. Type `volatile int count = 0;` under the box `pressed`. Type the first line below in `notice`. Use the second line in place of the words that are printed. Then click **Run**.',
          example: 'count = count + 1;\nSerial.println(count);',
          point: at('Count in here', { line: 'void notice', to: 'pressed = HIGH' }),
          checks: [
            wait(0.5), ...[1, 2, 3].flatMap(() => [set({ 'btn1.down': true }), wait(0.2), set({ 'btn1.down': false }), wait(0.3)]), wait(5),
            see({ said: '^3\\s*$' }, 'The button was pressed 3 times during one wait, but the board did not print 3.'),
          ],
          pass: 'Three presses in one wait, and none is lost. A real button shakes a little, so a real board may count one press two times.',
          answer: counts,
        },
      ],
    },
    {
      kind: 'challenge',
      say: 'Your turn. Build a **stop button** for a machine. The yellow LED is the machine: it is on for 1 second and off for 1 second, again and again, with `delay`. One short press must stop it **at once**, and it must stay off. The green LED goes on then, and stays on.',
      pieces: [
        { code: 'digitalWrite(YELLOW, LOW);', does: 'The machine stops. In `notice`, this happens at once.' },
        { code: 'if (pressed == LOW) { }', does: 'Asks: has nobody pressed yet? What stands between `{` and `}` happens only then.' },
        { code: 'digitalWrite(YELLOW, HIGH);', does: 'The machine works.' },
        { code: 'delay(1000);', does: 'The board waits for 1 second.' },
      ],
      where: 'The part that works at once goes inside `notice`. The machine goes inside `loop`, between its `{` and `}`. Take out the old lines there first.',
      checks: [
        wait(6.4), see({ blinks: 'led1', atLeast: 2 }, 'The yellow LED does not blink. It should be on for 1 second and off for 1 second.'), see({ blinks: 'led1', atMost: 4 }, 'The yellow LED blinks too fast.'), see(dark('led2'), 'The green LED was on before anybody pressed.'),
        set({ 'btn1.down': true }), wait(0.2), see(dark('led1'), 'The machine was still on after the press. It should stop at once.'), see(lit('led2'), 'The button was pressed, but the green LED stayed off.'),
        set({ 'btn1.down': false }), wait(4.5), see({ all: [dark('led1'), { blinks: 'led1', atMost: 0 }] }, 'The machine started again. After a press it should stay off.'), see(lit('led2'), 'The green LED went off again. It should stay on.'),
      ],
      hints: hints(
        { say: 'Two things must happen at once when you press: yellow off and green on. Which part of the code runs at once?', point: at('This part runs at once', { line: 'void notice', to: 'GREEN, HIGH' }) },
        { say: 'Now `loop` must not switch the machine on again. The box `pressed` remembers the press, so ask it before you switch yellow on.', point: at('This box remembers', { line: 'volatile int pressed' }) },
        { say: 'In `loop`, write `if (pressed == LOW) { digitalWrite(YELLOW, HIGH); }`. Then wait 1000, switch yellow off, and wait 1000. Take the old lines out.', point: at('Change these lines', { line: 'digitalRead(BUTTON)', to: 'GREEN, LOW' }) },
      ),
      pass: 'You did it! Real machines have a stop button that works in the same way.',
      answer: { code: stop },
    },
  ],
}
