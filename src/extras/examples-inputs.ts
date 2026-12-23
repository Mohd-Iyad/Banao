// Finished projects with the turning knob, and with the sensors for touch, sound, flame and rain
import { h, led, plug, project, resistor, stand, u, type W } from '../lessons/data/helpers'
import type { Example } from './examples'

const LAMP = [resistor('r1', 'h15', 'h20'), led('led1', 'g20', 'g19', 'yellow')], LAMP_WIRES: W[] = [[u('GND.2'), h('j19')], [u('9'), h('j15'), 'green']]

const turned: Example = {
  id: 'turning-lamp', about: 'Turn a knob with clicks to make a lamp brighter, and press it to switch the lamp off.', tryThis: 'Click the two arrows beside the knob. Then change 15 to 50 to need fewer clicks.',
  project: project('Lamp with a turning knob', `#include <Encoder.h>

const int LAMP = 9;
const int PRESS = 4;

Encoder knob(3, 2);   // the pins of DT and CLK

void setup() {
  pinMode(PRESS, INPUT_PULLUP);
  Serial.begin(9600);
}

void loop() {
  int clicks = knob.read() / 4;   // it counts 4 for each click
  if (digitalRead(PRESS) == LOW) {
    knob.write(0);
  }
  int light = constrain(clicks * 15, 0, 255);
  analogWrite(LAMP, light);
  Serial.println(clicks);
  delay(50);
}
`, [plug('encoder', 'knob1', ['g11', 'g10', 'g9', 'g8', 'g7']), ...LAMP], [...LAMP_WIRES, [u('5V'), h('j8')], [u('GND.1'), h('j7')], [u('2'), h('j11'), 'yellow'], [u('3'), h('j10'), 'blue'], [u('4'), h('j9'), 'violet']]),
}

const touched: Example = {
  id: 'touch-lamp', about: 'One touch switches the lamp on, and the next one switches it off.', tryThis: 'Hold the round field of the touch sensor. Does the lamp change again if you hold it longer?',
  project: project('Touch lamp', `const int FINGER = 2;
const int LAMP = 9;

bool on = false;
int before = LOW;

void setup() {
  pinMode(FINGER, INPUT);
  pinMode(LAMP, OUTPUT);
}

void loop() {
  int now = digitalRead(FINGER);
  if (now == HIGH && before == LOW) {   // a new touch
    on = !on;
    digitalWrite(LAMP, on);
  }
  before = now;
  delay(20);
}
`, [plug('touch', 'touch1', ['g9', 'g8', 'g7']), ...LAMP], [...LAMP_WIRES, [u('GND.1'), h('j9')], [u('5V'), h('j7')], [u('2'), h('j8'), 'blue']]),
}

const clapped: Example = {
  id: 'clap-lamp', about: 'Clap once and the lamp goes on. Clap again and it goes off.', tryThis: 'Click the microphone to clap. Then move "DO switches at" to the left, and try a little noise.',
  project: project('Clap lamp', `const int SOUND = 2;
const int LAMP = 9;

bool on = false;

void setup() {
  pinMode(SOUND, INPUT);
  pinMode(LAMP, OUTPUT);
}

void loop() {
  if (digitalRead(SOUND) == LOW) {   // it is loud
    on = !on;
    digitalWrite(LAMP, on);
    delay(500);                      // one clap counts once
  }
}
`, [plug('sound', 'sound1', ['g10', 'g9', 'g8', 'g7']), ...LAMP], [...LAMP_WIRES, [u('5V'), h('j10')], [u('GND.1'), h('j9')], [u('2'), h('j8'), 'blue']]),
}

const fire: Example = {
  id: 'fire-alarm', about: 'An alarm that beeps faster as a flame comes nearer.', tryThis: 'Move the slider "Flame" slowly to the right, and listen.',
  project: project('Fire alarm', `const int FLAME = A0;
const int BUZZER = 8;

void setup() {
  pinMode(BUZZER, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int value = analogRead(FLAME);   // lower means nearer
  Serial.println(value);
  if (value < 700) {
    tone(BUZZER, 1500);
    delay(80);
    noTone(BUZZER);
    delay(value / 2);
  } else {
    delay(100);
  }
}
`, [plug('flame', 'flame1', ['g10', 'g9', 'g8', 'g7']), plug('buzzer', 'buz1', ['g25', 'g22'])], [[u('5V'), h('j10')], [u('GND.1'), h('j9')], [u('GND.2'), h('j22')], [u('A0'), h('j7'), 'blue'], [u('8'), h('j25'), 'violet']]),
}

const roof: Example = {
  id: 'rain-roof', about: 'A motor arm closes the roof when it starts to rain.', tryThis: 'Move the slider "Rain". Then change 600 to 300: now it waits for more water.',
  project: project('Roof against rain', `#include <Servo.h>

const int RAIN = A0;
Servo roof;

void setup() {
  roof.attach(9);
  Serial.begin(9600);
}

void loop() {
  int value = analogRead(RAIN);   // lower means wetter
  Serial.println(value);
  if (value < 600) {
    roof.write(170);   // closed
  } else {
    roof.write(80);    // open
  }
  delay(200);
}
`, [plug('rain', 'rain1', ['g7', 'g6', 'g5', 'g4']), stand('servo', 'servo1', [35, 33])], [
    [u('5V'), h('tp15')], [u('GND.1'), h('tn16')], [h('tp7'), h('j7')], [h('tn5'), h('j6')], [u('A0'), h('j4'), 'blue'],
    [h('tn24'), 'servo1:GND', undefined, [[33.6, 31], [33.6, 37]]], [h('tp25'), 'servo1:V+', undefined, [[32.7, 30], [32.7, 38]]], [u('9'), 'servo1:SIG', 'yellow', [[15.4, -1], [31.8, -1], [31.8, 39]]],
  ]),
}

export const INPUT_EXAMPLES: Example[] = [turned, touched, clapped, fire, roof]
