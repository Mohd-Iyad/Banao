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
  add('Connect the button: **pin 2** to hole **j4**.', u('2'), h('j4'), 'Click pin 2 here'),
  add('Connect the LED: **pin 7** to hole **j15**.', u('7'), h('j15'), 'Click pin 7 here'),
  add('Connect the buzzer: **pin 8** to hole **j28**.', u('8'), h('j28'), 'Click pin 8 here'),
]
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
      pass: 'The button and the LED work. The buzzer waits for your code.',
    },
    {
      kind: 'challenge',
      say: 'One short press must start the LED **and** the buzzer at once. Both go on for **3 seconds**, even when the visitor lets go. Then both stop by themselves, and the bell is ready for the next visitor.',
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
        { say: 'The LED only copies the button now. The bell needs a question: is the button pressed?', point: at('Change this line', { line: 'digitalRead' }) },
        { say: 'Think about the order: both on, wait, both off. Which word waits, and how long is 3 seconds?', point: at('This all happens in loop', { line: 'void loop' }) },
        { say: 'Ask `if (digitalRead(BUTTON) == HIGH)`. Inside, turn on the LED, use `tone`, then `delay(3000)`. Then turn off the LED and use `noTone`.', point: at('Change this line', { line: 'digitalRead' }) },
      ),
      pass: 'Ding dong! Everybody hears it, and nobody has to stop it.',
      answer: { code: answer },
    },
  ],
}
