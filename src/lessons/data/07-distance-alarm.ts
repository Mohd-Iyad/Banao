import type { Lesson } from '../types'
import { add, at, h, hints, plug, project, quiet, see, set, sounds, swap, u, vary, wait, withTasks } from './helpers'

const CODE = `const int TRIG = 9;
const int ECHO = 10;
const int BUZZER = 8;

void setup() {
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
  pinMode(BUZZER, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  digitalWrite(TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  long echo = pulseIn(ECHO, HIGH);
  int distance = echo / 58;
  Serial.println(distance);
  if (distance > 0 && distance < 20) {
    tone(BUZZER, 1000);
  } else {
    noTone(BUZZER);
  }
  delay(100);
}
`
const start = project('Distance alarm', CODE, [
  plug('hcsr04', 'sonar1', ['c11', 'c10', 'c9', 'c8']), plug('buzzer', 'buz1', ['g25', 'g22']),
], [[u('5V'), h('e11')], [u('GND.1'), h('e8')], [u('GND.2'), h('j22')]])
const tasks = [
  add('Connect **pin 9** to the leg **TRIG** of the distance sensor. The board uses it to say: shout now.', u('9'), h('e10'), 'Click pin 9 here'),
  add('Connect **pin 10** to the leg **ECHO** of the distance sensor. The sensor uses it to say: I hear it.', u('10'), h('e9'), 'Click pin 10 here'),
  add('Connect **pin 8** to the **+ leg** of the buzzer.', u('8'), h('j25'), 'Click pin 8 here'),
]
const done = withTasks(start, tasks)
const swapped = vary(vary(done, { wire: ['w4', u('9'), h('e9')] }), { wire: ['w5', u('10'), h('e10')] })

const further = swap(CODE, 'distance < 20', 'distance < 50')
const beeps = swap(further, '  Serial.begin(9600);', '  Serial.begin(9600);\n  tone(BUZZER, 500);\n  delay(200);\n  noTone(BUZZER);')
const parking = `const int TRIG = 9;
const int ECHO = 10;
const int BUZZER = 8;

void setup() {
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
  pinMode(BUZZER, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  digitalWrite(TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  long echo = pulseIn(ECHO, HIGH);
  int distance = echo / 58;
  Serial.println(distance);
  if (distance > 0 && distance < 15) {
    tone(BUZZER, 1000);
  } else if (distance > 0 && distance < 50) {
    tone(BUZZER, 1000);
    delay(150);
    noTone(BUZZER);
    delay(150);
  } else {
    noTone(BUZZER);
  }
  delay(100);
}
`

export const distanceAlarm: Lesson = {
  id: 'distance-alarm', kind: 'lesson', n: 7, title: 'Distance alarm', about: 'Beep when something comes close', shows: ['hcsr04', 'buzzer'],
  teaches: ['delayMicroseconds', 'long', 'pulseIn', 'tone', 'noTone'],
  start,
  steps: [
    {
      kind: 'predict',
      ask: 'A bat finds its way in the dark by shouting and listening for the echo. This sensor does the same. When something is **near**, how fast does the echo come back?',
      choices: ['Quickly', 'Slowly', 'It never comes back'], answer: 0,
      why: 'Near means a short trip, so the echo is back quickly. The board times the echo and works out the distance.',
      look: [at('Distance sensor', { part: 'sonar1' }), at('Buzzer', { part: 'buz1' })],
    },
    { kind: 'build', intro: 'The sensor and the buzzer already have electricity. Now connect the three signal wires.', tasks },
    {
      kind: 'run',
      say: 'Click **Run**.', then: 'Drag the small thing close to the front of the sensor, or use the slider in **Sensors and controls**. Go closer than 20 cm, and listen.',
      until: { all: [{ control: 'sonar1.cm', above: 1, below: 20 }, sounds('buz1')] },
      point: at('Get this under 20 cm', { el: 'control:sonar1.cm' }),
      pass: 'Beep! The board heard an echo that came back very quickly.',
    },
    {
      kind: 'measure',
      say: 'Look at the number in the Serial monitor. It is the distance in centimetres. Drag the thing, or move the slider, until it says about **100**.',
      until: { all: [{ control: 'sonar1.cm', above: 94, below: 106 }, { said: '^(9[4-9]|10[0-6])\\s*$' }] },
      point: at('Get this to 100 cm', { el: 'control:sonar1.cm' }), also: { el: 'serial' },
      pass: 'Your sensor is a ruler made of sound. 100 cm is one metre.',
    },
    {
      kind: 'read',
      parts: [
        { at: { line: 'TRIG, HIGH', to: 'TRIG, LOW' }, label: 'Shouts', say: ['These three lines tell the sensor to shout. The sound is too high for people to hear.', '`delayMicroseconds(10)` is a very short wait. One second has a million microseconds.'] },
        { at: { line: 'long echo' }, label: 'Listens', say: ['`pulseIn` waits for the echo and tells us how long it took, in microseconds.', '`long` is a box for whole numbers that can get very big.'] },
        { at: { line: 'int distance' }, label: 'Works it out', say: ['Sound needs 58 microseconds to go one centimetre there and back.', 'So we divide the time by 58, and get centimetres.'] },
        { at: { line: 'distance > 0' }, label: 'Asks', say: ['If no echo comes back, `pulseIn` gives 0. That does not mean that something is near.', 'So we ask two questions with `&&`: is it more than 0, **and** less than 20?'] },
        { at: { line: 'tone', to: 'noTone' }, label: 'Beeps', say: ['`tone(BUZZER, 1000)` starts a sound. A bigger number makes a higher sound.', '`noTone(BUZZER)` stops it. Without this line the sound would never end.'] },
      ],
      quiz: {
        ask: 'The echo takes 580 microseconds. How far away is the object?', choices: ['10 cm', '58 cm', '580 cm'], answer: 0,
        right: 'Yes! 580 divided by 58 is 10.', wrong: 'Not quite. Divide the time by 58.',
        point: at('This line works it out', { line: 'int distance' }),
      },
    },
    {
      kind: 'fix',
      broken: { project: swapped },
      say: 'We changed something in the wiring. The Serial monitor only shows 0, and the buzzer is silent. Find out why, and put it right.',
      checks: [
        set({ 'sonar1.cm': 60 }), wait(2), see({ said: '^(5[89]|6[012])\\s*$' }, 'An object was 60 cm away, but the board did not print 60.'), see(quiet('buz1'), 'The buzzer sounded when nothing was near.'),
        set({ 'sonar1.cm': 10 }), wait(2.5), see(sounds('buz1'), 'The buzzer stayed silent when the object was 10 cm away.'),
      ],
      hints: hints(
        { say: 'The sensor never hears the word shout. Look at its two signal wires.', point: at('These two wires', { refs: [h('e9'), h('e10')] }) },
        { say: 'Read the names on the sensor. Follow each wire to the board, and compare with the first two lines of the code.', point: at('Compare with these lines', { line: 'TRIG =', to: 'ECHO =' }) },
        { say: 'The two wires have changed places. Pin **9** belongs to TRIG in column **10**. Pin **10** belongs to ECHO in column **9**. A hole holds only one wire, so first move one end to an empty hole.', point: at('Swap these two ends', { refs: [h('e9'), h('e10')] }) },
      ),
      pass: 'Fixed. TRIG tells the sensor to shout. ECHO brings back the answer. They cannot change places.',
      answer: { project: done },
    },
    {
      kind: 'change',
      edits: [
        {
          say: 'Make the alarm notice things earlier. Change `20` to `50`, then click **Run** and move the object.',
          point: at('Change this number', { line: 'distance < 20' }),
          checks: [
            set({ 'sonar1.cm': 40 }), wait(2), see(sounds('buz1'), 'The buzzer was silent when the object was 40 cm away.'),
            set({ 'sonar1.cm': 70 }), wait(2), see(quiet('buz1'), 'The buzzer sounded when the object was 70 cm away.'),
            set({ 'sonar1.cm': 0 }), wait(3), see(quiet('buz1'), 'The buzzer sounded when nothing was there. Keep the question distance > 0.'),
          ],
          pass: 'Your alarm now notices things that are 50 cm away.',
          answer: further,
        },
        {
          say: 'A short beep is: sound on, wait, sound off. Make the board beep once when it starts. Type these lines under `Serial.begin(9600);`, then click **Run**.',
          example: 'tone(BUZZER, 500);\ndelay(200);\nnoTone(BUZZER);',
          point: at('Type under this line', { line: 'Serial.begin' }),
          checks: [
            set({ 'sonar1.cm': 200 }), wait(0.15), see(sounds('buz1'), 'There was no beep when the board started.'),
            wait(1.5), see(quiet('buz1'), 'The beep did not stop. After the wait, use noTone.'),
            wait(2), see({ blinks: 'buz1', atMost: 1 }, 'The board beeped more than once. Put the lines in setup, because setup runs once.'),
          ],
          pass: 'Beep! 500 is a lower sound than 1000. Many machines beep like this when they are ready.',
          answer: beeps,
        },
      ],
    },
    {
      kind: 'challenge',
      say: 'Your turn. Build a **parking helper** for a car. Further than 50 cm: silence. From 15 to 50 cm: short beeps with gaps. Closer than 15 cm: one long sound that does not stop.',
      pieces: [
        { code: 'distance > 0 && distance < 15', does: 'Asks: is the car closer than 15 cm? The first half leaves out the 0 that means nothing is there.' },
        { code: 'else if (question) { }', does: 'One more question, for when the first answer was no.' },
        { code: 'tone(BUZZER, 500);', does: 'The sound starts.' },
        { code: 'noTone(BUZZER);', does: 'The sound stops.' },
        { code: 'delay(150);', does: 'A short wait. Use it for the length of a beep and for the gap.' },
      ],
      checks: [
        set({ 'sonar1.cm': 120 }), wait(0.8), set({}), wait(1), see({ all: [quiet('buz1'), { blinks: 'buz1', atMost: 0 }] }, 'The buzzer sounded when the wall was 120 cm away.'),
        set({ 'sonar1.cm': 30 }), wait(3.2), see({ any: [sounds('buz1'), { blinks: 'buz1', atLeast: 1 }] }, 'The buzzer was silent when the wall was 30 cm away.'),
        see({ blinks: 'buz1', atLeast: 2 }, 'At 30 cm there was one long sound. It should be short beeps with gaps.'),
        set({ 'sonar1.cm': 8 }), wait(1.3), set({}), wait(1), see({ any: [sounds('buz1'), { blinks: 'buz1', atLeast: 1 }] }, 'The buzzer was silent when the wall was 8 cm away.'),
        see({ blinks: 'buz1', atMost: 0 }, 'At 8 cm the sound had gaps. It should not stop.'),
        wait(0.35), see(sounds('buz1'), 'At 8 cm the sound had gaps. It should not stop.'), wait(0.35), see(sounds('buz1'), 'At 8 cm the sound had gaps. It should not stop.'),
        wait(0.3), see({ blinks: 'buz1', atMost: 0 }, 'At 8 cm the sound had gaps. It should not stop.'),
        set({ 'sonar1.cm': 0 }), wait(1.5), set({}), wait(1.2), see({ all: [quiet('buz1'), { blinks: 'buz1', atMost: 0 }] }, 'The buzzer sounded when nothing was there.'),
      ],
      hints: hints(
        { say: 'You need three answers here, not two. You made three levels of light in lesson 4.', point: at('The choice is made here', { line: 'distance > 0' }) },
        { say: 'Ask about the nearest place first. If you ask `distance < 50` first, 8 cm is also a yes.', point: at('Look at this question', { line: 'distance > 0' }) },
        { say: 'First ask if it is less than 15: sound on. Then `else if` less than 50: sound on, wait, sound off, wait. `else`: sound off.', point: at('Change this part', { line: 'distance > 0' }) },
      ),
      pass: 'You did it! Real cars help drivers in the same way.',
      answer: { code: parking },
    },
  ],
}
