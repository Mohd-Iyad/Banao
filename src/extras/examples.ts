// Finished projects to open, run and change. Each one is original work and is proven by tests/extras/examples.test.ts.
import { button, h, led, plug, project, reach, resistor, stand, u, type W } from '../lessons/data/helpers'
import { motorParts, wiring as m } from '../lessons/data/motor'
import { boardType } from '../parts/boards'
import { BOARD_EXAMPLES } from './examples-boards'
import { CHIP_EXAMPLES } from './examples-chips'
import { GEAR_EXAMPLES } from './examples-gear'
import { INPUT_EXAMPLES } from './examples-inputs'
import { SPI_EXAMPLES } from './examples-spi'
import { MORE_EXAMPLES } from './examples-more'
import type { EspBoard } from '../compiler/boards'
import type { Part, Project, Ref } from '../model/types'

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
/** The same, with an ESP board in place of the Uno. Its wires find their own way. */
function esp(type: EspBoard, title: string, code: string, parts: Part[], wires: W[]): Project {
  const p = project(title, code, parts, wires.map(([a, b, color]): W => [a, b, color, []]))
  return { ...p, parts: p.parts.map(x => x.id === 'uno' ? { id: 'esp', type, at: [4, 8], rot: 0 } : x) }
}
const without = (p: Project, id: string): Project => ({ ...p, parts: p.parts.filter(x => x.id !== id) })
const e = (pin: string): Ref => `esp:${pin}`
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
  project: without(project('Battery and light', 'void setup() {\n\n}\n\nvoid loop() {\n\n}\n', [resistor('r1', 'h12', 'h17', 470), led('led1', 'g17', 'g16', 'green'), stand('battery9v', 'bat1', [6, 6])],
      [['bat1:+', h('j12'), 'red', [[10, 5], [4, 5], [4, 26], [11, 26]]], ['bat1:-', h('j16'), 'black', [[13, 4], [26, 4], [26, 26], [15, 26]]]]), 'uno'),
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

const hello: Example = {
  id: 'hello-screen', about: 'Your own words on a screen, and a clock that counts the seconds.', tryThis: 'Write your name in place of "Hello!".',
  project: without(project('Screen says hello', `#include <Wire.h>
#include <LiquidCrystal_I2C.h>

LiquidCrystal_I2C lcd(0x27, 16, 2);

void setup() {
  lcd.init();
  lcd.backlight();
  lcd.print("Hello!");
}

void loop() {
  lcd.setCursor(0, 1);
  lcd.print("Seconds: ");
  lcd.print(millis() / 1000);
  delay(200);
}
`, [stand('lcd1602', 'lcd1', [35, 3])], [[u('GND.1'), 'lcd1:GND', 'black', []], [u('5V'), 'lcd1:VCC', 'red', []], [u('A4'), 'lcd1:SDA', 'yellow', []], [u('A5'), 'lcd1:SCL', 'green', []]]), 'bb1'),
}

const oledBall: Example = {
  id: 'oled-ball', about: 'A ball bounces around on a small OLED screen, and the hits are counted.', tryThis: 'Change 4 to 8 in fillCircle to make a bigger ball.',
  project: without(project('Bouncing ball', `#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

Adafruit_SSD1306 display(128, 64, &Wire, -1);

int x = 20;
int y = 30;
int stepX = 3;
int stepY = 2;
int hits = 0;

void setup() {
  display.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  display.setTextColor(SSD1306_WHITE);
}

void loop() {
  x = x + stepX;
  y = y + stepY;
  if (x < 6 || x > 121) {
    stepX = -stepX;
    hits = hits + 1;
  }
  if (y < 18 || y > 57) {
    stepY = -stepY;
    hits = hits + 1;
  }

  display.clearDisplay();
  display.setCursor(0, 0);
  display.print("Hits: ");
  display.print(hits);
  display.drawRect(0, 12, 128, 52, SSD1306_WHITE);
  display.fillCircle(x, y, 4, SSD1306_WHITE);
  display.display();
}
`, [stand('oled', 'oled1', [35, 5])], [[u('GND.1'), 'oled1:GND', 'black', []], [u('5V'), 'oled1:VCC', 'red', []], [u('A5'), 'oled1:SCL', 'green', []], [u('A4'), 'oled1:SDA', 'yellow', []]]), 'bb1'),
}

const counter: Example = {
  id: 'digit-counter', about: 'Seven small light bars count from 0 to 9.', tryThis: 'Make it count down, from 9 to 0.',
  project: project('Number counter', `// The pins of the bars A, B, C, D, E, F, G
const int BARS[7] = {2, 3, 4, 5, 6, 7, 8};

// Which bars are on for each digit
const byte DIGITS[10][7] = {
  {1, 1, 1, 1, 1, 1, 0},
  {0, 1, 1, 0, 0, 0, 0},
  {1, 1, 0, 1, 1, 0, 1},
  {1, 1, 1, 1, 0, 0, 1},
  {0, 1, 1, 0, 0, 1, 1},
  {1, 0, 1, 1, 0, 1, 1},
  {1, 0, 1, 1, 1, 1, 1},
  {1, 1, 1, 0, 0, 0, 0},
  {1, 1, 1, 1, 1, 1, 1},
  {1, 1, 1, 1, 0, 1, 1}
};

void setup() {
  for (int i = 0; i < 7; i++) {
    pinMode(BARS[i], OUTPUT);
  }
}

void loop() {
  for (int digit = 0; digit < 10; digit++) {
    for (int i = 0; i < 7; i++) {
      digitalWrite(BARS[i], DIGITS[digit][i]);
    }
    delay(1000);
  }
}
`, [
    plug('sevenseg', 'num1', ['c14', 'c15', 'c16', 'c17', 'c18', 'g14', 'g15', 'g16', 'g17', 'g18'], undefined, 0),
    resistor('r1', 'i22', 'i17'), resistor('r2', 'h23', 'h18'), resistor('r3', 'b24', 'b17'), resistor('r4', 'a8', 'a15'), resistor('r5', 'b7', 'b14'), resistor('r6', 'i10', 'i15'), resistor('r7', 'h9', 'h14'),
  ], [[u('GND.1'), h('tn15')], [h('tn14'), h('j16')], [u('2'), h('j22'), 'blue'], [u('3'), h('j23'), 'green'], [u('4'), h('e24'), 'yellow'], [u('5'), h('e8'), 'orange'], [u('6'), h('e7'), 'violet'], [u('7'), h('j10'), 'white'], [u('8'), h('j9'), 'blue']]),
}

const alarm: Example = {
  id: 'motion-alarm', about: 'Beeps when someone walks past.', tryThis: 'Click the motion sensor and switch the movement on.',
  project: project('Motion alarm', `const int MOTION = 2;
const int BUZZER = 8;

void setup() {
  // A real motion sensor needs a minute to wake up
  pinMode(MOTION, INPUT);
  pinMode(BUZZER, OUTPUT);
}

void loop() {
  if (digitalRead(MOTION) == HIGH) {
    digitalWrite(BUZZER, HIGH);
    delay(200);
    digitalWrite(BUZZER, LOW);
    delay(200);
  }
}
`, [plug('pir', 'pir1', ['g9', 'g8', 'g7']), plug('buzzer', 'buz1', ['g24', 'g21'], { kind: 'active' })],
  [...RAILS, [h('tp8'), h('j9')], [h('tn6'), h('j7')], [h('tn18'), h('j21')], [u('2'), h('j8'), 'green'], [u('8'), h('j24'), 'violet']]),
}

const plant: Example = {
  id: 'plant-watcher', about: 'Red light: the plant is thirsty. Green light: it is happy.', tryThis: 'Make the soil dry, then wet, and watch the number.',
  project: project('Plant watcher', `const int SOIL = A0;
const int RED = 9;
const int GREEN = 8;

void setup() {
  pinMode(RED, OUTPUT);
  pinMode(GREEN, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int dryness = analogRead(SOIL);
  Serial.println(dryness);
  if (dryness > 480) {
    digitalWrite(RED, HIGH);
    digitalWrite(GREEN, LOW);
  } else {
    digitalWrite(RED, LOW);
    digitalWrite(GREEN, HIGH);
  }
  delay(500);
}
`, [plug('soil', 'soil1', ['g8', 'g7', 'g6']), resistor('r1', 'h12', 'h17'), led('led1', 'g17', 'g16', 'red'), resistor('r2', 'h21', 'h26'), led('led2', 'g26', 'g25', 'green')],
  [...RAILS, [h('tn7'), h('j8')], [h('tp6'), h('j7')], [h('tn13'), h('j16')], [h('tn21'), h('j25')], [u('A0'), h('j6'), 'blue'], [u('9'), h('j12'), 'orange'], [u('8'), h('j21'), 'green']]),
}

const twoWay: Example = {
  id: 'two-way-motor', about: 'A motor driver turns a motor one way, stops, then the other way.', tryThis: 'Swap the two motor wires. What changes?',
  project: without(project('Two-way motor', `const int FORWARD = 8;
const int BACK = 7;

void setup() {
  pinMode(FORWARD, OUTPUT);
  pinMode(BACK, OUTPUT);
}

void loop() {
  digitalWrite(FORWARD, HIGH);
  delay(2000);
  digitalWrite(FORWARD, LOW);
  delay(1000);

  digitalWrite(BACK, HIGH);
  delay(2000);
  digitalWrite(BACK, LOW);
  delay(1000);
}
`, [stand('l298n', 'drv1', [36, 0]), stand('battery9v', 'bat1', [35, 27]), { ...stand('motor', 'motor1', [26, 42]), rot: 180 }], [
      ['bat1:+', 'drv1:12V', 'red', []], ['bat1:-', 'drv1:GND', 'black', []], [u('GND.1'), 'drv1:GND', 'black', []],
      [u('8'), 'drv1:IN1', 'yellow', []], [u('7'), 'drv1:IN2', 'green', []], ['drv1:OUT1', 'motor1:+', 'orange', []], ['drv1:OUT2', 'motor1:-', 'blue', []],
    ]), 'bb1'),
}

const espBlink: Example = {
  id: 'esp32-blink', about: 'The first program for an ESP32: a light that goes on and off.', tryThis: 'Move the wire from 4 to 16, and change the code to match.',
  project: esp('esp32', 'ESP32 blink', `const int LED = 4;

void setup() {
  pinMode(LED, OUTPUT);
}

void loop() {
  digitalWrite(LED, HIGH);
  delay(500);
  digitalWrite(LED, LOW);
  delay(500);
}
`, [resistor('r1', 'h13', 'h18'), led('led1', 'g18', 'g17')], [[e('GND.2'), h('tn9'), 'black'], [h('tn15'), h('j17')], [e('4'), h('j13'), 'yellow']]),
}

const wifi: Example = {
  id: 'wifi-light', about: 'Blinks while the ESP32 joins the Wi-Fi, then stays on.', tryThis: 'Change one letter of the Wi-Fi name. Does it still join?',
  project: esp('esp32', 'Wi-Fi light', `#include <WiFi.h>

const int LED = 4;

void setup() {
  pinMode(LED, OUTPUT);
  Serial.begin(115200);
  // Banao has a practice Wi-Fi. On a real board, write your own here.
  WiFi.begin("Banao-WiFi", "password");

  while (WiFi.status() != WL_CONNECTED) {
    digitalWrite(LED, HIGH);
    delay(150);
    digitalWrite(LED, LOW);
    delay(150);
  }
  digitalWrite(LED, HIGH);
  Serial.print("Joined! My address is ");
  Serial.println(WiFi.localIP());
}

void loop() {
}
`, [resistor('r1', 'h13', 'h18'), led('led1', 'g18', 'g17', 'green')], [[e('GND.2'), h('tn9'), 'black'], [h('tn15'), h('j17')], [e('4'), h('j13'), 'yellow']]),
}

const webSwitch: Example = {
  id: 'web-switch', about: 'The ESP32 makes its own web page, with two buttons for an LED.', tryThis: 'When it has joined, open Instruments, Web page, and click Open. Then click On.',
  project: esp('esp32', 'Web page switch', `#include <WiFi.h>
#include <WebServer.h>

const int LED = 4;
WebServer server(80);

void showPage() {
  String page = "<h1>My LED</h1>";
  page += "<p><a href='/on'>On</a></p>";
  page += "<p><a href='/off'>Off</a></p>";
  server.send(200, "text/html", page);
}

void turnOn() {
  digitalWrite(LED, HIGH);
  showPage();
}

void turnOff() {
  digitalWrite(LED, LOW);
  showPage();
}

void setup() {
  pinMode(LED, OUTPUT);
  Serial.begin(115200);
  WiFi.begin("Banao-WiFi", "password");
  while (WiFi.status() != WL_CONNECTED) {
    delay(100);
  }
  server.on("/", showPage);
  server.on("/on", turnOn);
  server.on("/off", turnOff);
  server.begin();
  Serial.print("Open my page: http://");
  Serial.println(WiFi.localIP());
}

void loop() {
  server.handleClient();
}
`, [resistor('r1', 'h13', 'h18'), led('led1', 'g18', 'g17')], [[e('GND.2'), h('tn9'), 'black'], [h('tn15'), h('j17')], [e('4'), h('j13'), 'yellow']]),
}

const webWeather: Example = {
  id: 'web-weather', about: 'The ESP32 asks the internet how warm it is outside, and lights the LED above 25 degrees.', tryThis: 'Change the two numbers in the address to the place where you live.',
  project: esp('esp32', 'Weather from the internet', `#include <WiFi.h>
#include <HTTPClient.h>

const int LED = 4;
String page = "https://api.open-meteo.com/v1/forecast?latitude=28.6&longitude=77.2&current=temperature_2m";

void setup() {
  pinMode(LED, OUTPUT);
  Serial.begin(115200);
  WiFi.begin("Banao-WiFi", "password");
  while (WiFi.status() != WL_CONNECTED) {
    delay(100);
  }
}

void loop() {
  HTTPClient http;
  http.begin(page);
  int code = http.GET();
  if (code == 200) {
    String text = http.getString();
    // The number stands after the last "temperature_2m":
    int place = text.lastIndexOf("temperature_2m\\":");
    float warm = text.substring(place + 16).toFloat();
    Serial.println(warm);
    digitalWrite(LED, warm > 25 ? HIGH : LOW);
  } else {
    Serial.println("No answer from the internet");
  }
  http.end();
  delay(30000);
}
`, [resistor('r1', 'h13', 'h18'), led('led1', 'g18', 'g17')], [[e('GND.2'), h('tn9'), 'black'], [h('tn15'), h('j17')], [e('4'), h('j13'), 'yellow']]),
}

const webMessages: Example = {
  id: 'web-messages', about: 'The ESP32 sends messages with MQTT, and a message from you switches its LED.', tryThis: 'Open Instruments, Messages. Type on, and click Send. Then send off.',
  project: esp('esp32', 'Messages with MQTT', `#include <WiFi.h>
#include <PubSubClient.h>

const int LED = 4;
WiFiClient net;
PubSubClient client(net);
unsigned long last = 0;

// This runs when a message comes in
void gotMessage(char* topic, byte* payload, unsigned int length) {
  String text;
  for (unsigned int i = 0; i < length; i++) {
    text += (char)payload[i];
  }
  Serial.println(text);
  if (text == "on") digitalWrite(LED, HIGH);
  if (text == "off") digitalWrite(LED, LOW);
}

void setup() {
  pinMode(LED, OUTPUT);
  Serial.begin(115200);
  WiFi.begin("Banao-WiFi", "password");
  while (WiFi.status() != WL_CONNECTED) {
    delay(100);
  }
  client.setServer("broker.hivemq.com", 1883);
  client.setCallback(gotMessage);
}

void loop() {
  if (!client.connected()) {
    client.connect("my-board");
    client.subscribe("room/led");
    Serial.println("Ready. Send me on or off.");
  }
  client.loop();
  if (millis() - last > 5000) {
    last = millis();
    client.publish("room/board", "I am here");
  }
}
`, [resistor('r1', 'h13', 'h18'), led('led1', 'g18', 'g17')], [[e('GND.2'), h('tn9'), 'black'], [h('tn15'), h('j17')], [e('4'), h('j13'), 'yellow']]),
}

const espNight: Example = {
  id: 'esp8266-night-light', about: 'An ESP8266 makes the lamp brighter when the room gets darker.', tryThis: 'Move the light slider from bright to dark.',
  project: esp('esp8266', 'ESP8266 night light', `const int SENSOR = A0;
const int LAMP = D5;

void setup() {
  pinMode(LAMP, OUTPUT);
  Serial.begin(115200);
}

void loop() {
  int darkness = analogRead(SENSOR);
  int light = map(darkness, 300, 900, 0, 255);
  light = constrain(light, 0, 255);
  analogWrite(LAMP, light);
  Serial.println(darkness);
  delay(100);
}
`, [plug('ldr', 'ldr1', ['g28', 'g27', 'g26', 'g25']), resistor('r1', 'h16', 'h11'), led('led1', 'g11', 'g10', 'yellow')],
  [[e('3V3.2'), h('tp8'), 'red'], [e('GND.3'), h('tn9'), 'black'], [h('tn8'), h('j10')], [h('tp23'), h('j28')], [h('tn22'), h('j27')], [e('A0'), h('j25'), 'blue'], [e('D5'), h('j16'), 'green']]),
}

const weather: Example = {
  id: 'esp32-weather', about: 'An ESP32 shows how warm and how damp the air is on a screen.', tryThis: 'Click the sensor and make it warmer.',
  project: esp('esp32', 'Weather screen', `#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <DHT.h>

LiquidCrystal_I2C lcd(0x27, 16, 2);
DHT dht(4, DHT11);

void setup() {
  lcd.init();
  lcd.backlight();
  dht.begin();
}

void loop() {
  lcd.setCursor(0, 0);
  lcd.print("Heat: ");
  lcd.print(dht.readTemperature(), 1);
  lcd.print(" C ");
  lcd.setCursor(0, 1);
  lcd.print("Damp: ");
  lcd.print(dht.readHumidity(), 0);
  lcd.print(" % ");
  delay(2000);
}
`, [plug('dht11', 'dht1', ['g14', 'g13', 'g12']), stand('lcd1602', 'lcd1', [35, 6])],
  [[e('3V3'), h('tp8'), 'red'], [e('GND.2'), h('tn9'), 'black'], [h('tp12'), h('j14')], [h('tn10'), h('j12')], [e('4'), h('j13'), 'yellow'],
    [e('GND.1'), 'lcd1:GND', 'black'], [e('VIN'), 'lcd1:VCC', 'red'], [e('21'), 'lcd1:SDA', 'blue'], [e('22'), 'lcd1:SCL', 'green']]),
}

export const EXAMPLES: Example[] = [blink, traffic, dimmer, nightLight, beeper, servoKnob, moodLamp, roomMonitor, fan, battery, filter, relayLamp, hello, oledBall, counter, alarm, plant, twoWay, ...BOARD_EXAMPLES, ...MORE_EXAMPLES, ...GEAR_EXAMPLES, ...INPUT_EXAMPLES, ...SPI_EXAMPLES, ...CHIP_EXAMPLES, espBlink, wifi, webSwitch, webWeather, webMessages, espNight, weather]
/** The programs for the Uno, for tools/precompile.ts */
export const EXAMPLE_SKETCHES = EXAMPLES.filter(e => boardType(e.project) === 'uno').map(e => ({ name: `example ${e.id}`, code: e.project.code[0].text }))
