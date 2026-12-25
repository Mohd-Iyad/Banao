// Finished projects with the joystick, the display with four digits, the clock, the card reader and the tilt sensor
import { button, h, plug, project, stand, u, type W } from '../lessons/data/helpers'
import type { Ref } from '../model/types'
import type { Example } from './examples'
import { beside, HIGH_BOARD, power, without } from './examples-more'

/** From a + or - line of the breadboard to a pin at height y on the left side of a part beside the board */
export const rail = (hole: string, x: number, to: Ref, way: number, y: number, lane: number, color: W[2]): W => [h(hole), to, color, [[x, lane], [way, lane], [way, y]]]
export const LINES: W[] = [[u('5V'), h('tp14')], [u('GND.1'), h('tn15')]]

const steer: Example = {
  id: 'joy-light', about: 'Steer a light along the stick with a joystick, and choose its colour.', tryThis: 'Drag the joystick to all sides, and press it. Then change 60 to 10 for a longer tail.',
  project: project('Light on a joystick', `#include <FastLED.h>

const int SIDEWAYS = A0;
const int UP_DOWN = A1;
const int PRESS = 2;

CRGB lights[8];

void setup() {
  pinMode(PRESS, INPUT_PULLUP);
  FastLED.addLeds<NEOPIXEL, 6>(lights, 8);
  FastLED.setBrightness(80);
}

void loop() {
  int place = map(analogRead(SIDEWAYS), 0, 1023, 0, 7);
  int colour = map(analogRead(UP_DOWN), 0, 1023, 0, 255);

  fadeToBlackBy(lights, 8, 60);   // the old light goes out slowly
  lights[place] = CHSV(colour, 255, 255);
  if (digitalRead(PRESS) == LOW) {
    fill_solid(lights, 8, CRGB::White);
  }
  FastLED.show();
  delay(30);
}
`, [stand('neopixel', 'strip1', [34, 0]), stand('joystick', 'joy1', [34, 11])], [...LINES,
    rail('tn21', 24, 'strip1:GND', 28.2, 2, 25, 'black'), rail('tp22', 25, 'strip1:5V', 29, 4, 26, 'red'), rail('tn23', 26, 'joy1:GND', 29.8, 15, 27, 'black'), rail('tp24', 27, 'joy1:5V', 30.6, 16, 28, 'red'),
    beside('6', 19, 'strip1:DIN', 32.6, 3, -1, 'green'), beside('A0', 20, 'joy1:VRx', 31.4, 17, 22, 'yellow'), beside('A1', 21, 'joy1:VRy', 32.2, 18, 23, 'blue'), beside('2', 23, 'joy1:SW', 33.4, 19, -2, 'violet')]),
}

const clock: Example = {
  id: 'real-clock', about: 'A clock that shows the real time, with two dots that blink every second.', tryThis: 'Compare it with your own clock. Then show now.minute() * 100 + now.second().',
  project: project('Digital clock', `#include <RTClib.h>
#include <TM1637Display.h>

RTC_DS3231 rtc;
TM1637Display display(2, 3);   // CLK and DIO

void setup() {
  rtc.begin();
  display.setBrightness(5);
}

void loop() {
  DateTime now = rtc.now();
  int number = now.hour() * 100 + now.minute();

  int dots = 0;
  if (now.second() % 2 == 0) {
    dots = 0b01000000;           // the two dots in the middle
  }
  display.showNumberDecEx(number, dots, true);
  delay(100);
}
`, [stand('rtc', 'rtc1', [34, 0]), stand('fourdigit', 'num1', [34, 14])], [...LINES,
    rail('tp21', 24, 'rtc1:VCC', 28.2, 8, 25, 'red'), rail('tn22', 25, 'rtc1:GND', 29, 9, 26, 'black'), rail('tp23', 26, 'num1:VCC', 29.8, 20, 27, 'red'), rail('tn24', 27, 'num1:GND', 30.6, 21, 28, 'black'),
    beside('A5', 25, 'rtc1:SCL', 31.4, 6, 22, 'yellow'), beside('A4', 24, 'rtc1:SDA', 32.2, 7, 23, 'blue'), beside('2', 23, 'num1:CLK', 33, 18, -1, 'green'), beside('3', 22, 'num1:DIO', 33.6, 19, -2, 'violet')]),
}

const stopwatch: Example = {
  id: 'stopwatch', about: 'Press the button to start the time, and press it again to stop it.', tryThis: 'Try to stop at exactly 5 seconds. How close do you get?',
  project: project('Stopwatch', `#include <TM1637Display.h>

const int BUTTON = 4;
TM1637Display display(2, 3);   // CLK and DIO

bool running = false;
bool before = false;
unsigned long started = 0;
unsigned long passed = 0;

void setup() {
  pinMode(BUTTON, INPUT_PULLUP);
  display.setBrightness(5);
}

void loop() {
  bool pressed = digitalRead(BUTTON) == LOW;
  if (pressed && !before) {
    running = !running;
    if (running) started = millis();
  }
  before = pressed;

  if (running) passed = millis() - started;
  // Seconds before the two dots, hundredths after them
  display.showNumberDecEx(passed / 10 % 10000, 0b01000000, true);
  delay(20);
}
`, [stand('fourdigit', 'num1', [34, 2]), button('btn1', 20)], [...LINES,
    [h('tn20'), h('j22')], [u('4'), h('j20'), 'yellow'], rail('tp23', 26, 'num1:VCC', 29.8, 8, 27, 'red'), rail('tn24', 27, 'num1:GND', 30.6, 9, 28, 'black'),
    beside('2', 23, 'num1:CLK', 32, 6, -4, 'green'), beside('3', 22, 'num1:DIO', 31.4, 7, -3, 'violet')]),
}

const door: Example = {
  id: 'card-door', about: 'A door that opens only for the right card.', tryThis: 'Click the white card, then the blue tag. Then let the blue tag open the door.',
  project: without(project('Door with a card', `#include <SPI.h>
#include <MFRC522.h>
#include <Servo.h>

MFRC522 reader(10, 9);   // SDA and RST
Servo door;
const String MY_CARD = "B3 4F 21 9A";

void setup() {
  Serial.begin(9600);
  SPI.begin();
  reader.PCD_Init();
  door.attach(6);
  door.write(0);
}

void loop() {
  if (!reader.PICC_IsNewCardPresent()) return;
  if (!reader.PICC_ReadCardSerial()) return;

  String number = "";
  for (int i = 0; i < 4; i++) {
    if (i > 0) number += " ";
    if (reader.uid.uidByte[i] < 16) number += "0";
    number += String(reader.uid.uidByte[i], HEX);
  }
  number.toUpperCase();
  Serial.println(number);

  if (number == MY_CARD) {
    Serial.println("Welcome!");
    door.write(90);
    delay(2000);
    door.write(0);
  } else {
    Serial.println("I do not know this card");
  }
  reader.PICC_HaltA();
}
`, [stand('rfid', 'reader1', [35, -4]), stand('servo', 'servo1', [35, 14])], [
    beside('10', 14.4, 'reader1:SDA', 34.6, 0, -6, 'yellow'), beside('13', 11.4, 'reader1:SCK', 33.8, 1, -5, 'green'), beside('11', 13.4, 'reader1:MOSI', 33, 2, -4, 'blue'), beside('12', 12.4, 'reader1:MISO', 32.2, 3, -3, 'violet'), beside('9', 15.4, 'reader1:RST', 31.4, 6, -2, 'white'),
    beside('3V3', 14, 'reader1:3V3', 28.2, 7, 22, 'red'), beside('GND.1', 16, 'reader1:GND', 29, 5, 23, 'black'), beside('GND.2', 17, 'servo1:GND', 29.8, 18, 24, 'black'), beside('5V', 15, 'servo1:V+', 30.6, 19, 25, 'red'), beside('6', 19, 'servo1:SIG', 30.6, 20, -1, 'orange')]), 'bb1'),
}

const steady: Example = {
  id: 'steady-hand', about: 'The arm of the servo stays level when the sensor tilts.', tryThis: 'Move the slider "Tilt to the side". Then write 90 + angle: the arm now leans too.',
  project: project('Steady hand', `#include <Wire.h>
#include <MPU6050.h>
#include <Servo.h>

MPU6050 sensor;
Servo arm;
int16_t x, y, z;

void setup() {
  Wire.begin();
  sensor.initialize();
  arm.attach(9);
}

void loop() {
  sensor.getAcceleration(&x, &y, &z);
  int angle = atan2(-x, z) * 180 / PI;   // 0 is flat
  arm.write(90 - angle);
  delay(20);
}
`, [plug('tilt', 'tilt1', ['e3', 'e4', 'e5', 'e6', 'e7', 'e8', 'e9', 'e10'], undefined, 0), stand('servo', 'servo1', [35, 2])], [
    [u('5V'), h('bp8'), 'red', [[15, 22], [28.2, 22], [28.2, -8], [26, -8]]], [u('GND.1'), h('bn9'), 'black', [[16, 23], [29.2, 23], [29.2, -9], [27, -9]]],
    [h('bp2'), h('a3'), 'red', []], [h('bn3'), h('a4'), 'black', []],
    [u('A5'), h('a5'), 'yellow', [[25, 24], [30.2, 24], [30.2, -6], [22, -6]]], [u('A4'), h('a6'), 'blue', [[24, 25], [31.2, 25], [31.2, -7], [23, -7]]],
    [h('bp14'), 'servo1:V+', 'red', [[33, 7]]], [h('bn15'), 'servo1:GND', 'black', [[34, 6]]], beside('9', 15.4, 'servo1:SIG', 32.2, 8, -2, 'orange'),
  ], HIGH_BOARD),
}

const swing: Example = {
  id: 'soft-swing', about: 'A motor that starts slowly, gets faster, and stops softly.', tryThis: 'Change 400 to 4000 in setAcceleration, and watch how it starts and stops.',
  project: without(project('Soft swing', `#include <AccelStepper.h>

AccelStepper motor(AccelStepper::FULL4WIRE, 8, 10, 9, 11);

void setup() {
  motor.setMaxSpeed(500);       // steps in a second
  motor.setAcceleration(400);   // how quickly it gets faster
  motor.moveTo(1024);           // half a turn
}

void loop() {
  if (motor.distanceToGo() == 0) {
    motor.moveTo(-motor.currentPosition());
  }
  motor.run();
}
`, [stand('stepper', 'motor1', [31, 2])], [
    ...['8', '9', '10', '11'].map((pin, i) => beside(pin, 16.4 - i, `motor1:IN${i + 1}`, 28 + i * 0.9, 6 + i, -4 + i, (['yellow', 'green', 'blue', 'violet'] as const)[i])),
    ...power('motor1:GND', 'motor1:VCC', 10, 11)]), 'bb1'),
}

export const GEAR_EXAMPLES: Example[] = [steer, clock, stopwatch, door, steady, swing]
