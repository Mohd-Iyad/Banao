// Examples for the ESP32-S3 and the ESP32-C3. Both have a small light on the board that takes any colour.
import { esp, h, plug } from '../lessons/data/helpers'
import type { Ref } from '../model/types'
import type { Example } from './examples'
const e = (pin: string): Ref => `esp:${pin}`

const wheel: Example = {
  id: 's3-colour-wheel', about: 'A knob turns the light on an ESP32-S3 through all the colours.', tryThis: 'Turn the knob slowly and watch the small light on the board. Then make it brighter: change 60 to 200.',
  project: esp('esp32s3', 'Colour wheel', `const int KNOB = 1;
const int BRIGHT = 60;

void setup() {
}

void loop() {
  // One turn of the knob: red, then green, then blue, then red again
  int place = map(analogRead(KNOB), 0, 4095, 0, 3 * BRIGHT);
  int step = place % BRIGHT;
  if (place < BRIGHT) {
    rgbLedWrite(RGB_BUILTIN, BRIGHT - step, step, 0);
  } else if (place < 2 * BRIGHT) {
    rgbLedWrite(RGB_BUILTIN, 0, BRIGHT - step, step);
  } else {
    rgbLedWrite(RGB_BUILTIN, step, 0, BRIGHT - step);
  }
  delay(20);
}
`, [plug('potentiometer', 'pot1', ['g10', 'g12', 'g14'])],
  [[e('3V3'), h('tp8'), 'red'], [e('GND.4'), h('tn9'), 'black'], [h('tn10'), h('j10')], [h('tp12'), h('j14')], [e('1'), h('j12'), 'yellow']]),
}

const warm: Example = {
  id: 'c3-warm-light', about: 'The light on an ESP32-C3 shows how warm it is: blue is cold, green is fine, red is hot.', tryThis: 'Click the sensor and make it warmer, or colder.',
  project: esp('esp32c3', 'Warm light', `#include <DHT.h>

DHT dht(4, DHT11);

void setup() {
  Serial.begin(115200);
  dht.begin();
}

void loop() {
  float heat = dht.readTemperature();
  Serial.println(heat);
  if (heat < 18) {
    rgbLedWrite(RGB_BUILTIN, 0, 0, 80);
  } else if (heat < 28) {
    rgbLedWrite(RGB_BUILTIN, 0, 80, 0);
  } else {
    rgbLedWrite(RGB_BUILTIN, 80, 0, 0);
  }
  delay(2000);
}
`, [plug('dht11', 'dht1', ['g14', 'g13', 'g12'])],
  [[e('3V3'), h('tp8'), 'red'], [e('GND.10'), h('tn9'), 'black'], [h('tp12'), h('j14')], [h('tn10'), h('j12')], [e('4'), h('j13'), 'yellow']]),
}
export const NEWER_EXAMPLES: Example[] = [wheel, warm]
