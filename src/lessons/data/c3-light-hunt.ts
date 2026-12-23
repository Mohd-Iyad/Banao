import type { Lesson } from '../types'
import { add, at, button, dark, h, hints, led, lit, project, resistor, see, set, u, wait } from './helpers'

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
  add("Connect player A's button: **pin 2** to hole **j4**.", u('2'), h('j4'), 'Click pin 2 here'),
  add("Connect player B's button: **pin 3** to hole **j12**.", u('3'), h('j12'), 'Click pin 3 here'),
  add("Connect player A's red LED: **pin 11** to hole **j17**.", u('11'), h('j17'), 'Click pin 11 here'),
  add("Connect player B's green LED: **pin 12** to hole **j23**.", u('12'), h('j23'), 'Click pin 12 here'),
]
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
      pass: 'Both buttons and both LEDs work. Now you can write the game.',
    },
    {
      kind: 'challenge',
      say: 'Both LEDs start **off**. The board picks a waiting time by chance, from 1 to 3 seconds, and prints it. Then both LEDs come on: press now! The first player to press wins. The LED of the winner stays on for one second, and the other goes off. Then a new round starts by itself. A press before the light does not count.',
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
        { say: 'Write the game as a list first: LEDs off, wait, LEDs on, wait for a press, show the winner. Each part is one to four lines.', point: at('The game goes in loop', { line: 'void loop' }) },
        { say: 'You know a word that waits **as long as** something is true. While both buttons are LOW, nobody has pressed.', point: at('This is how you read a button', { line: 'digitalRead' }) },
        { say: 'Use `delay(random(1000, 3000))` with a box, so you can print it. Then `while (digitalRead(BUTTON_A) == LOW && digitalRead(BUTTON_B) == LOW) { }`. Then ask who pressed.', point: at('The game goes in loop', { line: 'void loop' }) },
      ),
      pass: 'You made a real game for two! Find a friend and play three rounds.',
      answer: { code: answer },
    },
  ],
}
