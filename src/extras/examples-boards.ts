// Example projects for the Nano-compatible and the Mega-compatible board
import { h, led, plug, project, resistor, type W } from '../lessons/data/helpers'
import type { Part, Project, Ref } from '../model/types'
import { PARTS } from '../parts'
import { colX } from '../parts/breadboard'
import type { Example } from './examples'

const TABLE: Part = { id: 'bb1', type: 'breadboard', at: [0, 10], rot: 0 }
/** The Nano across the middle gap, with pin 12 in column 3 and the USB socket at the left edge */
const nano: Part = { id: 'nano1', type: 'nano', rot: 0, leads: Object.fromEntries(PARTS.nano.pins.map((p, i) => [p.id, h(`${i < 15 ? 'h' : 'd'}${i % 15 + 3}`)])) }
const big = (p: Project): Project => ({ ...p, view: { ...p.view, center: [37, 18] } })
const m = (pin: string): Ref => `mega1:${pin}`

const nanoDimmer: Example = {
  id: 'nano-dimmer', about: 'A small board on the breadboard. The knob makes the light brighter.', tryThis: 'Turn the knob. Then make the light do the opposite: 255 - level.',
  project: project('Nano dimmer', `const int KNOB = A7;   // A6 and A7 can only measure
const int LAMP = 3;

void setup() {
  pinMode(LAMP, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int level = analogRead(KNOB) / 4;
  analogWrite(LAMP, level);
  Serial.println(level);
  delay(50);
}
`, [nano, plug('potentiometer', 'knob1', ['c25', 'c27', 'c29'], undefined, 0), resistor('r1', 'i25', 'i21'), led('led1', 'g21', 'g20', 'green')], [
    [h('j12'), h('j25'), 'yellow', []], [h('j14'), h('tn12'), 'black', []], [h('j20'), h('tn17'), 'black', []],
    [h('a14'), h('bp12'), 'red', []], [h('a16'), h('bn13'), 'black', []], [h('a29'), h('bp24'), 'red', []], [h('a25'), h('bn21'), 'black', []], [h('b13'), h('b27'), 'blue', []]], [TABLE]),
}

/** Eight lights in a row. Rail hole k is right above the short leg of its light. */
const LIGHTS = [[5, 4], [8, 6], [11, 9], [14, 11], [17, 14], [20, 16], [23, 19], [26, 21]]
const megaLights: Example = {
  id: 'mega-lights', about: 'Eight lights run from side to side. A Mega has pins for many more.', tryThis: 'Change 80 to 30 for a faster run.',
  project: big(project('Mega running light', `const int FIRST = 23;   // the lights are on 23, 25, 27 and so on to 37
const int LIGHTS = 8;

void setup() {
  for (int i = 0; i < LIGHTS; i++) {
    pinMode(FIRST + i * 2, OUTPUT);
  }
}

void show(int i) {
  digitalWrite(FIRST + i * 2, HIGH);
  delay(80);
  digitalWrite(FIRST + i * 2, LOW);
}

void loop() {
  for (int i = 0; i < LIGHTS; i++) {
    show(i);
  }
  for (int i = LIGHTS - 2; i > 0; i--) {
    show(i);
  }
}
`, LIGHTS.flatMap(([c, k], i) => [led(`led${i + 1}`, `g${c}`, `g${c - 1}`, ['red', 'yellow', 'green', 'blue'][i % 4]), resistor(`r${i + 1}`, `tn${k}`, `i${c - 1}`)]), [
    ...LIGHTS.map(([c], i): W => [m(String(37 - i * 2)), h(`j${c}`), (['yellow', 'green', 'blue', 'violet'] as const)[i % 4], [[42 + colX(c), 10 - i]]]),
    [m('GND.5'), h('tn1'), 'black', [[41.2, 19], [41.2, 17]]]], [{ id: 'mega1', type: 'mega', at: [0, 0], rot: 0 }, { ...TABLE, at: [42, 14] }])),
}
export const BOARD_EXAMPLES: Example[] = [nanoDimmer, megaLights]
