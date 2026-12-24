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
  add('Let the board feel the button. Connect **pin 2** to its **right side**.', u('2'), h('j4'), 'Click pin 2 here'),
  add('Green means you win. Connect **pin 10** to the **resistor of the green LED**.', u('10'), h('j11'), 'Click pin 10 here'),
  add('Red means you lose. Connect **pin 11** to the **resistor of the red LED**.', u('11'), h('j17'), 'Click pin 11 here'),
  add('Let the board make a sound. Connect **pin 12** to the **+ leg** of the buzzer.', u('12'), h('j28'), 'Click pin 12 here'),
]
const round = swap(CODE, `  digitalWrite(WIN, digitalRead(BUTTON));
  digitalWrite(LOSE, digitalRead(BUTTON));`, `  if (digitalRead(BUTTON) == HIGH) {
    digitalWrite(WIN, HIGH);
    delay(1000);
    digitalWrite(WIN, LOW);
  }`)
const loud = swap(round, `    digitalWrite(WIN, HIGH);
    delay(1000);
    digitalWrite(WIN, LOW);`, `    digitalWrite(WIN, HIGH);
    tone(BUZZER, 1000);
    delay(1000);
    digitalWrite(WIN, LOW);
    noTone(BUZZER);`)
const coin = swap(loud, `    digitalWrite(WIN, HIGH);
    tone(BUZZER, 1000);
`, `    int luck = random(2);
    if (luck == 1) {
      digitalWrite(WIN, HIGH);
      tone(BUZZER, 1000);
    }
`)
const answer = swap(swap(coin, `    }
    delay(1000);`, `    } else {
      digitalWrite(LOSE, HIGH);
      tone(BUZZER, 200);
    }
    delay(1000);`), `    digitalWrite(WIN, LOW);
`, `    digitalWrite(WIN, LOW);
    digitalWrite(LOSE, LOW);
`)
/** One short press, then a look at the board */
const press = [set({ 'btn1.down': true }), wait(0.2), set({ 'btn1.down': false }), wait(0.25)]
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
      pass: 'Both LEDs work. First, let us see what the code does.',
    },
    {
      kind: 'read',
      parts: [
        { at: { line: 'BUTTON =', to: 'BUZZER =' }, label: 'Four names', say: ['Each part has its own pin, and each pin has a name. `WIN` is the green LED. `LOSE` is the red LED.'] },
        { at: { line: 'randomSeed' }, label: 'Mixes the numbers', say: ['Soon the board will pick a number by chance. This line mixes the numbers first, so each game is different.', 'It is in `setup`, so it runs once.'] },
        { at: { line: 'digitalWrite(WIN' }, label: 'Copies the button', say: ['Read this line from the inside out. `digitalRead(BUTTON)` asks: is the button pressed? The answer is `HIGH` for yes and `LOW` for no.', '`digitalWrite` then gives that answer to the green LED. So the LED does what the button does.'] },
        { at: { line: 'digitalWrite(LOSE' }, label: 'The same for red', say: ['This line does the same for the red LED. That is why both LEDs come on together.', 'A real game needs more: a question, a wait and a bit of luck. You will add them one at a time.'] },
      ],
      quiz: {
        ask: 'The button is pressed. What does `digitalRead(BUTTON)` answer?', choices: ['HIGH', 'LOW', '2'], answer: 0,
        right: 'Yes! HIGH means that the button is pressed.', wrong: 'Not quite. Pressed is on, and on is HIGH.',
        point: at('The question is in this line', { line: 'digitalWrite(WIN' }),
      },
    },
    {
      kind: 'change',
      edits: [
        {
          say: 'First, make one round of the game. For now, every press wins. Remove the two lines in `loop`, type these lines there, then click **Run** and press the button.',
          example: 'if (digitalRead(BUTTON) == HIGH) {\n  digitalWrite(WIN, HIGH);\n  delay(1000);\n  digitalWrite(WIN, LOW);\n}',
          point: at('Change these two lines', { line: 'digitalWrite(WIN', to: 'digitalWrite(LOSE' }),
          checks: [
            wait(0.3), see(dark('led1'), 'The green LED was on before anybody pressed the button.'), ...press,
            see(lit('led1'), 'The green LED did not stay on after a short press.'), see(dark('led2'), 'The red LED came on too. Remove its line for now.'),
            wait(1.2), see(dark('led1'), 'The green LED did not go off after one second.'),
          ],
          pass: 'One short press now gives one full second of light. Everything between `{` and `}` happens only after a press.',
          answer: round,
        },
        {
          say: 'Add a winning sound. `tone` starts it, above the wait. `noTone` stops it, after the wait. Add the two new lines, then click **Run**.',
          example: 'digitalWrite(WIN, HIGH);\ntone(BUZZER, 1000);\ndelay(1000);\ndigitalWrite(WIN, LOW);\nnoTone(BUZZER);',
          point: at('One line goes above this, one goes below', { line: 'delay' }),
          checks: [
            wait(0.3), see(quiet('buz1'), 'The buzzer sounded before anybody pressed the button.'), ...press,
            see(lit('led1'), 'The green LED did not come on.'), see(pitch(900, 1100), 'The button was pressed, but there was no sound of 1000.'),
            wait(1.2), see(calm, 'The sound or the light did not stop after one second.'),
          ],
          pass: 'Light and sound start together and stop together.',
          answer: loud,
        },
        {
          say: 'Now the luck. `random(2)` picks 0 or 1, like a coin. The box `luck` keeps it. `luck == 1` asks: is it 1? Change the two winning lines to these five lines, then click **Run**.',
          example: 'int luck = random(2);\nif (luck == 1) {\n  digitalWrite(WIN, HIGH);\n  tone(BUZZER, 1000);\n}',
          point: at('Change these two lines', { line: 'digitalWrite(WIN', to: 'tone' }),
          checks: [
            wait(0.2), ...Array.from({ length: 10 }, () => [also({ 'btn1.down': true }), wait(0.2), also({ 'btn1.down': false }), wait(1.2)]).flat(),
            see({ blinks: 'led1', atLeast: 1 }, 'The button was pressed ten times, but the green LED never came on.'),
            see({ blinks: 'led1', atMost: 9 }, 'The player won every time. Use random(2) and ask if the number is 1.'),
          ],
          pass: 'Now only some presses win. When `luck` is 0, nothing happens yet. That is your challenge.',
          answer: coin,
        },
      ],
    },
    {
      kind: 'challenge',
      say: 'Your game can win, but it cannot lose. Add the loss: when `luck` is not 1, show the **red LED** and play a low sound, `200`. After one second everything goes off, and you can play again.',
      pieces: [
        { code: 'else { }', does: 'Goes after the `}` of the question. The lines between its `{` and `}` run only when the answer was no.' },
        { code: 'digitalWrite(LOSE, HIGH);', does: 'The red LED goes on.' },
        { code: 'digitalWrite(LOSE, LOW);', does: 'The red LED goes off.' },
        { code: 'tone(BUZZER, 200);', does: 'The buzzer plays a low sound. A bigger number is a higher sound.' },
      ],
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
        see({ blinks: 'led1', atLeast: 1 }, 'The green LED never came on, so nobody can win. Some presses should win.'), see({ blinks: 'led2', atLeast: 1 }, 'The red LED never came on, so nobody can lose. Say what happens when the player loses.'),
      ],
      hints: hints(
        { say: 'The question `if (luck == 1)` says what happens for yes. Which word says what happens for no?', point: at('The question is here', { line: 'luck == 1' }) },
        { say: 'The red LED needs two lines: one to turn it on for a loss, and one to turn it off at the end. The green LED has the same two.', point: at('The green LED goes off here', { line: 'digitalWrite(WIN, LOW)' }) },
        { say: 'After the `}` of the question, write `else { digitalWrite(LOSE, HIGH); tone(BUZZER, 200); }`. After the wait, add `digitalWrite(LOSE, LOW);`.', point: at('It goes between the winning lines and the wait', { line: 'tone(BUZZER, 1000)', to: 'delay' }) },
      ),
      pass: 'You did it! Half of the presses win, but nobody knows which half.',
      answer: { code: answer },
    },
  ],
}
