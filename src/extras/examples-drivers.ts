// Finished projects with the big stepper motor on its driver, and with the small phone screen
import { e, esp, h, plug, project, stand, u } from '../lessons/data/helpers'
import type { Example } from './examples'
import { LINES } from './examples-gear'

const table: Example = {
  id: 'turntable', about: 'A strong motor turns a table a quarter round, waits, and goes on.', tryThis: 'Change 50 to 200 for a whole turn. Then make the wait of 1000 shorter.',
  project: project('Turntable', `const int STEP_PIN = 3;
const int DIR_PIN = 2;

void turn(int steps) {
  for (int i = 0; i < steps; i++) {
    digitalWrite(STEP_PIN, HIGH);
    delayMicroseconds(2000);
    digitalWrite(STEP_PIN, LOW);
    delayMicroseconds(2000);
  }
}

void setup() {
  pinMode(STEP_PIN, OUTPUT);
  pinMode(DIR_PIN, OUTPUT);
}

void loop() {
  digitalWrite(DIR_PIN, HIGH);
  turn(50);            // 200 steps are a full turn
  delay(1000);
}
`, [plug('a4988', 'drv1', [17, 16, 15, 14, 13, 12, 11, 10].map(n => `g${n}`).concat([17, 16, 15, 14, 13, 12, 11, 10].map(n => `d${n}`))), stand('nema', 'motor1', [34, 25]), stand('battery9v', 'bat1', [35, 42])], [...LINES,
    [h('tp21'), h('bp21'), 'red'], [h('tn22'), h('bn22'), 'black'], [u('3'), h('j11'), 'yellow'], [u('2'), h('j10'), 'green'], [h('i12'), h('i13'), 'orange'],
    [h('bp10'), h('a11'), 'red'], [h('bn9'), h('a10'), 'black'], [h('bn14'), h('a16'), 'black'],
    [h('a13'), 'motor1:A+', 'black'], [h('a12'), 'motor1:A-', 'green'], [h('a14'), 'motor1:B+', 'blue'], [h('a15'), 'motor1:B-', 'red'],
    ['bat1:+', h('a17'), 'red'], ['bat1:-', h('bn24'), 'black']]),
}

const bounce: Example = {
  id: 'phone-screen', about: 'A ball bounces on the screen of an old phone, and the screen counts.', tryThis: 'Change the 6 in fillCircle to 12. Then move the wire of BL away from 3V3.',
  project: esp('esp32', 'Phone screen', `#include <Adafruit_GFX.h>
#include <Adafruit_PCD8544.h>

// CLK, DIN, DC, CE and RST
Adafruit_PCD8544 screen(18, 23, 16, 5, 17);
int x = 20, y = 20;
int stepX = 2, stepY = 1;
int hits = 0;

void setup() {
  screen.begin();
  screen.setContrast(55);
}

void loop() {
  x += stepX;
  y += stepY;
  if (x < 7 || x > 76) { stepX = -stepX; hits++; }
  if (y < 15 || y > 40) { stepY = -stepY; hits++; }

  screen.clearDisplay();
  screen.setCursor(0, 0);
  screen.print("Hits: ");
  screen.print(hits);
  screen.drawFastHLine(0, 8, 84, BLACK);
  screen.fillCircle(x, y, 6, BLACK);
  screen.display();
  delay(50);
}
`, [stand('nokia', 'screen1', [34, 6])], [
    [e('3V3'), h('tp6'), 'red'], [e('GND.1'), h('tn7'), 'black'], [h('tp24'), 'screen1:VCC', 'red'], [h('tp25'), 'screen1:BL', 'orange'], [h('tn23'), 'screen1:GND', 'black'],
    [e('18'), 'screen1:CLK', 'yellow'], [e('23'), 'screen1:DIN', 'blue'], [e('16'), 'screen1:DC', 'green'], [e('5'), 'screen1:CE', 'violet'], [e('17'), 'screen1:RST', 'white']]),
}

export const DRIVER_EXAMPLES: Example[] = [table, bounce]
