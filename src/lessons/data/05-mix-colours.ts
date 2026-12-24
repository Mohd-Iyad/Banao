import type { Expect, Lesson } from '../types'
import { add, at, h, hints, plug, project, resistor, see, swap, u, vary, wait, withTasks } from './helpers'

const CODE = `const int RED = 11;
const int GREEN = 10;
const int BLUE = 9;

void setup() {
  pinMode(RED, OUTPUT);
  pinMode(GREEN, OUTPUT);
  pinMode(BLUE, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  setColor(255, 0, 0);
  delay(400);
  setColor(0, 255, 0);
  delay(400);
  setColor(0, 0, 255);
  delay(400);
}

void setColor(int r, int g, int b) {
  analogWrite(RED, r);
  analogWrite(GREEN, g);
  analogWrite(BLUE, b);
}
`
const start = project('Mix colours', CODE, [
  plug('rgbled', 'rgb1', ['g23', 'g22', 'g21', 'g20']),
  resistor('r1', 'h23', 'h28'), resistor('r2', 'i21', 'i16'), resistor('r3', 'h20', 'h15'),
], [[u('5V'), h('tp14')], [u('11'), h('j28'), 'orange'], [u('10'), h('j16'), 'green']])
const tasks = [
  add('Connect **GND** on the board to the long row marked **-**. Now the whole row is GND.', u('GND.1'), h('tn15'), 'Click GND here'),
  add('Give all three colours a way back. Connect the **longest leg** of the LED to that **-** row.', h('j22'), h('tn19')),
  add('Blue has no signal yet. Connect **pin 9** to the **resistor of the blue leg**.', u('9'), h('j15'), 'Click pin 9 here'),
]
const done = withTasks(start, tasks)
done.wires[5].color = 'blue'

const yellow = swap(CODE, 'setColor(255, 0, 0)', 'setColor(255, 255, 0)')
const coin = swap(swap(yellow, '  Serial.begin(9600);', '  Serial.begin(9600);\n  randomSeed(analogRead(A0));'), 'void loop() {', 'void loop() {\n  int coin = random(2);\n  Serial.println(coin);')
const heads = swap(coin, '  Serial.println(coin);', '  Serial.println(coin);\n  if (coin == 1) {\n    Serial.println("Heads");\n  }')
const party = `const int RED = 11;
const int GREEN = 10;
const int BLUE = 9;

void setup() {
  pinMode(RED, OUTPUT);
  pinMode(GREEN, OUTPUT);
  pinMode(BLUE, OUTPUT);
  Serial.begin(9600);
  randomSeed(analogRead(A0));
}

void loop() {
  int pick = random(3);
  Serial.println(pick);
  if (pick == 0) {
    setColor(255, 0, 0);
  } else if (pick == 1) {
    setColor(0, 255, 0);
  } else {
    setColor(0, 0, 255);
  }
  delay(500);
}

void setColor(int r, int g, int b) {
  analogWrite(RED, r);
  analogWrite(GREEN, g);
  analogWrite(BLUE, b);
}
`

const on = (key: string): Expect => ({ part: 'rgb1', key, above: 0.15 }), off = (key: string): Expect => ({ part: 'rgb1', key, below: 0.03 })
const only = (key: string): Expect => ({ all: ['r', 'g', 'b'].map(k => k === key ? on(k) : off(k)) })
const anyLight: Expect = { any: [on('r'), on('g'), on('b')] }
/** The last number printed is n */
const last = (n: number): Expect => ({ said: `^${n}\\s*(?![\\s\\S])` })

export const mixColours: Lesson = {
  id: 'mix-colours', kind: 'lesson', n: 5, title: 'Mix colours', about: 'Make new colours from red, green and blue', shows: ['rgbled'],
  teaches: ['random', 'randomSeed', '=='],
  start,
  steps: [
    {
      kind: 'predict',
      ask: 'This LED has three tiny lights inside: red, green and blue. What do you see when red and green are on together?',
      choices: ['Yellow', 'Brown', 'Purple'], answer: 0,
      why: 'You see yellow! Mixing light is different from mixing paint. A screen makes all its colours this way.',
      look: [at('Colour LED', { part: 'rgb1' })],
    },
    {
      kind: 'build',
      intro: 'This LED has four legs. Three are for the colours, and each has its own resistor. The longest leg is shared, and it goes to GND. The long rows on the breadboard are joined from end to end.',
      tasks,
    },
    {
      kind: 'run',
      say: 'Click **Run**.', then: 'Watch the LED for three seconds. Which colour comes last?',
      until: only('b'),
      point: at('Watch this LED', { part: 'rgb1' }),
      pass: 'Red, green, then blue. Each colour has its own pin.',
    },
    {
      kind: 'measure',
      say: 'Look at the voltage at pin 11, the pin for red. Wait until the LED is red.',
      until: { all: [{ ref: u('11'), above: 4 }, on('r')] },
      point: at('This is pin 11', { ref: u('11') }), also: { el: 'volts' },
      pass: 'Pin 11 is at about 5 V only while red is on. For green and blue it goes back to 0 V.',
    },
    {
      kind: 'read',
      parts: [
        { at: { line: 'RED =', to: 'BLUE =' }, label: 'Three names', say: ['Each colour has its own pin, so each colour has its own name.'] },
        { at: { line: 'void setColor', to: 'BLUE, b' }, label: 'Our own word', say: ['The board does not know the word `setColor`. We teach it here. This is called a **function**.', 'It does three lines at once: one for red, one for green, one for blue.', '`r`, `g` and `b` are boxes for the numbers in the brackets.'] },
        { at: { line: '255, 0, 0' }, label: 'Uses our word', say: ['Now one short line sets the whole LED. The order is red, green, blue.', '`255` is full and `0` is off. So this line makes red.'] },
        { at: { line: '0, 255, 0', to: '0, 0, 255' }, label: 'Green, then blue', say: ['We use our word again with other numbers. We do not have to write the three `analogWrite` lines each time.'] },
      ],
      quiz: {
        ask: 'What does `setColor(255, 0, 255)` make?', choices: ['Red and blue: purple', 'Red and green: yellow', 'Only blue'], answer: 0,
        right: 'Yes! Red is full, green is off, blue is full.', wrong: 'Not quite. The order is red, green, blue.',
        point: at('The order is here', { line: 'void setColor' }),
      },
    },
    {
      kind: 'fix',
      broken: { project: vary(done, { wire: ['w5', h('j22'), h('tp19')] }) },
      say: 'We changed one thing. The LED is dark, but the code is fine. Find out why, and put it right.',
      checks: [
        wait(0.2), see(anyLight, 'The LED is still dark.'), see(only('r'), 'The first colour should be red, but another colour was on.'),
        wait(0.4), see(only('g'), 'The second colour should be green. Check each colour leg.'),
        wait(0.4), see(only('b'), 'The third colour should be blue. Check each colour leg.'),
      ],
      hints: hints(
        { say: 'All three colours are dark. So look at the one leg that they share.', point: at('The longest leg is here', { ref: h('g22') }) },
        { say: 'Measure the voltage at hole **j22**. The shared leg should be at 0 V.', point: at('Measure here', { ref: h('j22') }) },
        { say: 'The wire goes to the row marked **+**, which is 5 V. Move that end to the row marked **-**.', point: at('This end of the wire', { ref: h('tp19') }) },
      ),
      pass: 'Fixed. Electricity needs a way back to GND. With 5 V on both sides, nothing flows.',
      answer: { project: done },
    },
    {
      kind: 'change',
      edits: [
        {
          say: 'Change the first colour from red to **yellow**. Yellow is red and green together. Change the middle `0` to `255`, then click **Run**.',
          point: at('Change the middle number', { line: '255, 0, 0' }),
          checks: [
            wait(0.2), see(on('r'), 'The first colour has no red in it. Yellow needs red and green.'), see(on('g'), 'The first colour has no green in it. Yellow needs red and green.'),
            see(off('b'), 'The first colour has some blue in it, so it is not yellow.'),
            wait(0.4), see(only('g'), 'The second colour should still be green.'),
          ],
          pass: 'Yellow! Try other numbers later. There are more than 16 million colours.',
          answer: yellow,
        },
        {
          say: 'New word: `random`. The board picks a number by chance. `random(2)` picks 0 or 1, like a coin. `randomSeed` mixes the numbers, so each start is different. Add these lines, then click **Run**.',
          example: `void setup() {
  randomSeed(analogRead(A0));
}

void loop() {
  int coin = random(2);
  Serial.println(coin);
}`,
          point: at('One line goes in setup, two go in loop', { line: 'Serial.begin', to: 'void loop' }),
          checks: [
            wait(4), see({ said: '\\d' }, 'No numbers were printed. Check that your new lines are inside loop.'),
            see({ said: '^([2-9]|\\d\\d+)\\s*$', not: true }, 'A number other than 0 and 1 was printed. Use random(2).'),
            wait(10.8), see({ said: '^(\\d)\\r?\\n(?!\\1)\\d' }, 'The board picked the same number every time.'),
          ],
          pass: 'A coin made of code. Sometimes the same number comes twice. That is chance.',
          answer: coin,
        },
        {
          say: 'Two equals signs, `==`, ask: **are these the same?** One `=` puts something into a box. Add this under the line that prints `coin`, then click **Run**.',
          example: 'if (coin == 1) {\n  Serial.println("Heads");\n}',
          point: at('Type under this line', { line: 'Serial.println' }),
          checks: [
            wait(14.8), see({ said: '[A-Za-z]' }, 'No words were printed, even after many tries.'),
            see({ said: '^0\\r?\\n[A-Za-z]', not: true }, 'The word was printed after a 0 too. Did you write two equals signs?'),
            see({ said: '^1\\r?\\n\\d', not: true }, 'There was a 1 with no word after it.'),
          ],
          pass: 'The word comes only after a 1. `==` asks a question. `=` fills a box.',
          answer: heads,
        },
      ],
    },
    {
      kind: 'challenge',
      say: 'Your turn. Make a **party light**. Every half second, the board picks 0, 1 or 2 by chance and prints it. 0 is red, 1 is green, 2 is blue.',
      pieces: [
        { code: 'int pick = random(3);', does: 'The board picks 0, 1 or 2. The box `pick` keeps it.' },
        { code: 'Serial.println(pick);', does: 'Prints the number.' },
        { code: 'if (pick == 0) { }', does: 'Asks: is it 0? The lines between `{` and `}` run only for yes.' },
        { code: 'else if (pick == 1) { }', does: 'One more question, for when the first answer was no.' },
        { code: 'setColor(255, 0, 0);', does: 'Red light. The first number is red, the second is green, the third is blue.' },
        { code: 'delay(500);', does: 'The board waits for half a second.' },
      ],
      checks: [
        wait(0.25), see({ said: '\\d' }, 'No number was printed. Print the number that the board picked.'),
        see({ said: '(\\d\\s+){3}', not: true }, 'The colours change too fast. Wait half a second after each.'), see(anyLight, 'The LED was dark.'),
        ...[0, 1, 2, 3, 4, 5].flatMap(() => [
          see({ any: [last(0), last(1), last(2)] }, 'The last thing printed was not 0, 1 or 2.'),
          see({ any: [{ all: [last(0), only('r')] }, { all: [last(1), only('g')] }, { all: [last(2), only('b')] }] }, 'The colour did not match the number that was printed.'), wait(0.5),
        ]),
        see({ said: '(\\d\\s+){6}' }, 'The colour changes too slowly. Pick a new one every half second.'),
        see({ said: '(\\d\\s+){12}', not: true }, 'The colours change too fast. Wait half a second after each.'),
        wait(9),
        see({ said: '^(\\d)\\r?\\n(?!\\1)\\d' }, 'The board picked the same colour every time.'),
        see({ said: '^(\\d)\\r?\\n\\1' }, 'The colours always come in the same order. They should come by chance.'),
      ],
      hints: hints(
        { say: 'Your coin line picks one of two numbers. Now you need three.', point: at('This line picks', { line: 'int coin' }) },
        { say: 'Look at the Serial monitor. Is there one number for each colour you see? The board should pick two times every second.', point: at('Look here', { el: 'serial' }) },
        { say: 'Use `random(3)`. Then ask `if` it is `== 0`, `else if` it is `== 1`, and `else`. Put one `setColor` in each, and one `delay` at the end.', point: at('Put your questions here', { line: 'coin == 1' }) },
      ),
      pass: 'You did it! Nobody knows which colour comes next, not even the person who wrote the code.',
      answer: { code: party },
    },
  ],
}
