// Finished projects with the shift register and the memory card
import { LIGHTS, LIGHT_WIRES } from '../lessons/data/eight-lights'
import { h, plug, project, stand, u, type W } from '../lessons/data/helpers'
import type { Ref } from '../model/types'
import type { Example } from './examples'
import { beside } from './examples-more'

const runner: Example = {
  id: 'eight-lights', about: 'A light runs along 8 LEDs, and the board uses only 3 pins for them.', tryThis: 'Change 80 to 30 for a faster light. Then write lights = 0b11100000 at the top of setup.',
  project: project('Running light', `const int DATA = 11;
const int CLOCK = 13;
const int LATCH = 10;

byte lights = 0b10000000;   // 1 is on, 0 is off

void show() {
  digitalWrite(LATCH, LOW);
  shiftOut(DATA, CLOCK, MSBFIRST, lights);
  digitalWrite(LATCH, HIGH);
  delay(80);
}

void setup() {
  pinMode(DATA, OUTPUT);
  pinMode(CLOCK, OUTPUT);
  pinMode(LATCH, OUTPUT);
}

void loop() {
  for (int i = 0; i < 7; i++) {
    show();
    lights = lights >> 1;   // one place to the right
  }
  for (int i = 0; i < 7; i++) {
    show();
    lights = lights << 1;   // one place to the left
  }
}
`, LIGHTS, [...LIGHT_WIRES, [u('11'), h('j3')], [u('13'), h('j6')], [u('10'), h('j5')]]),
}

/** From a + or - line of the breadboard to a pin at height y on the left side of the card */
const rail = (hole: string, x: number, to: Ref, way: number, y: number, lane: number, color: W[2]): W => [h(hole), to, color, [[x, lane], [way, lane], [way, y]]]
const diary: Example = {
  id: 'heat-diary', about: 'Writes the temperature into a file on a memory card, every second.', tryThis: 'Move the temperature and watch the new lines on the paper. Then take the card out.',
  project: project('Heat diary', `#include <SPI.h>
#include <SD.h>

const int SENSOR = A0;
const int CARD = 10;   // CS of the card

void setup() {
  Serial.begin(9600);
  if (!SD.begin(CARD)) {
    Serial.println("No card!");
    while (true) { }
  }
  SD.remove("heat.txt");   // start with an empty page
}

void loop() {
  float heat = analogRead(SENSOR) * 500.0 / 1023;

  File page = SD.open("heat.txt", FILE_WRITE);
  page.print(millis() / 1000);
  page.print(" s: ");
  page.print(heat, 1);
  page.println(" C");
  page.close();   // now it is saved

  Serial.println(heat, 1);
  delay(1000);
}
`, [plug('lm35', 'heat1', ['g9', 'g8', 'g7']), stand('sdcard', 'card1', [35, -4])], [
    [u('5V'), h('tp14')], [u('GND.1'), h('tn15')], [h('tp8'), h('j9')], [h('tn6'), h('j7')], [u('A0'), h('j8'), 'blue'],
    rail('tn21', 24, 'card1:GND', 28.6, 1, 25, 'black'), rail('tp22', 25, 'card1:VCC', 29.4, 2, 26, 'red'),
    beside('12', 12.4, 'card1:MISO', 33.8, 3, -6, 'violet'), beside('11', 13.4, 'card1:MOSI', 33, 4, -5, 'blue'), beside('13', 11.4, 'card1:SCK', 32.2, 5, -4, 'green'), beside('10', 14.4, 'card1:CS', 31.4, 6, -3, 'yellow')]),
}

export const SPI_EXAMPLES: Example[] = [runner, diary]
