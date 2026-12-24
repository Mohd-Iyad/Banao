import type { Lesson } from '../types'
import { add, at, dark, h, hints, led, lit, project, resistor, see, send, swap, u, vary, wait, withTasks } from './helpers'

const CODE = `const int RED = 11;
const int GREEN = 12;

void setup() {
  pinMode(RED, OUTPUT);
  pinMode(GREEN, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  if (Serial.available() > 0) {
    char letter = Serial.read();
    Serial.print(letter);
    if (letter == 'r') {
      digitalWrite(RED, HIGH);
    }
    if (letter == 'g') {
      digitalWrite(GREEN, HIGH);
    }
  }
}
`
const start = project('Talk to the board', CODE, [
  resistor('r1', 'h13', 'h17'), led('led1', 'g17', 'g16', 'red'), resistor('r2', 'h21', 'h25'), led('led2', 'g25', 'g24', 'green'),
], [[u('GND.1'), h('tn15')], [h('tn17'), h('j16')], [h('tn23'), h('j24')]])
const tasks = [
  add('Let the board switch the red LED. Connect **pin 11** to its **resistor**.', u('11'), h('j13'), 'Click pin 11 here'),
  add('Let the board switch the green LED. Connect **pin 12** to its **resistor**.', u('12'), h('j21'), 'Click pin 12 here'),
]
const done = withTasks(start, tasks)

const G = "    if (letter == 'g') {\n      digitalWrite(GREEN, HIGH);\n    }\n"
const off = swap(CODE, G, `${G}    if (letter == 'o') {\n      digitalWrite(RED, LOW);\n      digitalWrite(GREEN, LOW);\n    }\n`)
const big = swap(off, "letter == 'r'", "letter == 'r' || letter == 'R'")
const O = "    if (letter == 'o') {"
const blink = swap(big, O, `    if (letter == 'b') {\n      for (int i = 0; i < 3; i = i + 1) {\n        digitalWrite(GREEN, HIGH);\n        delay(300);\n        digitalWrite(GREEN, LOW);\n        delay(300);\n      }\n      Serial.println("done");\n    }\n${O}`)

export const talk: Lesson = {
  id: 'talk', kind: 'lesson', n: 19, title: 'Talk to the board', about: 'Send letters that switch lights', shows: ['uno', 'led'],
  teaches: ['available', 'read', 'char'], scope: true,
  start,
  steps: [
    {
      kind: 'predict',
      ask: 'The board sends letters to your computer over one wire, **pin 1**. A pin can only be `HIGH` or `LOW`. How can one wire carry a letter?',
      choices: ['It goes on and off in a pattern', 'It gets more volts for each letter', 'It cannot, a letter needs more wires'], answer: 0,
      why: 'Every letter has its own pattern of on and off. The board sends it so fast that you see nothing. Let us build it and look closer.',
      look: [at('Pin 1 sends', { ref: u('1') }), at('Pin 0 listens', { ref: u('0') })],
    },
    { kind: 'build', intro: 'Until now the board talked and you listened. Today you talk, and the board obeys. The cable to your computer is there already.', tasks },
    {
      kind: 'run',
      say: 'Click **Run**.', then: 'Click the box under the Serial monitor. Type a small **r** and click **Send**. Then send a small **g**.',
      until: { all: [lit('led1'), lit('led2')] },
      point: at('Type here, then click Send', { el: 'serial' }),
      pass: 'The board heard you. One letter was enough for each LED.',
    },
    {
      kind: 'measure',
      say: 'Open **Instruments** and click **Oscilloscope**. Click **Pick** next to the yellow **A**, then click **pin 1**. Choose **Normal** in the last row. Now send a big **U**. What does the line look like?',
      until: { said: 'U' },
      point: at('Probe A goes here', { ref: u('1') }), also: { el: 'instruments' },
      pass: 'The line begins like a comb. The pattern of a big U is on, off, on, off. Other letters have other patterns.',
    },
    {
      kind: 'read',
      parts: [
        { at: { line: 'Serial.begin' }, label: 'How fast', say: ['The board and the computer agree on a speed. `9600` means 9600 steps in each second.', 'At another speed they would read the pattern at the wrong moments, and you would see strange signs.'] },
        { at: { line: 'Serial.available' }, label: 'Is there a letter?', say: ['`Serial.available` tells how many letters are waiting. More than 0 means that somebody has sent something.'] },
        { at: { line: 'char letter' }, label: 'Takes one letter', say: ['`Serial.read` takes the next letter out of the line. `char` makes a box for one letter.', 'After your text, the Serial monitor sends one more sign that you cannot see. It means: the line ends here.'] },
        { at: { line: 'Serial.print(letter)' }, label: 'Says it back', say: ['The board sends the same letter back. So you can see what it heard.'] },
        { at: { line: "letter == 'r'", to: 'RED, HIGH' }, label: 'Obeys', say: ['A single letter stands between two small marks, as in `\'r\'`. If the letter is an r, the red LED goes on.'] },
      ],
      quiz: {
        ask: 'You send a big **G**. What does the green LED do?', choices: ['It goes on', 'Nothing, because the code asks for a small g'], answer: 1,
        right: 'Yes! For the board, a big G and a small g are two different letters.', wrong: 'Not quite. A big G has another pattern than a small g. The code asks only for the small one.',
        point: at('A small g', { line: "letter == 'g'" }),
      },
    },
    {
      kind: 'fix',
      broken: { project: vary(done, { wire: ['w4', u('1'), h('j13')] }) },
      say: 'We changed one thing. Now the red LED is on all the time, before you send anything. Find out why, and put it right.',
      checks: [
        wait(0.6), see(dark('led1'), 'The red LED was on, but nobody had sent a letter.'),
        send('r'), wait(0.5), see(lit('led1'), 'An r was sent, but the red LED stayed off.'),
        send('g'), wait(0.5), see(lit('led2'), 'A g was sent, but the green LED stayed off.'),
      ],
      hints: hints(
        { say: 'The code is the same as before. Follow the wire of the red LED back to the board.', point: at('Follow this wire', { wire: 'w4' }) },
        { say: 'Read the number of the pin where this wire starts. Then look for the number of `RED` in the code.', point: at('This number', { line: 'RED =' }) },
        { say: 'Pin 1 is the wire on which the board talks. It rests at 5 volts, so the LED is on. Move the end of the wire to **pin 11**.', point: at('This end of the wire', { ref: u('1') }) },
      ),
      pass: 'Fixed. Pins 0 and 1 belong to the Serial monitor. Leave them free.',
      answer: { project: done },
    },
    {
      kind: 'change',
      edits: [
        {
          say: 'You can switch the LEDs on, but not off. Let the letter **o** do that. Type this under the part for `g`, then click **Run**.',
          example: "if (letter == 'o') {\n  digitalWrite(RED, LOW);\n  digitalWrite(GREEN, LOW);\n}",
          point: at('Type under this part', { line: "letter == 'g'", to: '}' }),
          checks: [
            wait(0.2), send('r'), wait(0.3), send('g'), wait(0.4), see(lit('led1'), 'The red LED no longer goes on with an r.'), see(lit('led2'), 'The green LED no longer goes on with a g.'),
            send('o'), wait(0.4), see(dark('led1'), 'An o was sent, but the red LED was still on.'), see(dark('led2'), 'An o was sent, but the green LED was still on.'),
          ],
          pass: 'Now you have a remote control with three letters.',
          answer: off,
        },
        {
          say: 'Some people type a big R. Let the red LED obey both. Change the question for the red LED to this one, then click **Run**.',
          example: "if (letter == 'r' || letter == 'R') {",
          point: at('Change this line', { line: "letter == 'r'" }),
          checks: [
            wait(0.2), send('R'), wait(0.4), see(lit('led1'), 'A big R was sent, but the red LED stayed off.'),
            send('o'), wait(0.4), see(dark('led1'), 'The red LED no longer goes off with an o.'), send('r'), wait(0.4), see(lit('led1'), 'The red LED no longer goes on with a small r.'),
          ],
          pass: 'You know `||` from lesson 6. It means: one of the two is enough.',
          answer: big,
        },
      ],
    },
    {
      kind: 'challenge',
      say: 'Your turn. Teach the board a new letter, **b** for blink. The **green** LED blinks 3 times, a bit less than a third of a second on and off. Then the board sends back the word **done**.',
      pieces: [
        { code: "letter == 'b'", does: 'Asks: is the letter a small b?' },
        { code: 'for (int i = 0; i < 3; i = i + 1) { }', does: 'Does everything between its curly brackets 3 times.' },
        { code: 'digitalWrite(GREEN, HIGH);', does: 'Switches the green LED on. `LOW` switches it off.' },
        { code: 'delay(300);', does: 'Waits a bit less than a third of a second.' },
        { code: 'Serial.println("done");', does: 'Sends the word done.' },
      ],
      where: 'It all goes inside the big `if` of `loop`, next to the parts for the other letters.',
      checks: [
        wait(0.5), see(dark('led2'), 'The green LED was on, but nobody had sent a letter.'),
        send('b'), wait(3), see({ blinks: 'led2', atLeast: 1 }, 'A b was sent, but the green LED did not blink.'), see({ blinks: 'led2', atLeast: 3 }, 'The green LED blinked fewer than 3 times.'), see({ blinks: 'led2', atMost: 3 }, 'The green LED blinked more than 3 times.'),
        see(dark('led2'), 'The green LED was still on after blinking.'), see({ said: 'done' }, 'The board did not send the word done.'), see({ said: 'done[^]*done', not: true }, 'The board sent the word done more than once.'),
        send('r'), wait(0.4), see(lit('led1'), 'The red LED no longer goes on with an r.'), see({ said: 'done', not: true }, 'The board sent the word done for another letter too.'),
        send('b'), wait(3), see({ blinks: 'led2', atLeast: 3 }, 'The second b did not make the green LED blink 3 times.'),
      ],
      hints: hints(
        { say: 'The new part looks like the part for the letter o. Only the letter and the work inside are different.', point: at('Look at this part', { line: "letter == 'o'", to: '}' }) },
        { say: 'Blinking once is four lines: on, wait, off, wait. In lesson 12 a `for` line did something 3 times.', point: at('Type above this part', { line: "letter == 'o'" }) },
        { say: 'Write `if (letter == \'b\') {`, then the `for` line, then the four lines. After the end of `for`, send the word with `Serial.println("done");`.', point: at('Type above this part', { line: "letter == 'o'" }) },
      ),
      pass: 'You did it! Many machines in factories get their orders in the same way.',
      answer: { code: blink },
    },
  ],
}
