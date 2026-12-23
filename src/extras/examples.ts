// Finished projects to open, run and change. Each one is original work and is proven by tests/extras/examples.test.ts.
import { button, h, led, plug, project, reach, resistor, stand, u, type W } from '../lessons/data/helpers'
import { motorParts, wiring as m } from '../lessons/data/motor'
import type { Project, Ref } from '../model/types'

export interface Example {
  id: string
  /** One line: what it does */
  about: string
  /** What to do once it runs */
  tryThis: string
  project: Project
  /** Pins to show on the oscilloscope, and its time per division */
  scope?: { a: Ref; b: Ref; secPerDiv: number }
}
const RAILS: W[] = [[u('5V'), h('tp14')], [u('GND.1'), h('tn15')]]

const blink: Example = {
  id: 'blink', about: 'A light that goes on and off, again and again.', tryThis: 'Change 500 to 100 in the code. What does the light do?',
  project: project('Blink', `const int LED = 13;

void setup() {
  pinMode(LED, OUTPUT);
}

void loop() {
  digitalWrite(LED, HIGH);
  delay(500);
  digitalWrite(LED, LOW);
  delay(500);
}
`, [resistor('r1', 'h15', 'h20'), led('led1', 'g20', 'g19')], [[u('GND.2'), h('j19')], [u('13'), h('j15')]]),
}

const traffic: Example = {
  id: 'traffic-lights', about: 'Red, green and yellow take turns, like at a crossing.', tryThis: 'Make the green light stay on for longer.',
  project: project('Traffic lights', `const int RED = 11;
const int YELLOW = 10;
const int GREEN = 9;

void setup() {
  pinMode(RED, OUTPUT);
  pinMode(YELLOW, OUTPUT);
  pinMode(GREEN, OUTPUT);
}

void loop() {
  digitalWrite(RED, HIGH);
  delay(3000);
  digitalWrite(RED, LOW);

  digitalWrite(GREEN, HIGH);
  delay(3000);
  digitalWrite(GREEN, LOW);

  digitalWrite(YELLOW, HIGH);
  delay(1000);
  digitalWrite(YELLOW, LOW);
}
`, [
    resistor('r1', 'h3', 'h8'), led('led1', 'g8', 'g7', 'red'), resistor('r2', 'h12', 'h17'), led('led2', 'g17', 'g16', 'yellow'), resistor('r3', 'h21', 'h26'), led('led3', 'g26', 'g25', 'green'),
  ], [[u('GND.1'), h('tn15')], [h('tn6'), h('j7')], [h('tn13'), h('j16')], [h('tn21'), h('j25')], [u('11'), h('j3'), 'orange'], [u('10'), h('j12'), 'yellow'], [u('9'), h('j21'), 'green']]),
}

const dimmer: Example = {
  id: 'dimmer', about: 'Turn a knob to make a light brighter or darker.', tryThis: 'Turn the knob slowly and watch the numbers.',
  project: project('Dimmer', `const int KNOB = A0;
const int LED = 9;

void setup() {
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int value = analogRead(KNOB);
  int light = map(value, 0, 1023, 0, 255);
  analogWrite(LED, light);
  Serial.println(light);
  delay(50);
}
`, [plug('potentiometer', 'pot1', ['g8', 'g6', 'g4']), resistor('r1', 'h15', 'h20'), led('led1', 'g20', 'g19', 'yellow')],
  [[u('5V'), h('j4')], [u('GND.1'), h('j8')], [u('GND.2'), h('j19')], [u('9'), h('j15'), 'green'], [u('A0'), h('j6'), 'blue']]),
}

const nightLight: Example = {
  id: 'night-light', about: 'The darker the room, the brighter the lamp.', tryThis: 'Move the light slider from bright to dark.',
  project: project('Night light', `const int SENSOR = A0;
const int LAMP = 9;

void setup() {
  pinMode(LAMP, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int darkness = analogRead(SENSOR);
  int light = map(darkness, 300, 900, 0, 255);
  light = constrain(light, 0, 255);
  analogWrite(LAMP, light);
  Serial.println(darkness);
  delay(100);
}
`, [plug('ldr', 'ldr1', ['g10', 'g9', 'g8', 'g7']), resistor('r1', 'h15', 'h20'), led('led1', 'g20', 'g19', 'white')],
  [[u('GND.1'), h('j9')], [u('GND.2'), h('j19')], [u('5V'), h('j10')], [u('9'), h('j15'), 'green'], [u('A0'), h('j7'), 'blue']]),
}

const beeper: Example = {
  id: 'distance-beeper', about: 'Beeps faster and faster as something comes closer.', tryThis: 'Drag the object closer to the sensor.',
  project: project('Distance beeper', `const int TRIG = 9;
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
  int distance = pulseIn(ECHO, HIGH) / 58;
  Serial.println(distance);

  if (distance > 0 && distance < 60) {
    tone(BUZZER, 1200);
    delay(40);
    noTone(BUZZER);
    delay(distance * 8);
  } else {
    delay(100);
  }
}
`, [plug('hcsr04', 'sonar1', ['c11', 'c10', 'c9', 'c8']), plug('buzzer', 'buz1', ['g25', 'g22'])],
  [[u('5V'), h('e11')], [u('GND.1'), h('e8')], [u('GND.2'), h('j22')], [u('9'), h('e10')], [u('10'), h('e9')], [u('8'), h('j25')]]),
}

const servoKnob: Example = {
  id: 'servo-knob', about: 'The arm of the servo follows your knob.', tryThis: 'Turn the knob all the way to both sides.',
  project: project('Servo knob', `#include <Servo.h>

const int KNOB = A0;
Servo arm;

void setup() {
  arm.attach(9);
  Serial.begin(9600);
}

void loop() {
  int value = analogRead(KNOB);
  int angle = map(value, 0, 1023, 0, 180);
  arm.write(angle);
  Serial.println(angle);
  delay(20);
}
`, [plug('potentiometer', 'pot1', ['g8', 'g6', 'g4']), stand('servo', 'servo1', [35, 33])], [
    ...RAILS, [h('tp4'), h('j4')], [h('tn7'), h('j8')], [u('A0'), h('j6'), 'blue'],
    [h('tn24'), 'servo1:GND', undefined, [[33.6, 31], [33.6, 37]]], [h('tp25'), 'servo1:V+', undefined, [[32.7, 30], [32.7, 38]]], [u('9'), 'servo1:SIG', 'yellow', [[15.4, -1], [31.8, -1], [31.8, 39]]],
  ]),
}

const moodLamp: Example = {
  id: 'mood-lamp', about: 'One light glides through all the colours of the rainbow.', tryThis: 'Change delay(8) to delay(2) for a faster rainbow.',
  project: project('Rainbow mood lamp', `const int RED = 11;
const int GREEN = 10;
const int BLUE = 9;

void setup() {
  pinMode(RED, OUTPUT);
  pinMode(GREEN, OUTPUT);
  pinMode(BLUE, OUTPUT);
}

void loop() {
  change(RED, GREEN);
  change(GREEN, BLUE);
  change(BLUE, RED);
}

void change(int from, int to) {
  for (int i = 0; i <= 255; i++) {
    analogWrite(from, 255 - i);
    analogWrite(to, i);
    delay(8);
  }
}
`, [plug('rgbled', 'rgb1', ['g23', 'g22', 'g21', 'g20']), resistor('r1', 'h23', 'h28'), resistor('r2', 'i21', 'i16'), resistor('r3', 'h20', 'h15')],
  [[u('GND.1'), h('tn15')], [h('tn19'), h('j22')], [u('11'), h('j28'), 'orange'], [u('10'), h('j16'), 'green'], [u('9'), h('j15'), 'blue']]),
}

const roomMonitor: Example = {
  id: 'room-monitor', about: 'Reads heat, damp and light, and beeps when it is too hot.', tryThis: 'Make it hotter than 35 °C.',
  project: project('Room monitor', `#include <DHT.h>

const int LIGHT = A0;
const int LED = 13;
const int BUZZER = 8;
DHT dht(2, DHT11);

void setup() {
  pinMode(LED, OUTPUT);
  pinMode(BUZZER, OUTPUT);
  Serial.begin(9600);
  dht.begin();
}

void loop() {
  float heat = dht.readTemperature();
  float damp = dht.readHumidity();
  int darkness = analogRead(LIGHT);
  Serial.print("Heat: ");
  Serial.print(heat);
  Serial.print("  Damp: ");
  Serial.print(damp);
  Serial.print("  Darkness: ");
  Serial.println(darkness);

  if (darkness > 600) {
    digitalWrite(LED, HIGH);
  } else {
    digitalWrite(LED, LOW);
  }
  if (heat > 35) {
    tone(BUZZER, 1000);
  } else {
    noTone(BUZZER);
  }
  delay(1000);
}
`, [plug('ldr', 'ldr1', ['g5', 'g4', 'g3', 'g2']), plug('dht11', 'dht1', ['g11', 'g10', 'g9']), resistor('r1', 'h15', 'h20'), led('led1', 'g20', 'g19'), plug('buzzer', 'buz1', ['g26', 'g23'])],
  [...RAILS, [h('tp5'), h('j5')], [h('tn4'), h('j4')], [h('tp10'), h('j11')], [h('tn8'), h('j9')], [h('tn16'), h('j19')], [h('tn20'), h('j23')], [u('13'), h('j15'), 'yellow'], [u('A0'), h('j2'), 'blue'], [u('2'), h('j10'), 'green'], [u('8'), h('j26'), 'violet']]),
}

const fan: Example = {
  id: 'fan', about: 'A fan with a speed knob. A MOSFET switches the strong 9 V part.', tryThis: 'Turn the knob and watch the fan speed up.',
  project: project('Fan with a speed knob', `const int KNOB = A0;
const int FAN = 9;

void setup() {
  pinMode(FAN, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int value = analogRead(KNOB);
  int speed = map(value, 0, 1023, 0, 255);
  analogWrite(FAN, speed);
  Serial.println(speed);
  delay(50);
}
`, [plug('potentiometer', 'pot1', ['g8', 'g6', 'g4']), ...motorParts],
  [m.ground, m.source, m.hold, m.stripe, m.batPlus, m.batMinus, m.motorPlus, m.motorMinus, [h('tn7'), h('j8')], [u('5V'), h('j4')], [u('A0'), h('j6'), 'yellow'], m.signal]),
}

const battery: Example = {
  id: 'battery-light', about: 'The simplest circuit: a battery, a resistor and a light. No code.', tryThis: 'Turn the LED round. Does it still light up?',
  project: (() => {
    const p = project('Battery and light', 'void setup() {\n\n}\n\nvoid loop() {\n\n}\n', [resistor('r1', 'h12', 'h17', 470), led('led1', 'g17', 'g16', 'green'), stand('battery9v', 'bat1', [6, 6])],
      [['bat1:+', h('j12'), 'red', [[10, 5], [4, 5], [4, 26], [11, 26]]], ['bat1:-', h('j16'), 'black', [[13, 4], [26, 4], [26, 26], [15, 26]]]])
    return { ...p, parts: p.parts.filter(x => x.id !== 'uno') }
  })(),
}

const filter: Example = {
  id: 'rc-filter', about: 'A capacitor turns sharp steps into smooth hills. See it on the oscilloscope.', tryThis: 'Click the capacitor and choose another size.',
  scope: { a: u('8'), b: u('A0'), secPerDiv: 0.02 },
  project: project('Smooth the steps', `const int STEPS = 8;
const int SMOOTH = A0;

void setup() {
  pinMode(STEPS, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  digitalWrite(STEPS, HIGH);
  delay(25);
  Serial.println(analogRead(SMOOTH));
  digitalWrite(STEPS, LOW);
  delay(25);
  Serial.println(analogRead(SMOOTH));
}
`, [resistor('r1', 'h12', 'h17', 10000), reach('capacitor', 'c1', 'g17', 'g20', { uF: 1 })],
  [[u('8'), h('j12'), 'yellow'], [u('A0'), h('j17'), 'blue'], [u('GND.2'), h('j20')]]),
}

const relayLamp: Example = {
  id: 'relay-lamp', about: 'Press the button: click, the lamp on the other circuit goes on.', tryThis: 'Press the button again. Listen for the click.',
  project: project('Relay lamp', `const int BUTTON = 2;
const int RELAY = 7;
bool on = false;

void setup() {
  pinMode(BUTTON, INPUT_PULLUP);
  pinMode(RELAY, OUTPUT);
}

void loop() {
  if (digitalRead(BUTTON) == LOW) {
    on = !on;
    digitalWrite(RELAY, on);
    delay(300);
  }
}
`, [button('btn1', 5), resistor('r1', 'h27', 'h23', 470), led('led1', 'g23', 'g22', 'yellow'), stand('relay', 'relay1', [33, 3]), stand('battery9v', 'bat1', [48, 16])], [
    [u('5V'), 'relay1:VCC', undefined, [[15, 22], [29.4, 22], [29.4, 7]]], [u('GND.1'), 'relay1:GND', undefined, [[16, 22.9], [30.3, 22.9], [30.3, 8]]], [u('7'), 'relay1:IN', 'green', [[18, -1], [28.5, -1], [28.5, 9]]],
    [u('2'), h('j5'), 'yellow'], [u('GND.2'), h('j7')],
    ['bat1:+', 'relay1:COM', 'red', [[52, 15.5], [54, 15.5], [54, 8]]], ['relay1:NO', h('j27'), 'orange', [[55, 6], [55, 1.5], [32, 1.5], [32, 26.5], [26, 26.5]]],
    ['bat1:-', h('j22'), 'black', [[55, 14.8], [33, 14.8], [33, 25.5], [21, 25.5]]],
  ]),
}

export const EXAMPLES: Example[] = [blink, traffic, dimmer, nightLight, beeper, servoKnob, moodLamp, roomMonitor, fan, battery, filter, relayLamp]
/** For tools/precompile.ts: these run before the compiler has arrived */
export const EXAMPLE_SKETCHES = EXAMPLES.map(e => ({ name: `example ${e.id}`, code: e.project.code[0].text }))
