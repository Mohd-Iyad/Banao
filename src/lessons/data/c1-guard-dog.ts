import type { Lesson } from '../types'
import { add, at, h, hints, plug, project, quiet, see, set, sounds, swap, u, wait } from './helpers'

const CODE = `const int TRIG = 9;
const int ECHO = 10;
const int BUZZER = 8;
const int BACK = 2;

void setup() {
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
  pinMode(BUZZER, OUTPUT);
  pinMode(BACK, INPUT);
  Serial.begin(9600);
}

void loop() {
  digitalWrite(TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  long echo = pulseIn(ECHO, HIGH);
  int distance = echo / 58;
  Serial.println(distance);
  int back = digitalRead(BACK);
  Serial.println(back);
  delay(100);
}
`
const start = project('The Guard Dog', CODE, [
  plug('ir', 'ir1', ['g5', 'g4', 'g3']), plug('buzzer', 'buz1', ['h13', 'h10']), plug('hcsr04', 'sonar1', ['c23', 'c22', 'c21', 'c20']),
], [[u('5V'), h('tp14')], [u('GND.1'), h('tn15')], [h('tp5'), h('j5')], [h('tn4'), h('j4')], [h('tn9'), h('j10')], [h('tp20'), h('e23')], [h('tn17'), h('e20')], [u('8'), h('j13')]])
const tasks = [
  add('Connect the distance sensor. **Pin 9** goes to hole **e22**, above TRIG.', u('9'), h('e22'), 'Click pin 9 here'),
  add('**Pin 10** goes to hole **e21**, above ECHO.', u('10'), h('e21'), 'Click pin 10 here'),
  add('Connect the infrared sensor. **Pin 2** goes to hole **j3**, above OUT.', u('2'), h('j3'), 'Click pin 2 here'),
]
const front = swap(CODE, '  delay(100);', `  if (distance > 0 && distance < 50) {
    tone(BUZZER, 800);
  } else {
    noTone(BUZZER);
  }
  delay(100);`)
const answer = swap(CODE, '  delay(100);', `  if (distance > 0 && distance < 20) {
    tone(BUZZER, 800);
  } else if (back == LOW) {
    tone(BUZZER, 800);
  } else {
    noTone(BUZZER);
  }
  delay(100);`)
const silent = { all: [quiet('buz1'), { blinks: 'buz1', atMost: 0 }] }
const barks = { any: [sounds('buz1'), { blinks: 'buz1', atLeast: 1 }] }

export const guardDog: Lesson = {
  id: 'guard-dog', kind: 'challenge', n: 1, title: 'The Guard Dog', about: 'Beep when someone comes near', shows: ['hcsr04', 'ir', 'buzzer'], teaches: [],
  start,
  steps: [
    { kind: 'build', intro: 'This dog guards two doors. The distance sensor looks at the front door. The infrared sensor looks at the back door. Three signal wires are missing.', tasks },
    {
      kind: 'run',
      say: 'Click **Run**. The code only shows two numbers for now: first the front door, then the back door.', then: 'Drag the small thing in front of the infrared sensor, or switch on **Object in front** in **Sensors and controls**. Watch the second number.',
      until: { all: [{ control: 'ir1.near', is: true }, { said: '^0\\s*$' }] },
      point: at('Something must be near', { el: 'control:ir1.near' }),
      pass: 'Did you see it? The number is 1 when nothing is there, and **0** when something is near.',
    },
    {
      kind: 'read',
      parts: [
        { at: { line: 'int distance' }, label: 'The front door', say: ['You know this from lesson 7. The box `distance` holds centimetres. When nothing is there, the number is very big, or 0.'] },
        { at: { line: 'int back' }, label: 'The back door', say: ['The infrared sensor shines light that people cannot see. When something is near, the light comes back.', 'This sensor says `LOW` when it sees something. That is the other way round from a button.'] },
      ],
      quiz: {
        ask: 'Somebody stands at the back door. What is in the box `back`?', choices: ['HIGH', 'LOW', '20'], answer: 1,
        right: 'Yes! LOW means that something is near.', wrong: 'Not quite. Look at the number you saw when something was near.',
        point: at('This line fills the box', { line: 'int back' }),
      },
    },
    {
      kind: 'change',
      edits: [
        {
          say: 'Start with the front door only. The dog barks when something is closer than 50 cm. `distance > 0` leaves out the 0 that means nothing is there. Type these lines above `delay(100);`, then click **Run**.',
          example: 'if (distance > 0 && distance < 50) {\n  tone(BUZZER, 800);\n} else {\n  noTone(BUZZER);\n}',
          point: at('Type above this line', { line: 'delay(100)' }),
          checks: [
            set({ 'sonar1.cm': 150, 'ir1.near': false }), wait(1.3), see(silent, 'The dog barked at something 150 cm away.'),
            set({ 'sonar1.cm': 40 }), wait(1.3), see(barks, 'Somebody was 40 cm from the front door, but the dog was silent.'),
            set({ 'sonar1.cm': 0 }), wait(1.2), set({}), wait(1), see(silent, 'Nobody was at the front door, but the dog barked.'),
          ],
          pass: 'The front door is safe. The dog does not watch the back door yet.',
          answer: front,
        },
      ],
    },
    {
      kind: 'challenge',
      say: 'Two more things. The dog barks too early: change the front door to **closer than 20 cm**. It must also bark when something is at the **back door**. When nobody is there, it must be silent.',
      pieces: [
        { code: 'distance < 20', does: 'Asks: is something closer than 20 cm to the front door?' },
        { code: 'back == LOW', does: 'Asks: is something at the back door? Two `=` signs ask if two things are the same.' },
        { code: 'else if (question) { }', does: 'One more question, for when the first answer was no. Put your own question between `(` and `)`.' },
        { code: 'tone(BUZZER, 800);', does: 'The dog barks.' },
        { code: 'noTone(BUZZER);', does: 'The dog is silent.' },
      ],
      checks: [
        set({ 'sonar1.cm': 0, 'ir1.near': false }), wait(1.3), see(silent, 'The dog barked, but nobody was at a door.'),
        set({ 'sonar1.cm': 150 }), wait(1.3), see(silent, 'The dog barked at something 150 cm away.'),
        set({ 'sonar1.cm': 10 }), wait(1.3), see(barks, 'Somebody was 10 cm from the front door, but the dog was silent.'),
        set({ 'sonar1.cm': 150 }), wait(1.2), set({}), wait(1.2), see(silent, 'The visitor went away, but the dog did not stop barking.'),
        set({ 'sonar1.cm': 25 }), wait(1.3), see(silent, 'The dog barked at 25 cm. It should wait until something is closer than 20 cm.'),
        set({ 'sonar1.cm': 17 }), wait(1.3), see(barks, 'Somebody was 17 cm from the front door, but the dog was silent.'),
        set({ 'sonar1.cm': 0, 'ir1.near': true }), wait(1.3), see(barks, 'Somebody was at the back door, but the dog was silent.'),
        set({ 'ir1.near': false }), wait(1.2), set({}), wait(1.2), see(silent, 'The back door was empty again, but the dog did not stop barking.'),
      ],
      hints: hints(
        { say: 'The box `back` already knows about the back door. You need one more question, between the bark and `else`.', point: at('Your question goes in here', { line: 'distance > 0', to: 'noTone' }) },
        { say: 'Click Run. Use the slider and the switch in **Sensors and controls**, and watch the two numbers. When should each one make a sound?', point: at('Look at the numbers', { el: 'serial' }) },
        { say: 'Change 50 to 20. Then add `else if (back == LOW) { tone(BUZZER, 800); }` before the last `else`.', point: at('Change these lines', { line: 'distance > 0', to: 'noTone' }) },
      ),
      pass: 'Good dog! Both doors are safe. You can say exactly when it barks: closer than 20 cm.',
      answer: { code: answer },
    },
  ],
}
