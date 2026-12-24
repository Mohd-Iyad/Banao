import type { Lesson } from '../types'
import { add, at, button, dark, h, hints, led, lit, plug, project, quiet, resistor, see, set, sounds, swap, u, wait } from './helpers'

const CODE = `const int BUTTON = 2;
const int LED = 7;
const int BUZZER = 8;

void setup() {
  pinMode(BUTTON, INPUT);
  pinMode(LED, OUTPUT);
  pinMode(BUZZER, OUTPUT);
}

void loop() {
  digitalWrite(LED, digitalRead(BUTTON));
}
`
const start = project('Smart Doorbell', CODE, [
  button('btn1', 2), resistor('r1', 'h4', 'h8', 10000), resistor('r2', 'h15', 'h20'), led('led1', 'g20', 'g19', 'yellow'), plug('buzzer', 'buz1', ['g28', 'g25']),
], [[u('5V'), h('tp14')], [u('GND.1'), h('tn15')], [h('tp2'), h('j2')], [h('tn7'), h('j8')], [h('tn16'), h('j19')], [h('tn21'), h('j25')]])
const tasks = [
  add('Let the board feel the button. Connect **pin 2** to its **right side**.', u('2'), h('j4'), 'Click pin 2 here'),
  add('Let the board switch the LED. Connect **pin 7** to its **resistor**.', u('7'), h('j15'), 'Click pin 7 here'),
  add('Let the board ring. Connect **pin 8** to the **+ leg** of the buzzer.', u('8'), h('j28'), 'Click pin 8 here'),
]
const light = swap(CODE, '  digitalWrite(LED, digitalRead(BUTTON));', `  if (digitalRead(BUTTON) == HIGH) {
    digitalWrite(LED, HIGH);
    delay(1000);
    digitalWrite(LED, LOW);
  }`)
const answer = swap(CODE, '  digitalWrite(LED, digitalRead(BUTTON));', `  if (digitalRead(BUTTON) == HIGH) {
    digitalWrite(LED, HIGH);
    tone(BUZZER, 800);
    delay(3000);
    digitalWrite(LED, LOW);
    noTone(BUZZER);
  }`)
const rings = { all: [lit('led1'), sounds('buz1')] }, calm = { all: [dark('led1'), quiet('buz1')] }

export const smartDoorbell: Lesson = {
  id: 'smart-doorbell', kind: 'challenge', n: 4, title: 'Smart Doorbell', about: 'Ring, then stop by itself', shows: ['button', 'buzzer'], teaches: [],
  start,
  steps: [
    { kind: 'build', intro: 'A good doorbell rings long enough to hear, and then stops by itself. Connect the three signal wires.', tasks },
    {
      kind: 'run',
      say: 'Click **Run**. For now, the LED copies the button.', then: 'Press the button to test it.',
      until: { all: [{ control: 'btn1.down', is: true }, lit('led1')] },
      point: at('Press this button', { part: 'btn1' }),
      pass: 'The button and the LED work. Now let us see how the code does it.',
    },
    {
      kind: 'read',
      parts: [
        { at: { line: 'BUTTON =', to: 'BUZZER =' }, label: 'Three names', say: ['Each part has its own pin, and each pin has a name.'] },
        { at: { line: 'pinMode(BUTTON', to: 'pinMode(BUZZER' }, label: 'Listen or work', say: ['`INPUT` means that the board listens to this pin. The button is an input.', '`OUTPUT` means that the board works this pin. The LED and the buzzer are outputs.'] },
        { at: { line: 'digitalWrite(LED' }, label: 'Copies the button', say: ['Read this line from the inside out. `digitalRead(BUTTON)` asks: is the button pressed? The answer is `HIGH` for yes and `LOW` for no.', '`digitalWrite` gives that answer to the LED. So the light stops as soon as the visitor lets go.'] },
      ],
      quiz: {
        ask: 'The visitor lets go of the button. What does the LED do now?', choices: ['It goes off at once', 'It stays on for 3 seconds', 'It blinks'], answer: 0,
        right: 'Yes! The LED only copies the button. A good doorbell should go on for longer.', wrong: 'Not quite. The LED does the same as the button.',
        point: at('This line copies the button', { line: 'digitalWrite(LED' }),
      },
    },
    {
      kind: 'change',
      edits: [
        {
          say: 'Make the light go on after the visitor lets go. Ask a question, then: on, wait, off. Change the line in `loop` to these lines, click **Run** and press the button for a moment.',
          example: 'if (digitalRead(BUTTON) == HIGH) {\n  digitalWrite(LED, HIGH);\n  delay(1000);\n  digitalWrite(LED, LOW);\n}',
          point: at('Change this line', { line: 'digitalWrite(LED' }),
          checks: [
            wait(0.3), see(dark('led1'), 'The LED was on before anybody pressed the button.'), set({ 'btn1.down': true }), wait(0.2), set({ 'btn1.down': false }), wait(0.3),
            see(lit('led1'), 'The LED went off as soon as the visitor let go.'), wait(1.2), see(dark('led1'), 'The LED did not go off after one second.'),
          ],
          pass: 'One short press, one full second of light. The lines between `{` and `}` run only after a press.',
          answer: light,
        },
      ],
    },
    {
      kind: 'challenge',
      say: 'Now make it a real bell. One short press must start the LED **and** the buzzer. Both go on for **3 seconds**, then both stop by themselves. You need `tone`, `noTone` and a longer wait.',
      pieces: [
        { code: 'tone(BUZZER, 800);', does: 'The buzzer starts to ring. It goes on until you stop it.' },
        { code: 'noTone(BUZZER);', does: 'The buzzer stops.' },
        { code: 'delay(1000);', does: 'The board waits here. 1000 is one second, 2000 is two seconds. You can change the number.' },
      ],
      checks: [
        set({ 'btn1.down': false }), wait(1), see(calm, 'The bell rang before anybody pressed the button.'),
        set({ 'btn1.down': true }), wait(0.3), see(lit('led1'), 'The button was pressed, but the LED stayed off.'), see(sounds('buz1'), 'The button was pressed, but the buzzer was silent.'),
        set({ 'btn1.down': false }), wait(1.7), see(rings, 'The bell stopped when the visitor let go. It should go on for 3 seconds.'),
        wait(0.6), see(rings, 'The bell stopped too early. It should ring for 3 seconds.'),
        wait(1.4), see(dark('led1'), 'The LED was still on after 4 seconds.'), see(quiet('buz1'), 'The buzzer was still ringing after 4 seconds.'),
        wait(1.5), see(calm, 'The bell started again without a visitor.'),
        set({ 'btn1.down': true }), wait(0.3), see(rings, 'A second visitor pressed the button, but the bell did not ring.'),
        set({ 'btn1.down': false }), wait(4), see(calm, 'The second time, the bell did not stop.'),
      ],
      hints: hints(
        { say: 'The LED already does the right thing. The buzzer must start where the LED starts, and stop where the LED stops.', point: at('The LED starts here', { line: 'digitalWrite(LED, HIGH)' }) },
        { say: 'Think about the order: both on, wait, both off. `delay(1000)` waits for one second. How long is 3 seconds?', point: at('This is the wait', { line: 'delay' }) },
        { say: 'Above the wait, add `tone(BUZZER, 800);`. Change the wait to `delay(3000);`. Below the line that turns the LED off, add `noTone(BUZZER);`.', point: at('Change these lines', { line: 'digitalWrite(LED, HIGH)', to: 'digitalWrite(LED, LOW)' }) },
      ),
      pass: 'Ding dong! Everybody hears it, and nobody has to stop it.',
      answer: { code: answer },
    },
  ],
}
