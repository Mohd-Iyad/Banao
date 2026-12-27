import { describe, expect, test } from 'vitest'
import type { BoardType, EspBoard } from '../../src/compiler/boards'
import { createEsp, type Esp } from '../../src/sim/board/esp'
import type { Bus, PinDrive } from '../../src/sim/board/types'
import { nodeCompile } from '../../tools/precompile'
import { bench } from './harness'

const MS = 16_000, HZ = 16_000_000
interface Edge extends PinDrive { cycle: number }
interface Table { esp: Esp; text: string; edges: Record<string, Edge[]>; volts: Record<string, number>; cannot: string[]; run(ms: number): void }

async function program(code: string, board: BoardType) {
  const r = await nodeCompile(code, board); if (!r.ok) throw new Error(JSON.stringify(r.problems)); return r.program.bytes
}
/** An ESP on a table: writes down everything it does */
async function table(code: string, board: EspBoard = 'esp32', bus?: Bus): Promise<Table> {
  const t: Table = {
    text: '', edges: {}, volts: {}, cannot: [],
    esp: createEsp(board, {
      onPin: (pin, d, cycle) => (t.edges[pin] ??= []).push({ ...d, cycle }), readVolts: pin => t.volts[pin] ?? 0,
      onSerial: b => { t.text += String.fromCharCode(b) }, onCannot: (pin, why) => { t.cannot.push(`${pin} ${why}`) }, bus,
    }),
    run(ms) { t.esp.runUntil(t.esp.cycle + ms * MS) },
  }
  t.esp.load(await program(code, board)); return t
}
const say = (body: string, before = '') => `${before}\nvoid setup() {\n  Serial.begin(115200);\n${body}\n}\nvoid loop() {}\n`
const last = (t: Table, pin: string) => t.edges[pin].at(-1)!
/** Share of time high and frequency, over whole periods */
function wave(edges: Edge[]) {
  const up = edges.filter((e, i) => e.high && !edges[i - 1]?.high).slice(1), a = up[0].cycle, b = up.at(-1)!.cycle; let high = 0
  edges.forEach((e, i) => { if (e.high && e.cycle >= a && e.cycle < b) high += edges[i + 1].cycle - e.cycle })
  return { duty: high / (b - a), hz: (up.length - 1) / ((b - a) / HZ) }
}

describe('pins', () => {
  test('blink keeps time, on the light of each board', async () => {
    for (const [board, pin] of [['esp32', '2'], ['esp8266', 'D4']] as const) {
      const t = await table('void setup() { pinMode(LED_BUILTIN, OUTPUT); }\nvoid loop() { digitalWrite(LED_BUILTIN, HIGH); delay(100); digitalWrite(LED_BUILTIN, LOW); delay(100); }', board); t.run(1000)
      const w = wave(t.edges[pin]); expect(w.duty).toBeCloseTo(.5, 2); expect(w.hz).toBeCloseTo(5, 1)
    }
  })
  test('modes: pull-up, pull-down, and pins that have neither', async () => {
    const t = await table(say('  pinMode(4, INPUT_PULLUP); pinMode(5, INPUT_PULLDOWN); pinMode(18, INPUT); pinMode(34, INPUT_PULLUP);')); t.run(5)
    expect(['4', '5', '18', '34'].map(p => last(t, p).mode)).toEqual(['pullup', 'pulldown', 'input', 'input'])
    const e = await table(say('  pinMode(D0, INPUT_PULLUP); pinMode(D3, INPUT_PULLUP);'), 'esp8266'); e.run(5)
    expect(['D0', 'D3'].map(p => last(e, p).mode)).toEqual(['input', 'pullup'])
  })
  test('digitalRead follows the wire', async () => {
    const t = await table('void setup() { Serial.begin(115200); pinMode(23, INPUT); }\nvoid loop() { Serial.print(digitalRead(23)); delay(10); }'); t.run(25); t.esp.setLevel('23', true); t.run(25)
    expect(t.text).toMatch(/^0{2,3}1{2,3}$/)
  })
  test('a pin that can only listen says so and never drives', async () => {
    const t = await table(say('  pinMode(34, OUTPUT); digitalWrite(34, HIGH); analogWrite(35, 100); analogRead(5);')); t.run(5)
    expect(new Set(t.cannot)).toEqual(new Set(['34 output', '35 output', '5 analog'])); expect(['34', '35'].map(p => last(t, p).mode)).toEqual(['input', 'input'])
  })
  test('attachInterrupt counts edges, also when they come close together', async () => {
    const t = await table('volatile int n = 0, m = 0;\nvoid IRAM_ATTR hit() { n++; }\nvoid IRAM_ATTR both() { m++; }\nvoid setup() { Serial.begin(115200); pinMode(15, INPUT_PULLUP); attachInterrupt(digitalPinToInterrupt(15), hit, FALLING); attachInterrupt(27, both, CHANGE); delay(50); Serial.printf("%d %d", n, m); }\nvoid loop() {}')
    t.esp.setLevel('15', true); t.run(5)
    for (let i = 0; i < 6; i++) { t.esp.setLevel('15', false); t.esp.setLevel('27', true); t.run(.05); t.esp.setLevel('15', true); t.esp.setLevel('27', false); t.run(1) }
    t.run(60); expect(t.text).toBe('6 12')
  })
})

describe('voltages', () => {
  test('12 bits on the ESP32, 10 on the ESP8266', async () => {
    const a = await table('void setup() { Serial.begin(115200); }\nvoid loop() { Serial.println(analogRead(34)); Serial.println(analogReadMilliVolts(34)); delay(20); }')
    a.volts['34'] = 1.65; a.run(10); expect(a.text.split('\r\n').slice(0, 2)).toEqual(['2048', '1650'])
    a.text = ''; a.volts['34'] = 5; a.run(20); expect(a.text).toMatch(/^4095\r\n3300/)
    const b = await table(say('  Serial.println(analogRead(A0));'), 'esp8266'); b.volts.A0 = 3.3; b.run(10); expect(b.text).toBe('1023\r\n')
  })
  test('pins that share their measuring part with Wi-Fi stop measuring', async () => {
    const t = await table(say('  Serial.println(analogRead(4)); WiFi.begin("Banao-WiFi", ""); Serial.println(analogRead(4)); Serial.println(analogRead(34));', '#include <WiFi.h>')); t.volts = { 4: 1.65, 34: 1.65 }; t.run(20)
    expect(t.text).toBe('2048\r\n0\r\n2048\r\n'); expect(t.cannot).toEqual(['4 radio'])
  })
  test('dacWrite gives a steady voltage, and digitalWrite ends it', async () => {
    const t = await table(say('  dacWrite(25, 128); delay(5); digitalWrite(25, LOW);')); t.run(3); expect(last(t, '25').volts).toBeCloseTo(1.656, 2); t.run(5); expect(last(t, '25')).toMatchObject({ mode: 'output', high: false }); expect(last(t, '25').volts).toBeUndefined()
  })
})

describe('pulses', () => {
  test('ledcWrite at 5 kHz, analogWrite at 1 kHz', async () => {
    const t = await table(say('  ledcAttach(18, 5000, 8); ledcWrite(18, 64); analogWrite(19, 191);')); t.run(50)
    const a = wave(t.edges['18']), b = wave(t.edges['19']); expect(a.duty).toBeCloseTo(.25, 3); expect(a.hz).toBeCloseTo(5000, 0); expect(b.duty).toBeCloseTo(191 / 256, 2); expect(b.hz).toBeCloseTo(1000, 0)
  })
  test('0 is fully off and 255 fully on', async () => {
    for (const board of ['esp32', 'esp8266'] as const) {
      const [a, b, x, y] = board === 'esp32' ? ['18', '19', '18', '19'] : ['D1', 'D2', 'D1', 'D2'], t = await table(say(`  analogWrite(${a}, 0); analogWrite(${b}, 255);`), board); t.run(20)
      expect([last(t, x).high, last(t, y).high]).toEqual([false, true]); expect(t.edges[y].length).toBeLessThan(5)
    }
  })
  test('tone plays and stops by itself', async () => {
    const t = await table(say('  tone(13, 440, 100);')); t.run(300)
    expect(wave(t.edges['13']).hz).toBeCloseTo(440, 0); expect(last(t, '13').high).toBe(false); expect(last(t, '13').cycle / MS).toBeLessThan(110)
  })
  test('servo pulses', async () => {
    const t = await table(say('  s.attach(13); s.write(90);', '#include <ESP32Servo.h>\nServo s;')); t.run(200)
    const w = wave(t.edges['13']); expect(w.hz).toBeCloseTo(50, 1); expect(w.duty * 20_000).toBeCloseTo(1472, -1)
  })
})

describe('the program', () => {
  test('numbers are as big as on a real ESP', async () => {
    const t = await table(say('  int a = 300 * 300; int b = 60 * 60 * 24; unsigned c = 4000000000; Serial.printf("%d %d %u %s %.2f", a, b, c, "ok", 3.14159);')); t.run(20)
    expect(t.text).toBe('90000 86400 4000000000 ok 3.14')
  })
  test('hears the computer', async () => {
    const t = await table('void setup() { Serial.begin(115200); }\nvoid loop() { if (Serial.available()) { String s = Serial.readStringUntil(\'\\n\'); Serial.println("got " + s); } }')
    t.run(5); t.esp.serialIn(new TextEncoder().encode('on\n')); t.run(50); expect(t.text).toBe('got on\r\n')
  })
  test('millis keeps time', async () => {
    const t = await table(say('  delay(1000); Serial.print(millis());')); t.run(1100); expect(Math.abs(+t.text - 1000)).toBeLessThan(5)
  })
  test('joins the practice Wi-Fi after about two seconds, and no other', async () => {
    const code = (inc: string, name: string) => say(`  WiFi.begin("${name}", "x"); unsigned long t = millis(); while (WiFi.status() != WL_CONNECTED && millis() - t < 3000) delay(100); Serial.print(WiFi.localIP()); Serial.print(" "); Serial.print(millis() - t);`, `#include <${inc}>`)
    for (const [board, inc] of [['esp32', 'WiFi.h'], ['esp8266', 'ESP8266WiFi.h']] as const) {
      const t = await table(code(inc, 'Banao-WiFi'), board); t.run(2500); const [ip, ms] = t.text.split(' '); expect(ip).toBe('192.168.1.50'); expect(+ms).toBeGreaterThan(1700); expect(+ms).toBeLessThan(2100)
    }
    const no = await table(code('WiFi.h', 'Home')); no.run(3500); expect(no.text).toMatch(/^0\.0\.0\.0 3/)
  })
  test('ESP.restart starts again', async () => {
    const t = await table(say('  pinMode(4, OUTPUT); digitalWrite(4, HIGH); Serial.print("a"); Serial.flush(); delay(20); ESP.restart();')); t.run(100)
    expect(t.text).toMatch(/^a{4,6}$/); expect(t.edges['4'].some(e => e.mode === 'input' && e.cycle > 100)).toBe(true)
  })
  test('talks to a part on the two-wire bus, and notices when nobody answers', async () => {
    const got: number[] = [], opened: number[] = [], bus: Bus = { open: a => { opened.push(a); return a === 0x27 }, write: b => { got.push(b) }, read: () => 42 }
    const t = await table(say('  Wire.begin(); Wire.beginTransmission(0x27); Wire.write(7); Serial.print(Wire.endTransmission()); Wire.beginTransmission(0x30); Serial.print(Wire.endTransmission()); Wire.requestFrom(0x27, 1); Serial.print(Wire.read());', '#include <Wire.h>'), 'esp32', bus); t.run(50)
    expect(got).toEqual([7]); expect(opened).toContain(0x30); expect(t.text).toBe('0242'); expect(t.esp.wire).toEqual(['21', '22'])
    const other = await table(say('  Wire.begin(4, 5);', '#include <Wire.h>'), 'esp32', bus); other.run(5); expect(other.esp.wire).toEqual(['4', '5'])
  })
  test('costs about as much time as the Uno', async () => {
    const body = 'unsigned long x = 1;\nvoid setup() {}\nvoid loop() { for (long i = 0; i < 1000; i++) x = x * 1103515245UL + 12345UL; }'
    const u = bench(await program(body, 'uno')), t = await table(body), time = (run: () => void) => { run(); const a = performance.now(); run(); return performance.now() - a }
    const uno = time(() => u.run(500)), esp = time(() => t.run(500)); expect(esp).toBeLessThan(uno * 2 + 20)
  })
})

describe.each([['esp32s3', { light: '48', in: '4', out: '5', knob: '1', serial: [16, 15] }], ['esp32c3', { light: '8', in: '10', out: '1', knob: '0', serial: [19, 18] }]] as const)('the stand-in for the %s', (board, B) => {
  test('has its own pins and light, and knows which board it is', async () => {
    const t = await table(say(`#ifdef CONFIG_IDF_TARGET_${board.toUpperCase()}\n  Serial.print("mine ");\n#endif\n  Serial.println(sizeof(int)); pinMode(${B.in}, INPUT_PULLUP); pinMode(LED_BUILTIN, OUTPUT); digitalWrite(LED_BUILTIN, HIGH);`), board); t.run(20)
    expect(t.text).toBe('mine 4\r\n'); expect(last(t, B.in).mode).toBe('pullup')
    const up = t.edges[B.light].filter((e, i, a) => e.high && !a[i - 1]?.high); expect(up.length).toBe(24) // the message for a light with three colours
  })
  test('measures with 12 bits, and only on the pins that can', async () => {
    const t = await table(say(`  Serial.print(analogRead(${B.knob})); analogRead(${board === 'esp32s3' ? 47 : 7});`), board); t.volts[B.knob] = 1.65; t.run(5)
    expect(+t.text).toBeGreaterThan(2000); expect(+t.text).toBeLessThan(2100); expect(t.cannot).toEqual([`${board === 'esp32s3' ? 47 : 7} analog`])
  })
  test('makes pulses, hears interrupts and keeps time', async () => {
    const t = await table(`volatile int n = 0;\nvoid IRAM_ATTR hit() { n++; }\nvoid setup() { Serial.begin(115200); ledcAttach(${B.out}, 5000, 8); ledcWrite(${B.out}, 64); pinMode(${B.in}, INPUT_PULLUP); attachInterrupt(${B.in}, hit, FALLING); delay(50); Serial.print(n); Serial.print(" "); Serial.print(millis()); }\nvoid loop() {}`, board); t.esp.setLevel(B.in, true); t.run(5)
    for (let i = 0; i < 3; i++) { t.esp.setLevel(B.in, false); t.run(1); t.esp.setLevel(B.in, true); t.run(1) } t.run(50); const w = wave(t.edges[B.out]); expect(w.hz).toBeCloseTo(5000, -2); expect(w.duty).toBeCloseTo(.25, 1); expect(t.text).toMatch(/^3 5[01]$/)
  })
})
