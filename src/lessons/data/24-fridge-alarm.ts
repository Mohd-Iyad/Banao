import type { Lesson } from '../types'
import { add, at, dark, h, hints, led, lit, plug, project, quiet, resistor, see, set, sounds, swap, u, vary, wait, withTasks } from './helpers'

const CODE = `const int LIGHT = A0;
const int LED = 13;
const int BUZZER = 8;
const int LIMIT = 500;

void setup() {
  pinMode(LED, OUTPUT);
  pinMode(BUZZER, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int darkness = analogRead(LIGHT);
  Serial.println(darkness);
  if (darkness < LIMIT) {
    digitalWrite(LED, HIGH);
    tone(BUZZER, 1000);
  } else {
    digitalWrite(LED, LOW);
    noTone(BUZZER);
  }
  delay(200);
}
`
/** The fault is in here from the start: the ground wire of the LED (w3) is one row away from its short leg */
const start = project('Fridge alarm', CODE, [
  plug('ldr', 'ldr1', ['g5', 'g4', 'g3', 'g2']), resistor('r1', 'h15', 'h20'), led('led1', 'g20', 'g19'), plug('buzzer', 'buz1', ['g26', 'g23']),
], [[h('tp5'), h('j5')], [h('tn4'), h('j4')], [h('tn16'), h('j18')], [h('tn20'), h('j23')], [u('A0'), h('j2')], [u('13'), h('j15')], [u('8'), h('j26')]])
const tasks = [
  add('Plug the red wire in again: **5V** on the board to the long **+** row. It feeds every part.', u('5V'), h('tp14'), 'Click 5V here'),
  add('Plug the black wire in again: **GND** on the board to the long **-** row. It is the way back for every part.', u('GND.1'), h('tn15'), 'Click GND here'),
]
const repaired = vary(withTasks(start, tasks), { wire: ['w3', h('tn16'), h('j19')] })

const label = swap(CODE, '  Serial.println(darkness);', '  Serial.print("Darkness: ");\n  Serial.println(darkness);')
const tells = swap(label, '    tone(BUZZER, 1000);', '    tone(BUZZER, 1000);\n    Serial.println("Door open");')
const test = swap(tells, '  Serial.begin(9600);', '  Serial.begin(9600);\n  digitalWrite(LED, HIGH);\n  delay(1000);\n  digitalWrite(LED, LOW);\n  tone(BUZZER, 1000);\n  delay(1000);\n  noTone(BUZZER);')
const works = [
  set({ 'ldr1.light': 1 }), wait(0.8), see(lit('led1'), 'The fridge was open, but the LED stayed off.'), see(sounds('buz1'), 'The fridge was open, but the buzzer was silent.'),
  set({ 'ldr1.light': 0 }), wait(0.8), see(dark('led1'), 'The fridge was closed, but the LED was on.'), see(quiet('buz1'), 'The fridge was closed, but the buzzer sounded.'),
]

export const fridgeAlarm: Lesson = {
  id: 'fridge-alarm', kind: 'lesson', n: 24, title: 'Detective: the fridge alarm', about: 'A finished project does not work. Why?', shows: ['ldr', 'buzzer'],
  teaches: [],
  start,
  steps: [
    {
      kind: 'predict',
      ask: 'A friend built a fridge alarm. When the door is open, light comes in. Then the LED should go on and the buzzer should sound. But something is wrong, and nobody knows what. What do you do first?',
      choices: ['Move a few wires and hope', 'Run it, and see what works and what does not', 'Take it apart and build it again'], answer: 1,
      why: 'First look, then touch. The things that still work tell you where the fault cannot be. Let us do it step by step.',
      look: [at('Light sensor', { part: 'ldr1' }), at('LED', { part: 'led1' }), at('Buzzer', { part: 'buz1' })],
    },
    { kind: 'build', intro: '**Step 1: power.** Nothing works without it, so a detective checks it first. Your friend pulled out two wires to carry the project.', tasks },
    {
      kind: 'run',
      say: '**Step 2: look.** Click **Run**.', then: 'Open the fridge: in **Sensors and controls**, slide **Light** to Bright. What works, and what does not?',
      until: { all: [{ control: 'ldr1.light', above: 0.75 }, sounds('buz1')] },
      point: at('Slide this to Bright', { el: 'control:ldr1.light' }),
      pass: 'The buzzer sounds, but the LED stays dark. What you see is called the **symptom**. The buzzer works, so the sensor and the power are good.',
    },
    {
      kind: 'measure',
      say: '**Step 3: measure.** Under the Serial monitor you see the voltage at pin 13, the pin of the LED. Remember it. Then close the fridge: slide **Light** to Dark. What happens to the voltage?',
      until: { all: [{ control: 'ldr1.light', below: 0.25 }, { ref: u('13'), below: 0.5 }] },
      point: at('Slide this to Dark', { el: 'control:ldr1.light' }), also: { el: 'volts' },
      pass: 'About 5 V when the fridge is open, and 0 V when it is closed. So pin 13 does its job.',
    },
    {
      kind: 'read',
      parts: [
        { at: { line: 'LIGHT =', to: 'LIMIT =' }, label: 'Which pin is which', say: ['**Step 4: compare the code with the wires.** The code says that the LED is on pin 13 and the buzzer is on pin 8. Is that true on the breadboard?'] },
        { at: { line: 'darkness < LIMIT' }, label: 'The question', say: ['A small number means a lot of light. Below 500, the fridge is open.'] },
        { at: { line: 'LED, HIGH', to: 'tone' }, label: 'Two jobs together', say: ['The board does both lines, one after the other. You heard the buzzer, so the board was here.'] },
      ],
      quiz: {
        ask: 'The buzzer sounds. Pin 13 gives 5 V. The LED is dark. Where is the fault?', choices: ['In the code', 'In the light sensor', 'On the way from pin 13 through the LED to GND'], answer: 2,
        right: 'Yes! Everything before pin 13 works. You have to search only one small path.', wrong: 'Not quite. The code and the sensor did their job, because pin 13 gives 5 V. What comes after the pin?',
        point: at('This pin is good', { ref: u('13') }),
      },
    },
    {
      kind: 'fix', unseen: true, broken: {},
      say: '**Step 5: repair.** Follow the path of the LED with your finger, hole by hole, from pin 13 to GND. Change only **one** thing. Then click **Run** and test again.',
      checks: works,
      hints: hints(
        { say: 'Cut the path into two halves. Open **Instruments** and choose **Meter**. Put the red tip on hole **j20** and the black tip on GND. Open the fridge. Does the electricity get as far as the LED?', point: at('The Meter is in here', { el: 'instruments' }) },
        { say: 'There is voltage at j20, so the first half is good. But the electricity cannot get out of the LED. Look at its short leg.', point: at('Look at the legs', { part: 'led1' }) },
        { say: 'The short leg is in row **19**, but the black wire ends in row **18**. They do not touch. Move the end of the wire from **j18** to **j19**.', point: at('Move this end', { ref: h('j18') }) },
      ),
      pass: 'You found it! The wire was one hole away from the right row. This is one of the most common faults on real breadboards.',
      answer: { project: repaired },
    },
    {
      kind: 'change',
      edits: [
        {
          say: 'Make the next search quicker. A number with a name is better to read. Type this line above `Serial.println(darkness);`, then click **Run**.',
          example: 'Serial.print("Darkness: ");',
          point: at('Type above this line', { line: 'Serial.println(darkness)' }),
          checks: [set({ 'ldr1.light': 0.5 }), wait(0.8), see({ said: 'Darkness: \\d+\\s*$' }, 'There is no Darkness and a number on one line.'), ...works],
          pass: 'Now everybody knows what the number means.',
          answer: label,
        },
        {
          say: 'Let the board tell what it decided. Type this under the `tone` line, then click **Run**. Open and close the fridge.',
          example: 'Serial.println("Door open");',
          point: at('Type under this line', { line: 'tone(BUZZER, 1000)' }),
          checks: [
            set({ 'ldr1.light': 1 }), wait(0.8), see({ said: '[Dd]oor open' }, 'The fridge was open, but the board did not say Door open.'),
            set({ 'ldr1.light': 0 }), wait(0.5), set({}), wait(0.8), see({ said: '[Dd]oor open', not: true }, 'The fridge was closed, but the board said Door open.'), ...works,
          ],
          pass: 'If the board says Door open and the LED is dark, you know at once that the code is good.',
          answer: tells,
        },
      ],
    },
    {
      kind: 'challenge',
      say: 'Your turn. Many machines **test themselves** when they start. In `setup`, under `Serial.begin`, switch the LED on for 1 second. Then switch it off, and let the buzzer sound for 1 second. After that the alarm works as before.',
      pieces: [
        { code: 'digitalWrite(LED, HIGH);', does: 'The LED goes on.' },
        { code: 'digitalWrite(LED, LOW);', does: 'The LED goes off.' },
        { code: 'tone(BUZZER, 1000);', does: 'The buzzer starts to sound.' },
        { code: 'noTone(BUZZER);', does: 'The buzzer stops.' },
        { code: 'delay(1000);', does: 'The board waits for 1 second.' },
      ],
      where: 'At the end of `setup`, under `Serial.begin(9600);` and before the last `}`.',
      checks: [
        set({ 'ldr1.light': 0 }), wait(0.5), see(lit('led1'), 'The LED was off after the start. The test begins with the LED.'), see(quiet('buz1'), 'The buzzer sounded together with the LED. First comes the LED, then the buzzer.'),
        wait(1), see(dark('led1'), 'The LED was still on after 1 second.'), see(sounds('buz1'), 'The buzzer was silent in the second part of the test.'),
        wait(1), see(quiet('buz1'), 'The buzzer went on for too long. The test should be over after 2 seconds.'), see(dark('led1'), 'The LED was on after the test, but the fridge was closed.'), ...works,
      ],
      hints: hints(
        { say: 'What stands in `setup` happens once, at the start. That is the right place for a test.', point: at('Type under this line', { line: 'Serial.begin' }) },
        { say: 'It is like a traffic light: switch something on, wait, switch it off. First do it with the LED, and then with the buzzer.', point: at('Here in setup', { line: 'void setup', to: 'Serial.begin' }) },
        { say: 'Write LED `HIGH`, `delay(1000);` and LED `LOW`. Under them write `tone(BUZZER, 1000);`, `delay(1000);` and `noTone(BUZZER);`.', point: at('Type under this line', { line: 'Serial.begin' }) },
      ),
      pass: 'You did it! Now a broken LED or a loose wire shows itself at every start.',
      answer: { code: test },
    },
  ],
}
