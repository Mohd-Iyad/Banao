import type { Lesson } from '../types'
import { add, at, dark, h, hints, led, lit, plug, project, resistor, see, set, swap, u, vary, wait, withTasks } from './helpers'

const CODE = `const int KNOB = A0;
const int LED = 9;

void setup() {
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int value = analogRead(KNOB);
  analogWrite(LED, value / 4);
  Serial.println(value);
  delay(50);
}
`
const start = project('Turn a knob', CODE, [
  plug('potentiometer', 'pot1', ['g8', 'g6', 'g4']), resistor('r1', 'h15', 'h20'), led('led1', 'g20', 'g19'),
], [[u('5V'), h('j4')], [u('GND.1'), h('j8')], [u('GND.2'), h('j19')], [u('9'), h('j15'), 'green']])
const tasks = [add("One wire is missing. Connect **A0** on the board to hole **j6**, above the knob's **middle leg**.", u('A0'), h('j6'), 'Click A0 here', 'Now click this hole')]
const done = withTasks(start, tasks)

const half = swap(CODE, 'value / 4', 'value / 8')
const says = swap(half, '  delay(50);', '  if (value > 900) {\n    Serial.println("Full");\n  }\n  delay(50);')
const says2 = swap(says, '    Serial.println("Full");\n  }', '    Serial.println("Full");\n  } else {\n    Serial.println("Not full");\n  }')
const past = `const int KNOB = A0;
const int LED = 9;

void setup() {
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int value = analogRead(KNOB);
  if (value > 512) {
    analogWrite(LED, value / 4);
  } else {
    analogWrite(LED, 0);
  }
  Serial.println(value);
  delay(50);
}
`

export const turnAKnob: Lesson = {
  id: 'turn-a-knob', kind: 'lesson', n: 3, title: 'Turn a knob', about: 'Make an LED brighter and dimmer', shows: ['potentiometer', 'led'],
  teaches: ['analogRead', 'analogWrite', 'if', 'else', '>', '<', '/'],
  start,
  steps: [
    {
      kind: 'predict', ask: 'When you turn the knob to the right, what will the LED do?', choices: ['Get brighter', 'Get dimmer', 'Blink'], answer: 0,
      why: 'It gets brighter as you turn right. Let us build it and see.',
      look: [at('Knob', { part: 'pot1' }), at('LED', { part: 'led1' })],
    },
    {
      kind: 'build',
      intro: 'This knob is called a **potentiometer**. Its outside legs are joined to 5V and GND. Its middle leg gives a voltage between those two.',
      tasks,
    },
    {
      kind: 'run',
      say: 'Click **Run**. It is the blue button above the code.', then: 'Turn the knob and watch the LED.',
      until: { all: [{ control: 'pot1.turn', above: 0.75 }, lit('led1')] },
      point: at('Hold the knob and turn it right', { part: 'pot1' }),
      pass: 'It gets brighter as you turn right.',
    },
    {
      kind: 'measure',
      say: 'Turn the knob until the voltage says **2.5 V**. It is shown under Serial monitor. Which number is next to it?',
      until: { all: [{ ref: u('A0'), above: 2.35, below: 2.65 }, { said: '^(4[89]\\d|5[0-4]\\d)\\s*$' }] },
      point: at('Turn it to 2.5 V', { part: 'pot1' }), also: { el: 'volts' },
      pass: '2.5 V is half of 5 V, so the number is about half of 1023.',
    },
    {
      kind: 'read',
      parts: [
        { at: { line: 'KNOB =', to: 'LED =' }, label: 'Names', say: ['The first two lines give **names** to pins.', '`KNOB` means pin A0. `LED` means pin 9. Names are easier to remember than numbers.'] },
        { at: { line: 'void setup', to: 'Serial.begin' }, label: 'Runs once', say: ['This part runs **one time**, when the board starts.', 'The LED pin sends electricity out, and the Serial monitor starts.'] },
        { at: { line: 'void loop' }, label: 'Repeats', say: ['The board does these lines **again and again**, from top to bottom, until you click Stop.'] },
        { at: { line: 'int value' }, label: 'Reads the knob', say: ['`digitalRead` only knows on and off. `analogRead` knows everything between. It gives a number from **0 to 1023**.', 'The number goes into a box called `value`, so we can use it later.'] },
        { at: { line: 'LED, value' }, label: 'Sets the LED', say: ['`analogWrite` sets how bright the LED is, from **0** (off) to **255** (full).', '1023 is too big for the LED. So we **divide by 4**. In code, `/` means divide.', 'It only works on pins with a `~` mark, such as pin 9.'] },
        { at: { line: 'Serial.println', to: 'delay' }, label: 'Shows, then waits', say: ['`Serial.println` shows the number in the Serial monitor.', '`delay(50)` waits a tiny moment before `loop` starts again.'] },
      ],
      quiz: {
        ask: 'The knob gives **400**. What does `value / 4` send to the LED?', choices: ['400', '100', '1600'], answer: 1,
        right: 'Yes! 400 divided by 4 is 100.', wrong: 'Not quite. `/ 4` means divide by 4.',
        point: at('Look at this line', { line: 'LED, value' }),
      },
    },
    {
      kind: 'fix',
      broken: { project: vary(done, { wire: ['w5', u('A1'), h('j6')] }) },
      say: 'We changed one thing. The LED no longer follows the knob. Find out why, and put it right.',
      checks: [
        set({ 'pot1.turn': 0 }), wait(0.5), see(dark('led1'), 'The LED was still on when the knob was all the way left.'),
        set({ 'pot1.turn': 1 }), wait(0.5), see({ part: 'led1', key: 'bright', above: 0.5 }, 'The LED was not bright when the knob was all the way right.'),
        set({ 'pot1.turn': 0.3 }), wait(0.5), see({ part: 'led1', key: 'bright', above: 0.08, below: 0.4 }, 'The LED did not follow the knob when it was turned a little.'),
      ],
      hints: hints(
        { say: "Look at the wire on the knob's middle leg.", point: at('This wire', { wire: 'w5' }) },
        { say: 'Which pin does this line of the code name? Which pin is the wire on?', point: at('Look at this line', { line: 'KNOB =' }) },
        { say: 'The wire is on **A1**, but the code reads **A0**. Click the end of the wire on A1 to move it.', point: at('This end of the wire', { ref: u('A1') }) },
      ),
      pass: 'Fixed. The code and the wire now use the same pin.',
      answer: { project: done },
    },
    {
      kind: 'change',
      edits: [
        {
          say: 'Make the LED only **half** as bright. On this line, change `4` to `8`. Then click **Run**.',
          point: at('Change the number here', { line: 'LED, value' }),
          checks: [
            set({ 'pot1.turn': 0 }), wait(0.5), see(dark('led1'), 'The LED should still go off when the knob is all the way left.'),
            set({ 'pot1.turn': 1 }), wait(0.5),
            see(lit('led1'), 'The LED stayed dark when the knob was all the way right.'),
            see({ part: 'led1', key: 'bright', below: 0.65 }, 'The LED still gets fully bright.'),
            see({ part: 'led1', key: 'bright', above: 0.22 }, 'The LED is much less than half as bright. Use 8.'),
          ],
          pass: 'You changed what the board does! Turn the knob. The LED only gets half as bright.',
          answer: half,
        },
        {
          say: 'New word: `if`. It asks a question. The board does the lines inside `{ }` only when the answer is **yes**. `>` means more than, and `<` means less than. Type this above `delay`, then click **Run**.',
          example: 'if (value > 900) {\n  Serial.println("Full");\n}',
          point: at('Type under this line', { line: 'Serial.println' }),
          checks: [
            set({ 'pot1.turn': 1 }), wait(0.5), see({ said: '[A-Za-z]' }, 'No words were printed when the knob was all the way right. Check that your new lines are inside loop.'),
            set({ 'pot1.turn': 0.4 }), wait(0.3), set({}), wait(0.5), see({ said: '[A-Za-z]', not: true }, 'The words show all the time. Check the question: value > 900.'),
          ],
          pass: 'It works. Turn the knob all the way right and the Serial monitor says Full.',
          answer: says,
        },
        {
          say: 'New word: `else`. It means **otherwise**. The board does this part when the answer is **no**. Add the else part to your if, then click **Run**.',
          example: '} else {\n  Serial.println("Not full");\n}',
          point: at('Add else after this part', { line: 'Full' }),
          checks: [
            set({ 'pot1.turn': 0.4 }), wait(0.5), see({ said: '[A-Za-z]' }, 'Nothing is printed when the knob is low. Add the else part.'),
            see({ said: '^\\s*[Nn]ot' }, 'Both parts print the same words. Make the else part say Not full.'),
            set({ 'pot1.turn': 1 }), wait(0.3), set({}), wait(0.5),
            see({ said: '^\\s*[Ff]ull' }, 'The board no longer says Full when the knob is all the way right.'),
            see({ said: '^\\s*[Nn]ot', not: true }, 'The board says both at the same time. The else part belongs right after the } of the if.'),
          ],
          pass: 'Now the board chooses. Turn the knob and watch the words change.',
          answer: says2,
        },
      ],
    },
    {
      kind: 'challenge',
      say: 'Your turn. Make the LED stay **off** until the knob passes **halfway**. After that it should light up. Use `if`, `else` and `analogWrite`. Click **Run** to check your answer.',
      pieces: [
        { code: 'value > 512', does: 'Asks: is the knob past halfway?' },
        { code: 'if (question) { }', does: 'The lines between `{` and `}` run only for yes. Put your own question between `(` and `)`.' },
        { code: 'else { }', does: 'Goes after the question. Its lines run only for no.' },
        { code: 'analogWrite(LED, value / 4);', does: 'The LED lights up, brighter when you turn further.' },
        { code: 'analogWrite(LED, 0);', does: 'The LED is off.' },
      ],
      checks: [
        set({ 'pot1.turn': 0.05 }), wait(0.5), see(dark('led1'), 'The LED is on when the knob is far left. Below halfway it should be off.'),
        set({ 'pot1.turn': 0.9 }), wait(0.5), see(lit('led1'), 'The LED stayed off when the knob was past halfway.'),
        set({ 'pot1.turn': 0.44 }), wait(0.5), see(dark('led1'), 'The LED was on when the knob was below halfway.'),
        set({ 'pot1.turn': 0.57 }), wait(0.5), see(lit('led1'), 'The LED was still off when the knob was a little past halfway. It comes on too late.'),
        set({ 'pot1.turn': 1 }), wait(0.5), see(lit('led1'), 'The LED was off when the knob was all the way right.'),
        set({ 'pot1.turn': 0.2 }), wait(0.5), see(dark('led1'), 'The LED did not go off when the knob was turned back.'),
      ],
      hints: hints(
        { say: 'Look at the line that sets the LED. It works at every place of the knob.', point: at('This line sets the LED', { line: 'LED, value' }) },
        { say: 'Turn the knob to halfway and look at the number. You saw it when you measured 2.5 V.', point: at('Look at the number', { el: 'volts' }) },
        { say: 'Ask `if (value > 512)`. For yes, light the LED. For no, use `else` with `analogWrite(LED, 0);`.', point: at('Put this line inside your if', { line: 'LED, value' }) },
      ),
      pass: 'You did it! The LED waits until the knob passes halfway.',
      answer: { code: past },
    },
  ],
}
