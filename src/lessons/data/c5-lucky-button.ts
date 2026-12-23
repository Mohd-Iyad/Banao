import type { Expect, Lesson } from '../types'
import { add, also, at, button, dark, h, hints, led, lit, plug, project, quiet, resistor, see, set, swap, u, wait } from './helpers'

const CODE = `const int BUTTON = 2;
const int WIN = 10;
const int LOSE = 11;
const int BUZZER = 12;

void setup() {
  pinMode(BUTTON, INPUT);
  pinMode(WIN, OUTPUT);
  pinMode(LOSE, OUTPUT);
  pinMode(BUZZER, OUTPUT);
  randomSeed(analogRead(A0));
}

void loop() {
  digitalWrite(WIN, digitalRead(BUTTON));
  digitalWrite(LOSE, digitalRead(BUTTON));
}
`
const start = project('Lucky Button', CODE, [
  button('btn1', 2), resistor('r1', 'h4', 'h8', 10000),
  resistor('r2', 'h11', 'h15'), led('led1', 'g15', 'g14', 'green'), resistor('r3', 'h17', 'h21'), led('led2', 'g21', 'g20', 'red'), plug('buzzer', 'buz1', ['g28', 'g25']),
], [[u('5V'), h('tp14')], [u('GND.1'), h('tn15')], [h('tp2'), h('j2')], [h('tn7'), h('j8')], [h('tn12'), h('j14')], [h('tn17'), h('j20')], [h('tn21'), h('j25')]])
const tasks = [
  add('Connect the button: **pin 2** to hole **j4**.', u('2'), h('j4'), 'Click pin 2 here'),
  add('Connect the green LED: **pin 10** to hole **j11**.', u('10'), h('j11'), 'Click pin 10 here'),
  add('Connect the red LED: **pin 11** to hole **j17**.', u('11'), h('j17'), 'Click pin 11 here'),
  add('Connect the buzzer: **pin 12** to hole **j28**.', u('12'), h('j28'), 'Click pin 12 here'),
]
const answer = swap(CODE, `  digitalWrite(WIN, digitalRead(BUTTON));
  digitalWrite(LOSE, digitalRead(BUTTON));`, `  if (digitalRead(BUTTON) == HIGH) {
    int luck = random(2);
    if (luck == 1) {
      digitalWrite(WIN, HIGH);
      tone(BUZZER, 1000);
    } else {
      digitalWrite(LOSE, HIGH);
      tone(BUZZER, 200);
    }
    delay(1000);
    digitalWrite(WIN, LOW);
    digitalWrite(LOSE, LOW);
    noTone(BUZZER);
  }`)
const calm: Expect = { all: [dark('led1'), dark('led2'), quiet('buz1')] }
const pitch = (above: number, below: number): Expect => ({ part: 'buz1', key: 'hz', above, below })
const fits: Expect = { any: [{ all: [lit('led1'), pitch(900, 1100)] }, { all: [lit('led2'), pitch(180, 220)] }] }

export const luckyButton: Lesson = {
  id: 'lucky-button', kind: 'challenge', n: 5, title: 'Lucky Button', about: 'Win or lose by chance', shows: ['button', 'led'], teaches: [],
  start,
  steps: [
    { kind: 'build', intro: 'Press the button and find out if you are lucky. Green means you win. Red means you lose. Connect the four signal wires.', tasks },
    {
      kind: 'run',
      say: 'Click **Run**. For now, the button turns on both LEDs.', then: 'Press the button to test them.',
      until: { all: [{ control: 'btn1.down', is: true }, lit('led1'), lit('led2')] },
      point: at('Press this button', { part: 'btn1' }),
      pass: 'Both LEDs work. Now let the board decide.',
    },
    {
      kind: 'challenge',
      say: 'When the button is pressed, the board decides **by chance**. A win is the green LED and a high sound, `1000`. A loss is the red LED and a low sound, `200`. After one second everything goes off, and you can play again.',
      checks: [
        set({ 'btn1.down': false }), wait(0.5), see(calm, 'Something was on before anybody pressed the button.'),
        set({ 'btn1.down': true }), wait(0.2), set({ 'btn1.down': false }), wait(0.25),
        see({ any: [lit('led1'), lit('led2')] }, 'The button was pressed, but no LED came on.'),
        see({ any: [dark('led1'), dark('led2')] }, 'Both LEDs came on. The player cannot see if it is a win or a loss.'),
        see({ part: 'buz1', key: 'hz', above: 20 }, 'The LED came on, but the buzzer was silent.'),
        see(fits, 'The sound did not fit the LED. A win is 1000 and a loss is 200.'),
        wait(1), see(calm, 'The round did not end. After one second, everything should go off.'),
        set({ 'btn1.down': true }), wait(0.2), also({ 'btn1.down': false }), wait(0.25), see(fits, 'The second round did not work like the first one. A win is 1000 and a loss is 200.'), wait(0.9),
        // Many short presses, all counted together: nine more after this one
        ...Array.from({ length: 9 }, () => [also({ 'btn1.down': true }), wait(0.2), also({ 'btn1.down': false }), wait(0.25), see({ any: [fits, calm] }, 'The sound did not fit the LED. A win is 1000 and a loss is 200.'), wait(0.85)]).flat(),
        see({ blinks: 'led1', atLeast: 1 }, 'The player lost every time. A win should be possible.'), see({ blinks: 'led2', atLeast: 1 }, 'The player won every time. A loss should be possible.'),
      ],
      hints: hints(
        { say: 'First ask if the button is pressed. Everything else happens inside that question.', point: at('Change this line', { line: 'digitalRead' }) },
        { say: 'You made a coin in lesson 5. Which word picks 0 or 1? Which two signs ask if two things are the same?', point: at('This line mixes the numbers', { line: 'randomSeed' }) },
        { say: 'Inside the question, write `int luck = random(2);`. If `luck == 1`, show a win, `else` show a loss. Then wait 1000 and turn everything off.', point: at('Change this line', { line: 'digitalRead' }) },
      ),
      pass: 'You did it! Half of the presses win, but nobody knows which half.',
      answer: { code: answer },
    },
  ],
}
