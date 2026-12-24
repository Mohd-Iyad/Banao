import type { Lesson } from '../types'
import { add, at, dark, h, hints, led, lit, plug, project, quiet, resistor, see, set, sounds, swap, u, vary, wait, withTasks } from './helpers'

const CODE = `const int MOTION = 2;
const int LED = 13;
const int BUZZER = 8;

void setup() {
  pinMode(MOTION, INPUT);
  pinMode(LED, OUTPUT);
  pinMode(BUZZER, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int moving = digitalRead(MOTION);
  digitalWrite(LED, moving);
  Serial.println(moving);
  delay(100);
}
`
const start = project('Motion alarm', CODE, [
  plug('pir', 'pir1', ['g9', 'g8', 'g7']), resistor('r1', 'h15', 'h20'), led('led1', 'g20', 'g19'), plug('buzzer', 'buz1', ['g26', 'g23'], { kind: 'active' }),
], [[u('5V'), h('tp14')], [u('GND.1'), h('tn15')], [h('tp8'), h('j9')], [h('tn6'), h('j7')], [h('tn16'), h('j19')], [h('tn20'), h('j23')], [u('13'), h('j15'), 'green']])
const tasks = [
  add('Let the board hear the sensor. Connect **pin 2** to the leg **OUT** of the motion sensor.', u('2'), h('j8'), 'Click pin 2 here'),
  add('Let the board make a sound. Connect **pin 8** to the **+ leg** of the buzzer.', u('8'), h('j26'), 'Click pin 8 here'),
]
const done = withTasks(start, tasks)

const loud = swap(CODE, '  digitalWrite(LED, moving);', '  digitalWrite(LED, moving);\n  digitalWrite(BUZZER, moving);')
const once = swap(swap(loud, 'const int BUZZER = 8;', 'const int BUZZER = 8;\nint last = LOW;'), '  Serial.println(moving);', '  if (moving != last) {\n    Serial.println(moving);\n  }\n  last = moving;')
const counter = swap(swap(once, 'int last = LOW;', 'int last = LOW;\nint visitors = 0;'), '  if (moving != last) {\n    Serial.println(moving);', '  if (moving == HIGH && last == LOW) {\n    visitors = visitors + 1;\n    Serial.println(visitors);')

export const motionAlarm: Lesson = {
  id: 'motion-alarm', kind: 'lesson', n: 16, title: 'Motion alarm', about: 'Notice when somebody walks past', shows: ['pir', 'buzzer'],
  teaches: ['!='],
  start,
  steps: [
    {
      kind: 'predict',
      ask: 'This sensor notices people who move. The LED copies the sensor. Somebody walks past and is gone after one second. What does the LED do?',
      choices: ['It goes off when the person is gone', 'It stays on a few seconds longer', 'It stays on until I click Stop'], answer: 1,
      why: 'The sensor keeps its signal on for some seconds. So even a slow board notices a fast person. Let us build it.',
      look: [at('Motion sensor', { part: 'pir1' }), at('LED', { part: 'led1' })],
    },
    {
      kind: 'build',
      intro: 'A warm body gives off heat that we cannot see. The **motion sensor** notices when that heat moves. Its middle leg, **OUT**, is then on.',
      tasks,
    },
    {
      kind: 'run',
      say: 'Click **Run**.', then: 'Drag the small thing about in front of the motion sensor, or switch on **Movement** in **Sensors and controls**. Watch the LED.',
      until: { all: [{ control: 'pir1.move', is: true }, lit('led1')] },
      point: at('Someone must move', { el: 'control:pir1.move' }),
      pass: 'The LED is on. The board knows that somebody is there.',
    },
    {
      kind: 'measure',
      say: 'Now let everybody stand still again. Watch the Serial monitor, and count the seconds until the **1** becomes a **0**.',
      until: { all: [{ control: 'pir1.move', is: false }, { said: '1\\s+0\\s*$' }] },
      point: at('Nobody must move', { el: 'control:pir1.move' }), also: { el: 'serial' },
      pass: 'It takes about 3 seconds. Many real sensors have a small screw that makes this time longer or shorter.',
    },
    {
      kind: 'read',
      parts: [
        { at: { line: 'MOTION =', to: 'BUZZER =' }, label: 'Names', say: ['Three names for three pins. The buzzer is connected, but `loop` does not use it yet.'] },
        { at: { line: 'void setup', to: 'Serial.begin' }, label: 'Runs once', say: ['The sensor pin listens. The LED pin and the buzzer pin send electricity out.', 'A real motion sensor needs up to **one minute** to wake up. Until then it may see people who are not there.'] },
        { at: { line: 'int moving' }, label: 'Asks the sensor', say: ['The sensor answers like a button: `HIGH` for movement, `LOW` for none.', 'It sends only 3.3 V. That is enough for the board to read it as `HIGH`.'] },
        { at: { line: 'LED, moving' }, label: 'Copies the answer', say: ['The LED gets the same answer as the sensor. You did this with a button in lesson 2.'] },
      ],
      quiz: {
        ask: 'A cat walks past for one second. The sensor stays on for 3 seconds after that. How long is the LED on?', choices: ['About 1 second', 'About 4 seconds', 'It never goes on'], answer: 1,
        right: 'Yes! One second of moving and 3 seconds more.', wrong: 'Not quite. The LED copies the sensor, and the sensor stays on after the cat is gone.',
        point: at('The LED copies the sensor', { line: 'LED, moving' }),
      },
    },
    {
      kind: 'fix',
      broken: { project: vary(done, { wire: ['w1', u('3V3'), h('tp14')] }) },
      say: 'We changed one thing. Now the LED does not tell the truth: it does not care who moves. Find out why, and put it right.',
      checks: [
        set({ 'pir1.move': true }), wait(1), see(lit('led1'), 'Somebody moved, but the LED stayed off.'),
        set({ 'pir1.move': false }), wait(4), see(dark('led1'), 'The LED was still on 4 seconds after the last movement.'),
      ],
      hints: hints(
        { say: 'The code is the same as before. Follow the wires of the sensor. Where does its electricity come from?', point: at('Follow this wire', { wire: 'w3' }) },
        { say: 'The red wire brings electricity to the **+** row. Read the name of the pin where it starts.', point: at('This wire', { wire: 'w1' }) },
        { say: 'The sensor needs 5 volts, but this pin gives only 3.3. Move the end of the wire from **3V3** to **5V**.', point: at('This end of the wire', { ref: u('3V3') }) },
      ),
      pass: 'Fixed. This sensor needs the full 5 volts to work.',
      answer: { project: done },
    },
    {
      kind: 'change',
      edits: [
        {
          say: 'An alarm must be loud. This buzzer is **active**: it makes its own sound, so it needs only `HIGH`. Type this under the LED line, then click **Run**.',
          example: 'digitalWrite(BUZZER, moving);',
          point: at('Type under this line', { line: 'LED, moving' }),
          checks: [
            set({ 'pir1.move': false }), wait(0.5), see(quiet('buz1'), 'The buzzer sounded when nobody was there.'),
            set({ 'pir1.move': true }), wait(0.6), see(sounds('buz1'), 'Somebody moved, but the buzzer was silent.'), see(lit('led1'), 'The LED no longer goes on when somebody moves.'),
          ],
          pass: 'Now nobody can walk past in secret.',
          answer: loud,
        },
        {
          say: 'The Serial monitor is full of the same number. New sign: `!=` means **is not the same as**. Type `int last = LOW;` under the names. Then put this in place of `Serial.println(moving);` and click **Run**.',
          example: 'if (moving != last) {\n  Serial.println(moving);\n}\nlast = moving;',
          point: at('Change this line', { line: 'Serial.println(moving)' }),
          checks: [
            set({ 'pir1.move': false }), wait(1), see({ said: '\\d', not: true }, 'The board printed a number when nothing had changed.'),
            set({ 'pir1.move': true }), wait(1.5), see({ said: '1' }, 'No 1 was printed when somebody began to move.'),
            see({ said: '1\\s+\\S', not: true }, 'The board went on printing while nothing changed.'),
            set({ 'pir1.move': false }), wait(4), see({ said: '^0\\s*$' }, 'No 0 was printed when the movement was over.'),
          ],
          pass: 'The board remembers the last answer. It speaks only when something is new.',
          answer: once,
        },
      ],
    },
    {
      kind: 'challenge',
      say: 'Your turn. **Count the visitors.** When a new person comes, print the number of visitors so far: 1, then 2, then 3. One person counts only once. Print nothing when the person leaves.',
      pieces: [
        { code: 'int visitors = 0;', does: 'A box that counts visitors. It starts at 0.' },
        { code: 'moving == HIGH', does: 'Asks: does something move now?' },
        { code: 'last == LOW', does: 'Asks: was nothing moving before?' },
        { code: '&&', does: 'Means **and**. Put it between two questions. Both answers must be yes.' },
        { code: 'visitors = visitors + 1;', does: 'Counts one more visitor.' },
        { code: 'Serial.println(visitors);', does: 'Prints the number.' },
      ],
      where: 'The new box goes at the top, above `setup`. All other lines go inside `loop`.',
      checks: [
        set({ 'pir1.move': true }), wait(1.5), see({ said: '1' }, 'The first visitor came, but no 1 was printed.'),
        see({ said: '1\\s+\\S', not: true }, 'The first visitor was counted more than once.'),
        set({ 'pir1.move': false }), wait(4), see({ said: '\\d', not: true }, 'A number was printed when the visitor left.'),
        set({ 'pir1.move': true }), wait(0.7), see({ said: '^2\\s*$' }, 'The second visitor came, but the board did not print 2.'), see(sounds('buz1'), 'The alarm no longer sounds when somebody comes.'),
        set({ 'pir1.move': false }), wait(4), set({ 'pir1.move': true }), wait(0.7), see({ said: '^3\\s*$' }, 'The third visitor came, but the board did not print 3.'),
      ],
      hints: hints(
        { say: 'You need a new box that starts at 0. Give it a name, such as `visitors`.', point: at('Make the new box under this line', { line: 'int last' }) },
        { say: 'Your question is true two times: when a person comes, and when the person leaves. Which one do you need?', point: at('Look at this question', { line: 'moving != last' }) },
        { say: 'Ask `if (moving == HIGH && last == LOW)`. Inside, write `visitors = visitors + 1;` and then print `visitors`.', point: at('Change this question', { line: 'moving != last' }) },
      ),
      pass: 'You did it! Shops count their visitors in the same way.',
      answer: { code: counter },
    },
  ],
}
