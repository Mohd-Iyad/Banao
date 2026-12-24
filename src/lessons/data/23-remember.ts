import type { Lesson } from '../types'
import { add, at, button, h, hints, plug, project, resistor, restart, see, set, swap, u, wait, withTasks } from './helpers'

const CODE = `#include <EEPROM.h>

const int BUTTON = 2;
const int KNOB = A0;
const int PLACE = 0;
int saved = 0;

void setup() {
  pinMode(BUTTON, INPUT);
  Serial.begin(9600);
  EEPROM.get(PLACE, saved);
  Serial.print("Saved: ");
  Serial.println(saved);
}

void loop() {
  if (digitalRead(BUTTON) == HIGH) {
    saved = analogRead(KNOB);
    EEPROM.put(PLACE, saved);
    Serial.print("New: ");
    Serial.println(saved);
    delay(300);
  }
}
`
const start = project('Remember after Restart', CODE, [
  plug('potentiometer', 'pot1', ['g8', 'g6', 'g4']), button('btn1', 14), resistor('r1', 'h16', 'h21', 10000),
], [[u('5V'), h('tp19')], [u('GND.1'), h('tn23')], [h('tp4'), h('j4')], [h('tn7'), h('j8')], [h('tp13'), h('j14')], [h('tn20'), h('j21')]])
const tasks = [
  add('Let the board read the knob. Connect **A0** to the **middle leg** of the knob.', u('A0'), h('j6'), 'Click A0 here'),
  add('Let the board feel the button. Connect **pin 2** to the **right side** of the button.', u('2'), h('j16'), 'Click pin 2 here'),
]
const done = withTasks(start, tasks)

const small = swap(CODE, 'analogRead(KNOB);', 'analogRead(KNOB) / 10;')
const empty = swap(small, '  EEPROM.get(PLACE, saved);', '  EEPROM.get(PLACE, saved);\n  if (saved == -1) {\n    saved = 0;\n  }')
const record = swap(empty, `    saved = analogRead(KNOB) / 10;
    EEPROM.put(PLACE, saved);
    Serial.print("New: ");
    Serial.println(saved);
    delay(300);`, `    int score = analogRead(KNOB) / 10;
    if (score > saved) {
      saved = score;
      EEPROM.put(PLACE, saved);
      Serial.print("New: ");
      Serial.println(saved);
    }
    delay(300);`)
/** Turn the knob, press for a moment, let go. The text of this press can be read after it. */
const play = (turn: number) => [set({ 'pot1.turn': turn, 'btn1.down': true }), wait(0.2), { set: { 'btn1.down': false }, keep: true as const }, wait(0.4)]

export const remember: Lesson = {
  id: 'remember', kind: 'lesson', n: 23, title: 'Remember after Restart', about: 'Keep a number when the board starts again', shows: ['button', 'potentiometer'],
  teaches: ['EEPROM', 'get', 'put'],
  start,
  steps: [
    {
      kind: 'predict',
      ask: 'A normal box such as `int saved` is empty again after each start. This code also writes the number into a second memory, called **EEPROM**. You save 700 and click **Restart**. What does the board know?',
      choices: ['It still knows 700', 'It starts at 0 again', 'It picks a new number'], answer: 0,
      why: 'EEPROM is like a notebook. What stands in it is still there after a restart. Let us build it.',
      look: [at('Knob: chooses a number', { part: 'pot1' }), at('Button: saves it', { part: 'btn1' })],
    },
    { kind: 'build', intro: 'The knob chooses a number. The button saves it. Both signal wires are missing.', tasks },
    {
      kind: 'run',
      say: 'Click **Run**.', then: 'Turn the knob and press the button. Then click **Restart**, next to Run. What does the first line in the Serial monitor say now?',
      until: { said: 'Saved: \\d' },
      point: at('Save, then click Restart', { el: 'restart' }),
      pass: 'The board started again, but your number is still there.',
    },
    {
      kind: 'measure',
      say: 'Now click **Stop**, and then **Run**. Look at the number after `Saved:` again.',
      until: { said: 'Saved: -1' },
      point: at('Click Stop, then Run', { el: 'run' }), also: { el: 'serial' },
      pass: 'Here the number is gone, because in Banao **Stop** puts a new, empty board on the table. A real board keeps its number for years, even without power.',
    },
    {
      kind: 'read',
      parts: [
        { at: { line: '#include' }, label: 'Help for the memory', say: ['`EEPROM.h` is a library that comes with the board. It reads and writes the lasting memory.'] },
        { at: { line: 'PLACE = 0' }, label: 'Which page', say: ['The memory has 1024 small places, with the numbers 0 to 1023. An `int` needs **two** of them.', 'So this number fills places 0 and 1. A second number would start at place 2.'] },
        { at: { line: 'EEPROM.get' }, label: 'Looks it up', say: ['`EEPROM.get` copies the number from the memory into the box `saved`. It happens once, at the start.', 'In a new board nobody has written anything. Then you get **-1**.'] },
        { at: { line: 'EEPROM.put' }, label: 'Writes it down', say: ['`EEPROM.put` writes the number into the memory. First the place, then the box.', 'Each place can be written about 100000 times. Then it wears out. So save when something new happens, and not all the time.'] },
      ],
      quiz: {
        ask: 'The code writes a number into the box `saved`, but it does not use `EEPROM.put`. What is there after Restart?', choices: ['The new number', 'The number that was put there before'], answer: 1,
        right: 'Yes! Only what you put into the EEPROM is still there after a restart.', wrong: 'Not quite. The box is empty after a restart. Only EEPROM.put writes into the lasting memory.',
        point: at('This line saves', { line: 'EEPROM.put' }),
      },
    },
    {
      kind: 'fix',
      broken: { project: done, code: swap(CODE, 'EEPROM.get(PLACE, saved)', 'EEPROM.get(10, saved)') },
      say: 'We changed one thing. You can save a number, but after **Restart** the board always says -1. Find out why, and put it right.',
      checks: [
        wait(0.3), ...play(0.5), see({ said: 'New: 51\\d' }, 'The button was pressed, but no new number was printed.'),
        restart, wait(0.4), see({ said: 'Saved: 51\\d' }, 'After Restart, the board did not know the number that was saved.'),
        ...play(0.2), restart, wait(0.4), see({ said: 'Saved: 20\\d' }, 'A second number was saved, but after Restart the board did not know it.'),
      ],
      hints: hints(
        { say: 'Two lines use the memory. One writes and one reads. Compare them.', point: at('This one writes', { line: 'EEPROM.put' }) },
        { say: 'The number is written on one page of the notebook. On which page does the board look for it?', point: at('This one reads', { line: 'EEPROM.get' }) },
        { say: 'It writes at `PLACE`, which is 0, but it reads at 10. Write `PLACE` in place of `10`.', point: at('Change the 10', { line: 'EEPROM.get' }) },
      ),
      pass: 'Fixed. Write and read in the same place. A name such as PLACE helps you with that.',
      answer: { code: CODE },
    },
    {
      kind: 'change',
      edits: [
        {
          say: 'Make a game of it. The knob is your score, and scores up to 102 are nicer than 1023. Write `/ 10` after `analogRead(KNOB)`, before the `;`. Then click **Run**.',
          point: at('Divide by 10 here', { line: 'analogRead(KNOB)' }),
          checks: [
            wait(0.3), ...play(1), see({ said: 'New: 102\\s*$' }, 'The knob was all the way right, but the score was not 102.'),
            restart, wait(0.4), see({ said: 'Saved: 102\\s*$' }, 'After Restart, the score of 102 was gone.'),
          ],
          pass: 'A score from 0 to 102, and the board remembers it.',
          answer: small,
        },
        {
          say: 'A new board says -1. That looks odd for a score. Type this under `EEPROM.get`, so that an empty memory counts as 0. Then click **Run**.',
          example: 'if (saved == -1) {\n  saved = 0;\n}',
          point: at('Type under this line', { line: 'EEPROM.get' }),
          checks: [
            wait(0.4), see({ said: 'Saved: 0\\s*$' }, 'A new board did not say Saved: 0.'),
            ...play(0.5), restart, wait(0.4), see({ said: 'Saved: 51\\s*$' }, 'After Restart, a score of 51 was gone.'),
          ],
          pass: 'Now the first player starts at 0.',
          answer: empty,
        },
      ],
    },
    {
      kind: 'challenge',
      say: 'Your turn. Keep the **best score**. When somebody presses, save and print the score only if it is **higher** than the saved one. A lower score changes nothing and prints nothing. After Restart, the best score must still be there.',
      pieces: [
        { code: 'int score = analogRead(KNOB) / 10;', does: 'Puts the score of this player into a new box.' },
        { code: 'if (score > saved) { }', does: 'Asks: is it higher than the best one? What stands between `{` and `}` happens only then.' },
        { code: 'saved = score;', does: 'The new score becomes the best one.' },
      ],
      checks: [
        wait(0.3), ...play(0.5), see({ said: 'New: 51\\s*$' }, 'The first player had 51, but it was not printed as the new best score.'),
        ...play(0.2), see({ said: 'New', not: true }, 'The second player had only 20, but it was printed as a new best score.'),
        restart, wait(0.4), see({ said: 'Saved: 51\\s*$' }, 'After Restart, the best score of 51 was gone.'),
        ...play(0.8), see({ said: 'New: 81\\s*$' }, 'The third player had 81, but it was not printed as the new best score.'),
        restart, wait(0.4), see({ said: 'Saved: 81\\s*$' }, 'After Restart, the best score of 81 was gone.'),
      ],
      hints: hints(
        { say: 'The code puts each score into `saved` at once. So the best score is lost before you can compare. The new score needs a box of its own.', point: at('This line comes too early', { line: 'analogRead(KNOB)' }) },
        { say: 'Now ask a question with `>`: is the new score higher than `saved`? Which lines should happen only then?', point: at('These lines', { line: 'EEPROM.put', to: 'println' }) },
        { say: 'Write `int score = analogRead(KNOB) / 10;`. Then ask `if (score > saved)`. Inside the `{ }`, write `saved = score;` and the lines that save and print.', point: at('Start with this line', { line: 'analogRead(KNOB)' }) },
      ),
      pass: 'You did it! Game machines remember the best score in the same way.',
      answer: { code: record },
    },
  ],
}
