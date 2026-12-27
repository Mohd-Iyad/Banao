// Example projects with two boards that talk to each other, each with its own code
import { button, e, esp, h, led, plug, project, resistor, u } from '../lessons/data/helpers'
import { refPos } from '../model/geometry'
import { type Project, type Pt, type Ref, splitRef } from '../model/types'
import { PARTS } from '../parts'
import type { Example } from './examples'

/** How far to the right the second table stands */
const ASIDE = 38
/** Puts the second project beside the first one. Its board and breadboard get a 2 behind their names, and so do the wires. */
function beside(a: Project, b: Project, wires: [from: string, to: string][] = []): Project {
  const board = b.parts[0].id, other = (id: string) => id === board || id === 'bb1' ? `${id}2` : id, to = (r: Ref): Ref => { const [id, pin] = splitRef(r); return `${other(id)}:${pin}` }
  const parts = [...a.parts, ...b.parts.map(x => ({ ...x, id: other(x.id), ...(x.at && { at: [x.at[0] + ASIDE, x.at[1]] as Pt }), ...(x.leads && { leads: Object.fromEntries(Object.entries(x.leads).map(([k, r]) => [k, to(r)])) }) }))]
  const p: Project = { ...a, parts, wires: [...a.wires, ...b.wires.map(w => ({ ...w, id: `${w.id}b`, from: to(w.from), to: to(w.to), bends: w.bends.map(([x, y]): Pt => [x + ASIDE, y]) }))], code: [...a.code, { name: `${board}2.ino`, text: b.code[0].text, board: `${board}2` }], view: { ...a.view, center: [14 + ASIDE / 2, 24] } }
  // From board to board, in the gap above the breadboards
  const across = wires.map(([from, end], i) => { const y = 25.4 + i * 0.9; return { id: `w${i + 1}c`, from: `${a.parts[0].id}:${from}`, to: `${board}2:${end}`, color: (['blue', 'green', 'black'] as const)[i], bends: [refPos(p, PARTS, `${a.parts[0].id}:${from}`)![0], refPos(p, PARTS, `${board}2:${end}`)![0]].map((x): Pt => [x, y]) } })
  return { ...p, wires: [...p.wires, ...across] }
}

const twoUnos: Example = {
  id: 'two-boards', about: 'Two boards share two wires (I2C). The knob on one board dims the light on the other.', tryThis: 'Turn the knob. Then click the tab of the other board to see its code.',
  project: beside(project('Two boards talk', `#include <Wire.h>

const int KNOB = A0;

void setup() {
  Wire.begin();                // this board asks and sends
}

void loop() {
  int level = analogRead(KNOB) / 4;
  Wire.beginTransmission(8);   // 8 is the address of the other board
  Wire.write(level);
  Wire.endTransmission();
  delay(50);
}
`, [plug('potentiometer', 'knob1', ['g20', 'g22', 'g24'])], [[u('5V'), h('tp14')], [u('GND.1'), h('tn15')], [h('tn18'), h('j20')], [h('tp23'), h('j24')], [u('A0'), h('j22')]]),
  project('', `#include <Wire.h>

const int LAMP = 9;

void hear(int count) {         // runs when the first board sends something
  int level = Wire.read();
  analogWrite(LAMP, level);
}

void setup() {
  pinMode(LAMP, OUTPUT);
  Wire.begin(8);               // this board answers to the address 8
  Wire.onReceive(hear);
}

void loop() {
}
`, [resistor('r1', 'h13', 'h18'), led('led1', 'g18', 'g17')], [[u('GND.1'), h('tn15')], [h('tn16'), h('j17')], [u('9'), h('j13')]]), [['A4', 'A4'], ['A5', 'A5'], ['GND.2', 'GND.2']]),
}

const noWires: Example = {
  id: 'now-lamp', about: 'Two ESP32 boards talk without wires (ESP-NOW). The button on one board switches the light on the other.', tryThis: 'Hold the button down. Then make the light do the opposite: !data[0].',
  project: beside(esp('esp32', 'Light without a wire', `#include <WiFi.h>
#include <esp_now.h>

const int BUTTON = 4;
uint8_t everybody[] = {255, 255, 255, 255, 255, 255};   // an address that every board hears

void setup() {
  pinMode(BUTTON, INPUT_PULLUP);
  WiFi.mode(WIFI_STA);
  esp_now_init();
  esp_now_peer_info_t peer = {};
  memcpy(peer.peer_addr, everybody, 6);
  esp_now_add_peer(&peer);
}

void loop() {
  uint8_t pressed = digitalRead(BUTTON) == LOW;
  esp_now_send(everybody, &pressed, 1);
  delay(50);
}
`, [button('btn1', 13)], [[e('GND.2'), h('tn9'), 'black'], [h('tn14'), h('j15')], [e('4'), h('j13'), 'yellow']]),
  esp('esp32', '', `#include <WiFi.h>
#include <esp_now.h>

const int LAMP = 4;

void hear(const esp_now_recv_info_t *from, const uint8_t *data, int size) {
  digitalWrite(LAMP, data[0]);
}

void setup() {
  pinMode(LAMP, OUTPUT);
  WiFi.mode(WIFI_STA);
  esp_now_init();
  esp_now_register_recv_cb(hear);
}

void loop() {
}
`, [resistor('r1', 'h13', 'h18'), led('led1', 'g18', 'g17')], [[e('GND.2'), h('tn9'), 'black'], [h('tn15'), h('j17')], [e('4'), h('j13'), 'yellow']])),
}

export const TWO_EXAMPLES: Example[] = [twoUnos, noWires]
