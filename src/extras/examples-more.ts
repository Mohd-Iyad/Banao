// Finished projects with the parts that come with a library of their own: keypad, remote control, light stick, dot display, stepper motor, Bluetooth
import { h, led, plug, project, reach, resistor, stand, u, type W } from '../lessons/data/helpers'
import type { Part, Project, Ref } from '../model/types'
import type { Example } from './examples'

export const without = (p: Project, id: string): Project => ({ ...p, parts: p.parts.filter(x => x.id !== id) })
/** From a pin of the Uno up to a lane above it, along the lane, and down to a pin of a part on its right */
export const over = (pin: string, x: number, to: Ref, toX: number, lane: number, color: W[2]): W => [u(pin), to, color, [[x, lane], [toX, lane]]]
/** The same, to a pin on the left side of the part, which is at height y */
export const beside = (pin: string, x: number, to: Ref, way: number, y: number, lane: number, color: W[2]): W => [u(pin), to, color, [[x, lane], [way, lane], [way, y]]]

const lock: Example = {
  id: 'secret-code', about: 'A lock that opens only with the right four keys.', tryThis: 'Press 2, 5, 8 and 0 on the keypad. Then choose your own code.',
  project: project('Secret code', `#include <Keypad.h>

const int GREEN = 12;
const int RED = 13;

char keys[4][4] = {
  {'1', '2', '3', 'A'},
  {'4', '5', '6', 'B'},
  {'7', '8', '9', 'C'},
  {'*', '0', '#', 'D'}
};
byte rowPins[4] = {9, 8, 7, 6};
byte colPins[4] = {5, 4, 3, 2};
Keypad keypad = Keypad(makeKeymap(keys), rowPins, colPins, 4, 4);

const String CODE = "2580";
String typed = "";

void setup() {
  pinMode(GREEN, OUTPUT);
  pinMode(RED, OUTPUT);
  digitalWrite(RED, HIGH);
  Serial.begin(9600);
}

void loop() {
  char key = keypad.getKey();
  if (key) {
    typed = typed + key;
    Serial.println(typed);
  }

  if (typed.length() == 4) {
    if (typed == CODE) {
      Serial.println("Open!");
      digitalWrite(RED, LOW);
      digitalWrite(GREEN, HIGH);
      delay(3000);
      digitalWrite(GREEN, LOW);
      digitalWrite(RED, HIGH);
    } else {
      Serial.println("Wrong code");
    }
    typed = "";
  }
}
`, [stand('keypad', 'pad1', [12, -26]), resistor('r1', 'h15', 'h20'), led('led1', 'g20', 'g19', 'green'), resistor('r2', 'h23', 'h28'), led('led2', 'g28', 'g27')], [
    ...['9', '8', '7', '6', '5', '4', '3', '2'].map((pin, i): W => [u(pin), `pad1:${i < 4 ? 'R' : 'C'}${i % 4 + 1}`, i < 4 ? 'yellow' : 'blue', []]),
    [u('GND.1'), h('tn14')], [h('tn16'), h('j19')], [h('tn23'), h('j27')], [u('12'), h('j15'), 'green'], [u('13'), h('j23'), 'orange']]),
}

const remoteLamp: Example = {
  id: 'remote-lamp', about: 'A lamp that changes its colour when you press a button on the remote.', tryThis: 'Press 1, 2, 3 and 0 on the remote. Then give button 4 a colour of its own.',
  project: project('Lamp with a remote', `#include <IRremote.h>

const int RECEIVER = 11;
const int RED = 6;
const int GREEN = 5;
const int BLUE = 3;

void setup() {
  pinMode(RED, OUTPUT);
  pinMode(GREEN, OUTPUT);
  pinMode(BLUE, OUTPUT);
  Serial.begin(9600);
  IrReceiver.begin(RECEIVER);
}

void loop() {
  if (IrReceiver.decode()) {
    int button = IrReceiver.decodedIRData.command;
    Serial.println(button, HEX);

    if (button == 0x45) show(HIGH, LOW, LOW);   // button 1
    if (button == 0x46) show(LOW, HIGH, LOW);   // button 2
    if (button == 0x47) show(LOW, LOW, HIGH);   // button 3
    if (button == 0x19) show(LOW, LOW, LOW);    // button 0
    IrReceiver.resume();
  }
}

void show(int red, int green, int blue) {
  digitalWrite(RED, red);
  digitalWrite(GREEN, green);
  digitalWrite(BLUE, blue);
}
`, [stand('remote', 'remote1', [10, -25]), plug('rgbled', 'rgb1', ['g23', 'g22', 'g21', 'g20']), resistor('r1', 'h23', 'h28'), resistor('r2', 'i21', 'i16'), resistor('r3', 'h20', 'h15')], [
    [u('11'), 'remote1:OUT', 'yellow', [[13.4, -3], [12, -3]]], [u('GND.3'), 'remote1:GND', 'black', [[10.4, -2], [13, -2]]], [h('tp25'), 'remote1:VCC', 'red', [[28, 26.5], [30.5, 26.5], [30.5, -2], [14, -2]]],
    [u('5V'), h('tp13')], [u('GND.1'), h('tn14')], [h('tn19'), h('j22')], [u('6'), h('j28'), 'orange'], [u('5'), h('j16'), 'green'], [u('3'), h('j15'), 'blue']]),
}

export const HIGH_BOARD: Part[] = [{ id: 'uno', type: 'uno', at: [0, 0], rot: 0 }, { id: 'bb1', type: 'breadboard', at: [16, -32], rot: 0 }]
const heart: Example = {
  id: 'big-screen', about: 'Words and a heart that beats, on a screen without the small chip.', tryThis: 'Write your own words in lcd.print. Then make the heart beat faster.',
  project: project('Heart on a screen', `#include <LiquidCrystal.h>

LiquidCrystal lcd(12, 11, 5, 4, 3, 2);

byte small[8] = {0, 0, 10, 14, 4, 0, 0, 0};
byte big[8] = {0, 10, 31, 31, 14, 4, 0, 0};

void setup() {
  lcd.begin(16, 2);
  lcd.createChar(0, small);
  lcd.createChar(1, big);
  lcd.setCursor(0, 0);
  lcd.print("I like robots");
}

void loop() {
  lcd.setCursor(7, 1);
  lcd.write(byte(1));
  delay(400);
  lcd.setCursor(7, 1);
  lcd.write(byte(0));
  delay(400);
}
`, [stand('lcd16', 'lcd1', [30, 2]), resistor('r1', 'c25', 'c30')], [
    [u('5V'), h('bp8'), 'red', [[15, 22], [28.2, 22], [28.2, -8], [26, -8]]], [u('GND.1'), h('bn9'), 'black', [[16, 23], [29.2, 23], [29.2, -9], [27, -9]]],
    [h('bp21'), h('a25'), 'red', []],
    [h('bn14'), 'lcd1:VSS', 'black', []], [h('bp15'), 'lcd1:VDD', 'red', []], [h('bn16'), 'lcd1:V0', 'black', []], [h('bn17'), 'lcd1:RW', 'black', []],
    [h('a30'), 'lcd1:A', 'red', []], [h('bn25'), 'lcd1:K', 'black', []],
    over('12', 12.4, 'lcd1:RS', 36, -1, 'yellow'), over('11', 13.4, 'lcd1:E', 38, -2, 'green'), over('5', 20, 'lcd1:D4', 43, -3, 'blue'), over('4', 21, 'lcd1:D5', 44, -4, 'violet'), over('3', 22, 'lcd1:D6', 45, -5, 'orange'), over('2', 23, 'lcd1:D7', 46, -6, 'white'),
  ], HIGH_BOARD),
}

/** 5V and GND from the lower side of the Uno, round its right end */
export const power = (gnd: Ref, five: Ref, gndY: number, fiveY: number): W[] => [[u('5V'), five, 'red', [[15, 23], [29.5, 23], [29.5, fiveY]]], [u('GND.1'), gnd, 'black', [[16, 22], [28.5, 22], [28.5, gndY]]]]

const rainbow: Example = {
  id: 'light-stick', about: 'A rainbow runs along a stick of eight lights, over one single wire.', tryThis: 'Change 20 to 5 in delay to make it run faster.',
  project: without(project('Rainbow stick', `#include <Adafruit_NeoPixel.h>

Adafruit_NeoPixel strip(8, 6, NEO_GRB + NEO_KHZ800);
int start = 0;

void setup() {
  strip.begin();
  strip.setBrightness(80);
}

void loop() {
  for (int i = 0; i < 8; i++) {
    // The colours of the rainbow go from 0 to 65535
    strip.setPixelColor(i, strip.ColorHSV(start + i * 8192));
  }
  strip.show();
  start = start + 512;
  delay(20);
}
`, [stand('neopixel', 'strip1', [31, 6])], [beside('6', 19, 'strip1:DIN', 30.4, 9, -1, 'green'), ...power('strip1:GND', 'strip1:5V', 8, 10)]), 'bb1'),
}

const face: Example = {
  id: 'dot-face', about: 'A face of 64 small lights that smiles and winks.', tryThis: 'Draw your own picture: each 1 in the code is a light.',
  project: without(project('Winking face', `#include <LedControl.h>

LedControl dots = LedControl(12, 11, 10, 1);

byte smile[8] = {
  B00111100,
  B01000010,
  B10100101,
  B10000001,
  B10100101,
  B10011001,
  B01000010,
  B00111100
};

void setup() {
  dots.shutdown(0, false);
  dots.setIntensity(0, 8);
  dots.clearDisplay(0);
  for (int row = 0; row < 8; row++) {
    dots.setRow(0, row, smile[row]);
  }
}

void loop() {
  delay(1500);
  dots.setLed(0, 2, 5, false);
  delay(200);
  dots.setLed(0, 2, 5, true);
}
`, [stand('matrix', 'dots1', [32, 3])], [
    over('12', 12.4, 'dots1:DIN', 39, -1, 'yellow'), over('10', 14.4, 'dots1:CS', 40, -2, 'green'), over('11', 13.4, 'dots1:CLK', 41, -3, 'blue'),
    [u('5V'), 'dots1:VCC', 'red', [[15, 23], [29.5, 23], [29.5, 1], [37, 1]]], [u('GND.1'), 'dots1:GND', 'black', [[16, 22], [28.5, 22], [28.5, 0], [38, 0]]]]), 'bb1'),
}

const clock: Example = {
  id: 'step-clock', about: 'A motor moves its hand like a clock, exactly one twelfth of a turn each time.', tryThis: 'Write -STEPS / 12 to make the clock run backwards.',
  project: without(project('Clock hand', `#include <Stepper.h>

const int STEPS = 2048;   // steps for one full turn
Stepper motor(STEPS, 8, 10, 9, 11);

void setup() {
  motor.setSpeed(12);     // turns in a minute
}

void loop() {
  motor.step(STEPS / 12);
  delay(600);
}
`, [stand('stepper', 'motor1', [31, 2])], [
    ...['8', '9', '10', '11'].map((pin, i) => beside(pin, 16.4 - i, `motor1:IN${i + 1}`, 28 + i * 0.9, 6 + i, -4 + i, (['yellow', 'green', 'blue', 'violet'] as const)[i])),
    ...power('motor1:GND', 'motor1:VCC', 10, 11)]), 'bb1'),
}

const phone: Example = {
  id: 'phone-light', about: 'The buttons on a phone switch a light on the board, through the air.', tryThis: 'Press F and S on the phone. Then add a letter of your own.',
  project: project('Light by phone', `#include <SoftwareSerial.h>

SoftwareSerial phone(10, 11);   // the board listens on 10 and talks on 11
const int LED = 13;

void setup() {
  pinMode(LED, OUTPUT);
  phone.begin(9600);
}

void loop() {
  if (phone.available()) {
    char letter = phone.read();
    if (letter == 'F') {
      digitalWrite(LED, HIGH);
      phone.println("Light on");
    }
    if (letter == 'S') {
      digitalWrite(LED, LOW);
      phone.println("Off");
    }
  }
}
`, [stand('bluetooth', 'bt1', [35, 2]), resistor('r1', 'h17', 'h22', 1000), reach('resistor', 'r2', 'g22', 'g27', { ohms: 2000 })], [
    [u('5V'), h('tp13')], [u('GND.1'), h('tn14')], [h('tn23'), h('j27'), 'black', []],
    [u('11'), h('j17'), 'yellow'], [h('i22'), 'bt1:RXD', 'yellow', [[21, 25], [32, 25], [32, 10]]], beside('10', 14.4, 'bt1:TXD', 31.2, 9, -2, 'green'),
    [h('tp24'), 'bt1:VCC', 'red', [[27, 26], [29.4, 26], [29.4, 7]]], [h('tn25'), 'bt1:GND', 'black', [[28, 27], [30.3, 27], [30.3, 8]]]]),
}

export const MORE_EXAMPLES: Example[] = [lock, remoteLamp, heart, rainbow, face, clock, phone]
