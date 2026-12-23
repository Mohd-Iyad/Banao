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
  int back = digitalRead(BACK);
  Serial.println(distance);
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
      say: 'Click **Run**. The code only shows two numbers for now: first the front door, then the back door.', then: 'Switch on **Object in front** on the infrared sensor, and watch the second number.',
      until: { all: [{ control: 'ir1.near', is: true }, { said: '^0\\s*$' }] },
      point: at('Switch this on', { part: 'ir1' }),
      pass: 'Did you see it? The number is 1 when nothing is there, and **0** when something is near.',
    },
    {
      kind: 'read',
      parts: [
        { at: { line: 'int distance' }, label: 'The front door', say: ['You know this from lesson 7. The box `distance` holds centimetres. It is 0 when no echo comes back.'] },
        { at: { line: 'int back' }, label: 'The back door', say: ['The infrared sensor shines light that people cannot see. When something is near, the light comes back.', 'This sensor says `LOW` when it sees something. That is the other way round from a button.'] },
      ],
      quiz: {
        ask: 'Somebody stands at the back door. What is in the box `back`?', choices: ['HIGH', 'LOW', '20'], answer: 1,
        right: 'Yes! LOW means that something is near.', wrong: 'Not quite. Look at the number you saw when you switched on the object.',
        point: at('This line fills the box', { line: 'int back' }),
      },
    },
    {
      kind: 'challenge',
      say: 'Make the dog bark. The buzzer must sound when something is **closer than 20 cm** at the front door. It must also sound when something is at the back door. When nobody is there, it must be silent.',
      checks: [
        set({ 'sonar1.cm': 0, 'ir1.near': false }), wait(3), set({}), wait(1.5), see(silent, 'The dog barked, but nobody was at a door.'),
        set({ 'sonar1.cm': 150 }), wait(2), set({}), wait(1.5), see(silent, 'The dog barked at something 150 cm away.'),
        set({ 'sonar1.cm': 10 }), wait(2.5), see(barks, 'Somebody was 10 cm from the front door, but the dog was silent.'),
        set({ 'sonar1.cm': 150 }), wait(2), set({}), wait(1.5), see(silent, 'The visitor went away, but the dog did not stop barking.'),
        set({ 'sonar1.cm': 25 }), wait(2), set({}), wait(1.5), see(silent, 'The dog barked at 25 cm. It should wait until something is closer than 20 cm.'),
        set({ 'sonar1.cm': 17 }), wait(2.5), see(barks, 'Somebody was 17 cm from the front door, but the dog was silent.'),
        set({ 'sonar1.cm': 0, 'ir1.near': true }), wait(3.5), see(barks, 'Somebody was at the back door, but the dog was silent.'),
        set({ 'ir1.near': false }), wait(3), set({}), wait(1.5), see(silent, 'The back door was empty again, but the dog did not stop barking.'),
      ],
      hints: hints(
        { say: 'Both answers are already in boxes: `distance` and `back`. Your new lines go after them.', point: at('Type under this line', { line: 'println(back' }) },
        { say: 'Move the object with the sliders and watch the two numbers. When should each one make a sound?', point: at('Look at the numbers', { el: 'serial' }) },
        { say: 'Ask `if (distance > 0 && distance < 20)`, then `else if (back == LOW)`. Use `tone` in both. In `else`, use `noTone`.', point: at('Type under this line', { line: 'println(back' }) },
      ),
      pass: 'Good dog! Both doors are safe. You can say exactly when it barks: closer than 20 cm.',
      answer: { code: answer },
    },
  ],
}
