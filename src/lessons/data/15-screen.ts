import type { Pt } from '../../model/types'
import type { Lesson } from '../types'
import { add, at, h, hints, plug, project, see, set, shows, stand, swap, u, wait, withTasks } from './helpers'

const CODE = `#include <LiquidCrystal_I2C.h>

const int KNOB = A0;
LiquidCrystal_I2C lcd(0x27, 16, 2);

void setup() {
  lcd.init();
  lcd.backlight();
  lcd.print("Knob:");
}

void loop() {
  lcd.setCursor(0, 1);
  lcd.print(analogRead(KNOB));
  lcd.print("    ");
  delay(200);
}
`
const SDA: Pt[] = [[24, 22.9], [30.9, 22.9], [30.9, 10]], SCL: Pt[] = [[25, 22], [30, 22], [30, 11]]
const start = project('Words on a screen', CODE, [
  plug('potentiometer', 'pot1', ['g8', 'g6', 'g4']), stand('lcd1602', 'lcd1', [35, 3]),
], [
  [u('5V'), h('tp14')], [u('GND.1'), h('tn15')], [h('tp4'), h('j4')], [h('tn7'), h('j8')], [u('A0'), h('j6'), 'blue'],
  [h('tn24'), 'lcd1:GND', 'black', [[27, 25.1], [32.2, 25.1], [32.2, 8]]], [h('tp25'), 'lcd1:VCC', 'red', [[28, 26], [33.1, 26], [33.1, 9]]],
])
const tasks = [
  add('Connect **A4** to **SDA** on the screen. The letters travel through this wire.', u('A4'), 'lcd1:SDA', 'Click A4 here'),
  add('Connect **A5** to **SCL** on the screen. This wire keeps the time.', u('A5'), 'lcd1:SCL', 'Click A5 here'),
]
const done = withTasks(start, tasks, { 0: SDA, 1: SCL })

const words = swap(CODE, '"Knob:"', '"My first screen"')
const middle = swap(words, 'setCursor(0, 1)', 'setCursor(6, 1)')
const welcome = swap(middle, '  lcd.print("My first screen");', '  lcd.print("Welcome!");\n  delay(2000);\n  lcd.clear();\n  lcd.print("My first screen");')
const gauge = swap(welcome, '  lcd.print(analogRead(KNOB));\n  lcd.print("    ");', '  if (analogRead(KNOB) > 512) {\n    lcd.print("Full ");\n  } else {\n    lcd.print("Empty");\n  }')
/** What the second line shows, without the spaces round it */
const second = (like: string) => shows('lcd1', `^.{16} *${like} *$`)

export const screen: Lesson = {
  id: 'screen', kind: 'lesson', n: 15, title: 'Words on a screen', about: 'Let your board write', shows: ['lcd1602', 'potentiometer'],
  teaches: ['LiquidCrystal_I2C', 'lcd', 'init', 'backlight', 'setCursor', 'clear'],
  start,
  steps: [
    {
      kind: 'predict',
      ask: 'This screen has two lines. The code writes a word on the first line and the number of the knob on the second. You turn the knob. What changes?',
      choices: ['Only the first line', 'Only the second line', 'Both lines'], answer: 1,
      why: 'The word is written once, in `setup`. The number is written again and again, in `loop`. Let us build it.',
      look: [at('Screen', { part: 'lcd1' }), at('Knob', { part: 'pot1' })],
    },
    {
      kind: 'build',
      intro: 'A screen has hundreds of dots, but it needs only **two** wires for its data. A small chip on its back does the rest. This way to talk is called **I2C**.',
      tasks,
    },
    {
      kind: 'run',
      say: 'Click **Run**.', then: 'Turn the knob to the right and watch the screen.',
      until: { all: [{ control: 'pot1.turn', above: 0.75 }, shows('lcd1', '^Knob:.{11}\\d{3}')] },
      point: at('Turn the knob', { part: 'pot1' }),
      pass: 'Your board can write. Now it can work without a computer beside it.',
    },
    {
      kind: 'measure',
      say: 'Turn the knob until the screen shows a number between **250** and **260**. Which voltage is under the Serial monitor?',
      until: { all: [{ ref: u('A0'), above: 1.2, below: 1.29 }, second('2[56]\\d')] },
      point: at('The voltage of this pin', { ref: u('A0') }), also: { el: 'volts' },
      pass: 'It is about 1.25 V, a quarter of 5 V. The number is about a quarter of 1023.',
    },
    {
      kind: 'read',
      parts: [
        { at: { line: '#include' }, label: 'Help for the screen', say: ['A **library** is code that other people wrote. `LiquidCrystal_I2C` knows how to draw every letter.', 'A real computer needs this library too. You add it once, in its list of libraries.'] },
        { at: { line: 'LiquidCrystal_I2C lcd' }, label: 'Names the screen', say: ['The screen gets the name `lcd`. It has **16** places in a line, and **2** lines.', '`0x27` is its address on the two wires. Some real screens use `0x3F`. If yours stays empty, try that one.'] },
        { at: { line: 'lcd.init', to: 'lcd.backlight' }, label: 'Wakes the screen', say: ['`init` gets the screen ready. `backlight` switches on the light behind the letters.'] },
        { at: { line: 'lcd.setCursor' }, label: 'Chooses the place', say: ['`setCursor` says where the next letter goes: first the **place**, then the **line**.', 'Both start to count at **0**. So `(0, 1)` is the first place of the second line.'] },
        { at: { line: 'analogRead(KNOB)', to: '    ' }, label: 'Writes over the old', say: ['`lcd.print` works like `Serial.print`, but on the screen.', 'Old letters stay until something is written over them. The four spaces cover what is left of a longer number.'] },
      ],
      quiz: {
        ask: 'Where does `lcd.setCursor(3, 0);` put the next letter?', choices: ['First line, fourth place', 'Third line, first place', 'Second line, third place'], answer: 0,
        right: 'Yes! The place comes first and counting starts at 0, so 3 is the fourth place.', wrong: 'Not quite. The place comes first, then the line, and both count from 0.',
        point: at('Look at this line', { line: 'lcd.setCursor' }),
      },
    },
    {
      kind: 'fix',
      broken: { code: swap(CODE, '  lcd.print("    ");\n', '') },
      say: 'We changed one thing. Turn the knob all the way to the right, and then to the left. The screen shows numbers that cannot be true. Find out why, and put it right.',
      checks: [
        set({ 'pot1.turn': 1 }), wait(0.8), see(second('10[12]\\d'), 'The second line did not show about 1023 when the knob was all the way right.'),
        set({ 'pot1.turn': 0 }), wait(0.8), see(second('\\d'), 'The knob was all the way left, but the second line did not show only 0.'),
        set({ 'pot1.turn': 0.05 }), wait(0.8), see(second('[45]\\d'), 'The second line showed more than the number of the knob.'),
        see(shows('lcd1', '^Knob: '), 'The word on the first line is gone.'),
      ],
      hints: hints(
        { say: 'Turn the knob slowly from 1000 down to 900. Look at the last digit on the screen.', point: at('Watch the last digit', { part: 'lcd1' }) },
        { say: 'The number becomes shorter, but nobody wipes the old digits. What did the code write after the number before?', point: at('Something is missing after this line', { line: 'analogRead(KNOB)' }) },
        { say: 'Write four spaces after the number. Type `lcd.print("    ");` under this line.', point: at('Type under this line', { line: 'analogRead(KNOB)' }) },
      ),
      pass: 'Fixed. The spaces wipe the old digits.',
      answer: { project: done, code: CODE },
    },
    {
      kind: 'change',
      edits: [
        {
          say: 'Write your own words on the first line. Change the text between the quote marks. There is room for **16** letters. Then click **Run**.',
          point: at('Change the words here', { line: 'Knob:' }),
          checks: [
            set({ 'pot1.turn': 0.5 }), wait(1), see(shows('lcd1', '^(?=.{0,15}\\S)'), 'The first line of the screen is empty.'),
            see(shows('lcd1', '^(?!Knob: )'), 'The first line still says Knob.'),
            see(second('5\\d\\d'), 'The second line no longer shows the number of the knob.'),
          ],
          pass: 'Your words are on the screen.',
          answer: words,
        },
        {
          say: 'Now move the number to the middle. In `setCursor`, change the place from `0` to `6`. Keep the line as it is. Then click **Run**.',
          point: at('Change the first number', { line: 'lcd.setCursor' }),
          checks: [
            set({ 'pot1.turn': 0.5 }), wait(1), see(shows('lcd1', '^.{16}.*\\d{3}'), 'The second line shows no number.'),
            see(shows('lcd1', '^.{16} {6}\\d'), 'The number does not start at place 6 of the second line.'),
          ],
          pass: 'You choose where every letter goes.',
          answer: middle,
        },
        {
          say: 'New word: `clear`. It wipes the whole screen and goes back to the first place. Type this in `setup`, under `lcd.backlight();`. Then click **Run**.',
          example: 'lcd.print("Welcome!");\ndelay(2000);\nlcd.clear();',
          point: at('Type under this line', { line: 'lcd.backlight' }),
          checks: [
            wait(1), see(shows('lcd1', '^[Ww]elcome'), 'The screen did not say Welcome at the start.'),
            wait(2.5), see(shows('lcd1', '^(?!.*[Ww]elcome)'), 'The word Welcome is still there after 3 seconds. Wipe it with clear.'),
            see(shows('lcd1', '^(?=.{0,15}\\S).{16} *\\d'), 'Your own words and the number did not come back after Welcome.'),
          ],
          pass: 'Your screen says hello first, like a real machine.',
          answer: welcome,
        },
      ],
    },
    {
      kind: 'challenge',
      say: 'Your turn. Make a **tank meter**. The second line shows the word **Full** when the number is above 512, and the word **Empty** when it is not. Show the word in place of the number.',
      pieces: [
        { code: 'if (analogRead(KNOB) > 512) { }', does: 'Asks: is the number above 512?' },
        { code: 'else { }', does: 'Goes after the question. Its lines run only for no.' },
        { code: 'lcd.print("Full ");', does: 'Shows the word. The space at the end wipes the last letter of a longer word.' },
        { code: 'lcd.print("Empty");', does: 'Shows the other word.' },
      ],
      checks: [
        set({ 'pot1.turn': 0.1 }), wait(3), see(second('[Ee]mpty'), 'The second line did not say only Empty when the knob was far left.'),
        set({ 'pot1.turn': 0.9 }), wait(1), see(shows('lcd1', '^.{16}.*[Ff]ull'), 'The second line did not say Full when the knob was far right.'),
        see(second('[Ff]ull'), 'There was an old letter next to the word Full.'),
        set({ 'pot1.turn': 0.44 }), wait(1), see(second('[Ee]mpty'), 'The second line did not say Empty when the number was about 450.'),
        set({ 'pot1.turn': 0.57 }), wait(1), see(second('[Ff]ull'), 'The second line did not say Full when the number was about 580.'),
        see(shows('lcd1', '^(?=.{0,15}\\S)'), 'The words on the first line are gone.'),
      ],
      hints: hints(
        { say: 'You need a question with two answers: `if` and `else`. Each answer writes its own word.', point: at('This line writes the number now', { line: 'analogRead(KNOB)' }) },
        { say: 'Full has 4 letters and Empty has 5. What stays on the screen when Full is written over Empty?', point: at('Look at the end of the word', { part: 'lcd1' }) },
        { say: 'Ask `if (analogRead(KNOB) > 512)`. For yes, use `lcd.print("Full ");` with a space at the end. For `else`, use `lcd.print("Empty");`.', point: at('Put your question here', { line: 'analogRead(KNOB)', to: '    ' }) },
      ),
      pass: 'You did it! You built a meter that says what it means in words.',
      answer: { code: gauge },
    },
  ],
}
