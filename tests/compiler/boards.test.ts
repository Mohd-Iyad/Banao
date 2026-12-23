// Code for the ESP boards, and code that was written for another board. Every one-click repair must really repair the code.
import { describe, expect, it } from 'vitest'
import { type BoardType, widen } from '../../src/compiler/boards'
import { buildRaw } from '../../src/compiler/build'
import { linesFor } from '../../src/compiler/esp'
import { explain } from '../../src/compiler/explain'
import { nodeCompile, nodeTools } from '../../tools/precompile'

const sketch = (top: string, setup = '', loop = '') => `${top}\nvoid setup() {\n  ${setup}\n}\nvoid loop() {\n  ${loop}\n}\n`
const GOOD: [string, BoardType[], string][] = [
  ['blink', ['uno', 'esp32', 'esp8266'], sketch('int led = 4;', 'pinMode(led, OUTPUT); Serial.begin(115200);', 'digitalWrite(led, HIGH); delay(500); digitalWrite(led, LOW); Serial.println(millis());')],
  ['screen', ['uno', 'esp32', 'esp8266'], sketch('#include <Wire.h>\n#include <LiquidCrystal_I2C.h>\nLiquidCrystal_I2C lcd(0x27, 16, 2);\nbyte smile[8] = {0, 10, 10, 0, 17, 14, 0, 0};', 'lcd.init(); lcd.backlight(); lcd.createChar(0, smile); lcd.setCursor(3, 1); lcd.print("Hi "); lcd.print(21.5, 1); lcd.write(0);')],
  ['temperature', ['uno', 'esp32', 'esp8266'], sketch('#include <DHT.h>\nDHT dht(4, DHT11);', 'dht.begin(); Serial.begin(9600);', 'float t = dht.readTemperature(); if (isnan(t)) return; Serial.print(t); delay(2000);')],
  ['esp32 only', ['esp32'], sketch('#include <WiFi.h>\n#include <ESP32Servo.h>\nServo arm;\nvolatile int n = 0;\nvoid IRAM_ATTR hit() { n++; }', 'WiFi.mode(WIFI_STA); WiFi.begin("Banao-WiFi", "x"); while (WiFi.status() != WL_CONNECTED) delay(100); Serial.println(WiFi.localIP()); arm.attach(13); arm.write(90); ledcAttach(5, 5000, 8); ledcWrite(5, 10); dacWrite(25, 9); analogReadResolution(10); analogSetAttenuation(ADC_11db); attachInterrupt(15, hit, RISING);', 'int v = analogRead(34); Serial.printf("%d %s\\n", v, "ok");')],
  ['esp8266 only', ['esp8266'], sketch('#include <ESP8266WiFi.h>\n#include <Servo.h>\nServo arm;', 'WiFi.begin("Banao-WiFi", "x"); arm.attach(D5); pinMode(D1, OUTPUT); analogWrite(D1, 100);', 'Serial.println(analogRead(A0));')],
]
describe('correct code is never called a mistake', () => { for (const [name, boards, code] of GOOD) for (const b of boards) it(`${name} on ${b}`, async () => { const r = await nodeCompile(code, b); expect(r.ok ? [] : r.problems).toEqual([]) }) })

interface Bad { name: string; board: BoardType; code: string; line: number; title: RegExp; help?: RegExp; repaired?: true }
const BAD: Bad[] = [
  { name: 'old servo file', board: 'esp32', code: sketch('#include <Servo.h>\nServo s;', 's.attach(13);'), line: 1, title: /Servo\.h does not work/, repaired: true },
  { name: 'Wi-Fi file of the other board', board: 'esp8266', code: sketch('#include <WiFi.h>', 'WiFi.begin("a", "b");'), line: 1, title: /for the ESP32/, repaired: true },
  { name: 'Wi-Fi on the Uno', board: 'uno', code: sketch('#include <WiFi.h>', 'WiFi.begin("a", "b");'), line: 1, title: /no Wi-Fi/ },
  { name: 'ESP32 servo file on the Uno', board: 'uno', code: sketch('#include <ESP32Servo.h>\nServo s;', 's.attach(9);'), line: 1, title: /for the ESP32/, repaired: true },
  { name: 'ESP32 dimming on the Uno', board: 'uno', code: sketch('', 'ledcAttach(9, 5000, 8);'), line: 3, title: /only works on an ESP/, help: /analogWrite/ },
  { name: 'ESP8266 pin name on the Uno', board: 'uno', code: sketch('', 'pinMode(D5, OUTPUT);'), line: 3, title: /D5 is a pin name of the ESP8266/, help: /only the number: 5/ },
  { name: 'old dimming', board: 'esp32', code: sketch('', 'ledcSetup(0, 5000, 8);'), line: 3, title: /old way/, help: /ledcAttach/ },
  { name: 'Uno pin on the ESP32', board: 'esp32', code: sketch('const int LED = 9;', 'pinMode(LED, OUTPUT);'), line: 1, title: /no pin 9\./ },
  { name: 'pin number in a call', board: 'esp8266', code: sketch('', 'pinMode(9, OUTPUT);'), line: 3, title: /ESP8266 board has no pin 9/, help: /D1/ },
  { name: 'analog pin of the Uno', board: 'esp8266', code: sketch('', 'analogRead(A3);'), line: 3, title: /no pin A3/ },
  { name: 'no such thing yet', board: 'esp32', code: sketch('#include <BluetoothSerial.h>'), line: 1, title: /cannot do BluetoothSerial yet/ },
  { name: 'a list that cannot fit', board: 'uno', code: sketch('int big[40000];', 'big[0] = 1;'), line: 1, title: /the list big is too big/, help: /2048 bytes/ },
]
describe('mistakes about boards', () => {
  for (const m of BAD) it(m.name, async () => {
    const r = await nodeCompile(m.code, m.board); expect(r.ok).toBe(false); if (r.ok) return
    expect(r.problems[0]).toMatchObject({ line: m.line }); expect(r.problems[0].title).toMatch(m.title); if (m.help) expect(r.problems[0].help).toMatch(m.help)
    if (m.repaired) { const f = r.problems[0].fix!, lines = m.code.split('\n'); lines[f.line - 1] = f.text; expect(await nodeCompile(lines.join('\n'), m.board)).toMatchObject({ ok: true }) }
  })
})

describe('everyday mistakes on an ESP point at the right place', () => {
  const said = async (code: string, board: BoardType) => { const r = await buildRaw(await nodeTools(), code, board); return 'log' in r ? explain(code, r.log, board)[0] : null }
  it('a missing ;', async () => expect(await said(sketch('', 'int count = 5, b = 6\n  delay(b);'), 'esp32')).toMatchObject({ line: 3 }))
  it('a spelling mistake', async () => { const p = await said(sketch('', 'int a = 5; int b = 7; digitalWrit(b, a);'), 'esp32'); expect(p).toMatchObject({ line: 3 }); expect(p!.fix?.text ?? p!.help).toContain('digitalWrite') })
  it('a spelling mistake in an ESP word', async () => { const p = await said(sketch('', 'ledcAtach(5, 5000, 8);'), 'esp32'); expect(p!.help).toMatch(/ledcAttach/) })
  it('a library that is not there', async () => {
    const a = await said(sketch('', 'WiFi.begin("a", "b");'), 'esp32'); expect(a!.fix?.text).toMatch(/^#include <WiFi\.h>/)
    const b = await said(sketch('Servo arm;'), 'esp32'); expect(b!.fix?.text).toMatch(/ESP32Servo/)
  })
  it('too little in the brackets', async () => expect((await said(sketch('#include <LiquidCrystal_I2C.h>\nLiquidCrystal_I2C lcd(0x27);'), 'uno'))!.help).toMatch(/16, 2/))
})

it('makes every int as big as on a real ESP, and keeps each line and column', () => {
  const w = widen('int a = 70000; // int\nunsigned b = 5; char c = \'1\';\nshort int d = "int 5"[0];')
  expect(w.code.split('\n')).toEqual(['long a = 70000L; // int', "unsigned long b = 5L; char c = '1';", 'short int d = "int 5"[0L];'])
  expect(w.column(1, 'long a = '.length + 1)).toBe('int a = '.length + 1)
})

it('works out sums of small numbers in 32 bits, as a real ESP does', () => {
  expect(widen('byte a = 200; long c = a << 8;', true).code).toMatch(/a \*bzWide<</)
  expect(widen('struct A { virtual int go() = 0; };', true).code).toContain('= 0;')
  expect(widen('int *p = q; f(*p, &x);', true).code).not.toContain('bzWide')
})

it('leaves out the lines that are for another board', () => {
  const used = (code: string, b: 'esp32' | 'esp8266') => linesFor(code, b).split('\n').filter(Boolean).join()
  const both = '#ifdef ESP32\nA\n#elif defined(ESP8266)\nB\n#else\nC\n#endif\nD'
  expect(used(both, 'esp32')).toBe('A,D'); expect(used(both, 'esp8266')).toBe('B,D')
  expect(used('#if defined(ESP32) || defined(ESP8266)\nA\n#else\nB\n#endif', 'esp8266')).toBe('A')
  expect(used('#ifndef ESP32\nA\n#ifdef DEBUG\nB\n#endif\n#endif\nC', 'esp32')).toBe('C')
  expect(used('#ifdef DEBUG\nA\n#else\nB\n#endif', 'esp32')).toBe('A,B')
})
