import type { Lesson } from '../types'
import { add, at, button, dark, h, hints, led, lit, project, resistor, see, set, swap, u, wait } from './helpers'

const CODE = `const int BUTTON_A = 2;
const int BUTTON_B = 3;
const int LED_A = 11;
const int LED_B = 12;

void setup() {
  pinMode(BUTTON_A, INPUT);
  pinMode(BUTTON_B, INPUT);
  pinMode(LED_A, OUTPUT);
  pinMode(LED_B, OUTPUT);
  Serial.begin(9600);
  randomSeed(analogRead(A0));
}

void loop() {
  digitalWrite(LED_A, digitalRead(BUTTON_A));
  digitalWrite(LED_B, digitalRead(BUTTON_B));
}
`
const start = project('Light Hunt', CODE, [
  button('btn1', 2), resistor('r1', 'h4', 'h8', 10000), button('btn2', 12), resistor('r2', 'i12', 'i8', 10000),
  resistor('r3', 'h17', 'h21'), led('led1', 'g21', 'g20', 'red'), resistor('r4', 'h23', 'h27'), led('led2', 'g27', 'g26', 'green'),
], [[u('5V'), h('tp14')], [u('GND.1'), h('tn15')], [h('tp2'), h('j2')], [h('tp12'), h('j14')], [h('tn7'), h('j8')], [h('tn17'), h('j20')], [h('tn22'), h('j26')]])
const tasks = [
  add("Connect player A's button. **Pin 2** goes to its **right side**.", u('2'), h('j4'), 'Click pin 2 here'),
  add("Connect player B's button. **Pin 3** goes to its **left side**.", u('3'), h('j12'), 'Click pin 3 here'),
  add("Connect player A's red LED. **Pin 11** goes to its **resistor**.", u('11'), h('j17'), 'Click pin 11 here'),
  add("Connect player B's green LED. **Pin 12** goes to its **resistor**.", u('12'), h('j23'), 'Click pin 12 here'),
]
const blink = swap(CODE, `  digitalWrite(LED_A, digitalRead(BUTTON_A));
  digitalWrite(LED_B, digitalRead(BUTTON_B));`, `  digitalWrite(LED_A, LOW);
  digitalWrite(LED_B, LOW);
  delay(1000);
  digitalWrite(LED_A, HIGH);
  digitalWrite(LED_B, HIGH);
  delay(1000);`)
const chance = swap(blink, '  delay(1000);', `  int pause = random(1000, 3000);
  Serial.println(pause);
  delay(pause);`)
const waits = swap(chance, '  delay(1000);', `  while (digitalRead(BUTTON_A) == LOW && digitalRead(BUTTON_B) == LOW) {
    delay(1);
  }
  delay(1000);`)
const answer = `const int BUTTON_A = 2;
const int BUTTON_B = 3;
const int LED_A = 11;
const int LED_B = 12;

void setup() {
  pinMode(BUTTON_A, INPUT);
  pinMode(BUTTON_B, INPUT);
  pinMode(LED_A, OUTPUT);
  pinMode(LED_B, OUTPUT);
  Serial.begin(9600);
  randomSeed(analogRead(A0));
}

void loop() {
  digitalWrite(LED_A, LOW);
  digitalWrite(LED_B, LOW);
  int pause = random(1000, 3000);
  Serial.println(pause);
  delay(pause);
  digitalWrite(LED_A, HIGH);
  digitalWrite(LED_B, HIGH);
  while (digitalRead(BUTTON_A) == LOW && digitalRead(BUTTON_B) == LOW) {
    delay(1);
  }
  if (digitalRead(BUTTON_A) == HIGH) {
    digitalWrite(LED_B, LOW);
  } else {
    digitalWrite(LED_A, LOW);
  }
  delay(1000);
}
`
const none = { all: [dark('led1'), dark('led2')] }, both = { all: [lit('led1'), lit('led2')] }
/** The other player's LED goes off, and the winner's stays */
const wins = (winner: string, loser: string, who: string) => [
  wait(0.3), see(lit(winner), `Player ${who} pressed first, but the LED of player ${who} went off.`), see(dark(loser), `Player ${who} pressed first, but the other LED stayed on.`),
]
const shown = (winner: string, loser: string) => [wait(0.4), see({ all: [lit(winner), dark(loser)] }, 'The winner was shown for a very short time. Leave the light on for one second.')]

export const lightHunt: Lesson = {
  id: 'light-hunt', kind: 'challenge', n: 3, title: 'Light Hunt', about: 'A speed game for two players', shows: ['button', 'led'], teaches: [],
  start,
  steps: [
    { kind: 'build', intro: 'Two players, two buttons, two LEDs. Player A has the red LED and player B has the green one. Connect the four signal wires.', tasks },
    {
      kind: 'run',
      say: 'Click **Run**. For now, each button lights its own LED.', then: 'Press both buttons, one after the other, to test them.',
      until: { all: [{ blinks: 'led1', atLeast: 1 }, { blinks: 'led2', atLeast: 1 }] },
      point: at('Press this button, then the other one', { part: 'btn1' }),
      pass: 'Both buttons and both LEDs work. Let us see what the code does, and then build the game.',
    },
    {
      kind: 'read',
      parts: [
        { at: { line: 'BUTTON_A =', to: 'LED_B =' }, label: 'Two players', say: ['`BUTTON_A` and `LED_A` belong to player A. `BUTTON_B` and `LED_B` belong to player B.'] },
        { at: { line: 'randomSeed' }, label: 'Mixes the numbers', say: ['Soon the board will pick a waiting time by chance. This line mixes the numbers first, so nobody can learn them.'] },
        { at: { line: 'digitalWrite(LED_A' }, label: 'Copies the button', say: ['Read this line from the inside out. `digitalRead(BUTTON_A)` asks: does player A press? The answer is `HIGH` for yes and `LOW` for no.', '`digitalWrite` gives that answer to the LED of player A. The next line does the same for player B.'] },
      ],
      quiz: {
        ask: 'Nobody presses. What does `digitalRead(BUTTON_A)` answer?', choices: ['LOW', 'HIGH', '1000'], answer: 0,
        right: 'Yes! LOW means that nobody presses. Remember it, you will need it soon.', wrong: 'Not quite. A button that is not pressed is off, and off is LOW.',
        point: at('The question is in this line', { line: 'digitalWrite(LED_A' }),
      },
    },
    {
      kind: 'change',
      edits: [
        {
          say: 'A round begins with both lights off. After a wait, both come on. Change the two lines in `loop` to these six lines, then click **Run**.',
          example: 'digitalWrite(LED_A, LOW);\ndigitalWrite(LED_B, LOW);\ndelay(1000);\ndigitalWrite(LED_A, HIGH);\ndigitalWrite(LED_B, HIGH);\ndelay(1000);',
          point: at('Change these two lines', { line: 'digitalWrite(LED_A', to: 'digitalWrite(LED_B' }),
          checks: [
            wait(0.5), see(none, 'An LED was on at the start. Both should be off for the first second.'),
            wait(1), see(both, 'After one second, both LEDs should be on.'), wait(1), see(none, 'After one more second, both LEDs should be off again.'),
          ],
          pass: 'Both lights go off and on together. But the wait is always the same, so the players can guess it.',
          answer: blink,
        },
        {
          say: '`random(1000, 3000)` picks a number from 1000 to 2999. The box `pause` keeps it, so you can print it and wait that long. Change the **first** `delay(1000);` to these three lines, then click **Run**.',
          example: 'int pause = random(1000, 3000);\nSerial.println(pause);\ndelay(pause);',
          point: at('Change this line', { line: 'delay' }),
          checks: [
            wait(0.9), see(none, 'The LEDs came on before one second was over.'), wait(14), see({ said: '\\d{4}' }, 'No waiting time was printed.'),
            see({ said: '(?<!\\d)(\\d{4})(?!\\d)[\\s\\S]*(?<!\\d)(?!\\1)\\d{4}(?!\\d)' }, 'The waiting time was the same every time. Use random.'),
          ],
          pass: 'Look at the Serial monitor. Each number is a new waiting time.',
          answer: chance,
        },
        {
          say: 'The lights must stay on until somebody presses. `while` does its lines again and again, as long as the answer is yes. Type these lines above the last `delay(1000);`, then click **Run**.',
          example: 'while (digitalRead(BUTTON_A) == LOW && digitalRead(BUTTON_B) == LOW) {\n  delay(1);\n}',
          point: at('Type above this line', { line: 'delay(1000)' }),
          checks: [
            wait(3.2), see(both, 'After more than 3 seconds, both LEDs should be on.'), wait(1.1), see(both, 'The LEDs went off, but nobody had pressed.'), wait(1.1), see(both, 'The LEDs went off, but nobody had pressed.'),
            set({ 'btn1.down': true }), wait(0.1), set({ 'btn1.down': false }), wait(1.3), see(none, 'Player A pressed, but the round did not end.'),
          ],
          pass: 'The board waits as long as button A is LOW **and** button B is LOW. One press ends the wait.',
          answer: waits,
        },
      ],
    },
    {
      kind: 'challenge',
      say: 'One thing is missing: who won? After the press, the LED of the **winner** stays on for one second, and the **other** LED goes off. Then a new round starts by itself.',
      pieces: [
        { code: 'if (digitalRead(BUTTON_A) == HIGH) { }', does: 'Asks: does player A press? The lines between `{` and `}` run only for yes.' },
        { code: 'else { }', does: 'Goes after the question. The lines between its `{` and `}` run only for no.' },
        { code: 'digitalWrite(LED_A, LOW);', does: 'The LED of player A goes off.' },
        { code: 'digitalWrite(LED_B, LOW);', does: 'The LED of player B goes off.' },
      ],
      checks: [
        wait(0.4), see(none, 'An LED was on at the start. Both should be off while the players wait.'),
        set({ 'btn1.down': true }), wait(0.3), see(none, 'A player pressed too early, and an LED came on. An early press should do nothing.'),
        set({ 'btn1.down': false }), wait(0.2), see(none, 'The LEDs came on before 1 second was over.'),
        wait(2.3), see(both, 'After more than 3 seconds, both LEDs should be on and stay on until somebody presses.'),
        set({ 'btn2.down': true }), ...wins('led2', 'led1', 'B'), set({ 'btn2.down': false }), ...shown('led2', 'led1'),
        wait(3.7), see(both, 'The second round did not start. Both LEDs should come on again by themselves.'),
        set({ 'btn1.down': true }), ...wins('led1', 'led2', 'A'), ...shown('led1', 'led2'),
        // Player A keeps the button down, so more rounds follow and more waiting times are printed
        wait(5.8), see({ said: '\\d{4}' }, 'No waiting time was printed. Print it before each wait.'),
        see({ any: [{ said: '(?<!\\d)(\\d{4})(?!\\d)[\\s\\S]*(?<!\\d)(?!\\1)\\d{4}(?!\\d)' }, { said: '\\d{4}\\s[\\s\\S]*\\d{4}', not: true }] }, 'The players could guess when the light comes. Pick each waiting time by chance.'),
      ],
      hints: hints(
        { say: 'After the `while` lines, somebody has pressed. That is the moment to ask who it was.', point: at('Your question goes above this line', { line: 'delay(1000)' }) },
        { say: 'If button A is HIGH, player A was first, so the LED of player B must go off. What happens for `else`?', point: at('This is how you read the buttons', { line: 'while' }) },
        { say: 'Write `if (digitalRead(BUTTON_A) == HIGH) { digitalWrite(LED_B, LOW); } else { digitalWrite(LED_A, LOW); }`.', point: at('It goes above this line', { line: 'delay(1000)' }) },
      ),
      pass: 'You made a real game for two! Find a friend and play three rounds.',
      answer: { code: answer },
    },
  ],
}
