// Whole circuits around the Nano-compatible and the Mega-compatible board: real compiled programs, real electricity
import { describe, expect, test } from 'vitest'
import type { AvrBoard } from '../../src/compiler/boards'
import { nodeCompile } from '../../tools/precompile'
import { after, circuit, createWorld, kinds, run, volts } from './kit'

const compile = async (board: AvrBoard, setup: string, loop = '', top = '') => { const r = await nodeCompile(`${top}\nvoid setup() {\n  Serial.begin(115200);\n  ${setup}\n}\nvoid loop() {\n  ${loop}\n}\n`, board); if (!r.ok) throw Error(JSON.stringify(r.problems)); return r.program }
const problems = async (board: AvrBoard, code: string) => { const r = await nodeCompile(code, board); return r.ok ? [] : r.problems.map(p => p.title) }
/** Everything the program printed in this time */
const said = (w: ReturnType<typeof createWorld>, seconds: number) => after(w, seconds, seconds).serial
const last = (text: string) => text.trim().split(/\r?\n/).at(-1)!

describe.each([['nano', 'A7', ['A4', 'A5'], ['11', '12', '13']], ['mega', 'A15', ['20', '21'], ['51', '50', '52']]] as const)('%s', (board, measure, [sda, scl], [mosi, miso, sck]) => {
  const bare = circuit({ b: board }, [])
  test('blinks its own light and an LED', async () => {
    const w = createWorld(circuit({ b: board, r: ['resistor', { ohms: 220 }], led: ['led', { color: 'red' }] }, ['b:13 - r:1', 'r:2 - led:A', 'led:K - b:GND.1']), await compile(board, 'pinMode(13, OUTPUT);', 'digitalWrite(13, HIGH); delay(500); digitalWrite(13, LOW); delay(500);'))
    const on = after(w, 0.4), off = after(w, 0.5); expect(on.faults).toEqual([])
    expect(Number(on.parts.led.bright)).toBeGreaterThan(0.2); expect(Number(on.parts.b.L)).toBeGreaterThan(0.5); expect(Number(off.parts.led.bright)).toBeLessThan(0.01); expect(Number(off.parts.b.L)).toBeLessThan(0.01)
  })
  test('measures a knob on every analog pin', async () => {
    const pins = Array.from({ length: board === 'nano' ? 8 : 16 }, (_, i) => `A${i}`), w = createWorld(circuit({ b: board, k: 'potentiometer' }, ['b:5V - k:VCC', 'k:GND - b:GND.1', ...pins.map(p => `k:SIG - b:${p}`)]), await compile(board, '', `for (int i = A0; i <= ${measure}; i++) { Serial.print(analogRead(i)); Serial.print(' '); } Serial.println(); delay(20);`))
    for (const [turn, want] of [[0, 1023], [0.5, 512], [1, 0]]) {
      w.control('k', 'turn', turn); after(w, 0.2); const seen = said(w, 0.2).trim().split(/\r?\n/).at(-2)!.trim().split(' ').map(Number)
      expect(seen.length).toBe(pins.length); for (const v of seen) expect(Math.min(Math.abs(v - want), Math.abs(v - (1023 - want)))).toBeLessThan(12)
    }
  })
  test('sends and receives messages', async () => {
    const w = createWorld(bare, await compile(board, 'Serial.println("hello");', 'if (Serial.available()) { Serial.print("got "); Serial.println(Serial.readStringUntil(\'\\n\')); }'))
    expect(said(w, 0.3)).toContain('hello'); w.serial('hi there\n'); expect(said(w, 1.5)).toContain('got hi there')
  })
  test('tone, dimming and millis', async () => {
    const w = createWorld(circuit({ b: board, z: 'buzzer' }, ['b:8 - z:+', 'z:- - b:GND.1']), await compile(board, 'tone(8, 440); analogWrite(5, 64);', 'Serial.println(millis()); delay(100);')), f = after(w, 1.05, 1.05)
    expect(Number(f.parts.z.hz)).toBeCloseTo(440, -1); expect(volts(w, f, 'b:5')).toBeCloseTo(1.25, 1); expect(Math.abs(Number(last(f.serial)) - 1000)).toBeLessThan(110)
  })
  test('turns two servos', async () => {
    const w = createWorld(circuit({ b: board, s: 'servo', t: 'servo' }, ['b:5V - s:V+', 'b:GND.1 - s:GND', 'b:9 - s:SIG', 'b:5V - t:V+', 'b:GND.1 - t:GND', 'b:6 - t:SIG']), await compile(board, 'one.attach(9); two.attach(6); one.write(30); two.write(150); Serial.println(one.read());', '', '#include <Servo.h>\nServo one, two;'))
    const f = after(w, 2, 2); expect(Number(f.parts.s.angle)).toBeCloseTo(30, -0.5); expect(Number(f.parts.t.angle)).toBeCloseTo(150, -0.5); expect(last(f.serial)).toBe('30')
  })
  test('finds and writes a screen on the two wires', async () => {
    const w = createWorld(circuit({ b: board, d: 'lcd1602' }, ['b:5V - d:VCC', 'b:GND.1 - d:GND', `b:${sda} - d:SDA`, `b:${scl} - d:SCL`]), await compile(board, 'Wire.begin(); for (byte a = 1; a < 127; a++) { Wire.beginTransmission(a); if (Wire.endTransmission() == 0) { Serial.print("found "); Serial.println(a, HEX); } } lcd.init(); lcd.backlight(); lcd.print("Hello");', '', '#include <Wire.h>\n#include <LiquidCrystal_I2C.h>\nLiquidCrystal_I2C lcd(0x27, 16, 2);'))
    const f = after(w, 1.5, 1.5); expect(f.serial.trim()).toBe('found 27'); expect(String(f.parts.d.text)).toMatch(/^Hello/)
  })
  test('reads the clock over the two wires, both ways', async () => {
    const w = createWorld(circuit({ b: board, c: 'rtc' }, ['b:5V - c:VCC', 'b:GND.1 - c:GND', `b:${sda} - c:SDA`, `b:${scl} - c:SCL`]), await compile(board, 'if (!rtc.begin()) Serial.println("none"); rtc.adjust(DateTime(2026, 5, 4, 10, 20, 30));', 'DateTime n = rtc.now(); Serial.print(n.hour()); Serial.print(":"); Serial.println(n.minute()); delay(200);', '#include <Wire.h>\n#include <RTClib.h>\nRTC_DS3231 rtc;'))
    expect(said(w, 1.1).trim().split(/\r?\n/)[1]).toBe('10:20')
  })
  test('SPI sends and hears on its own pins', async () => {
    const w = createWorld(circuit({ b: board }, [`b:${mosi} - b:${miso}`]), await compile(board, 'SPI.begin(); SPI.beginTransaction(SPISettings(1000000, MSBFIRST, SPI_MODE0)); Serial.println(SPI.transfer(0xA5), HEX); Serial.println(SPI.transfer(0x3C), HEX); SPI.endTransaction();', '', '#include <SPI.h>'))
    expect(said(w, 0.3).trim().split(/\r?\n/)).toEqual(['A5', '3C'])
  })
  test('reads a card with the RFID library', async () => {
    const w = createWorld(circuit({ b: board, s: 'rfid' }, ['b:3V3 - s:3V3', 'b:GND.1 - s:GND', 'b:9 - s:RST', 'b:10 - s:SDA', `b:${mosi} - s:MOSI`, `b:${miso} - s:MISO`, `b:${sck} - s:SCK`]), await compile(board, 'SPI.begin(); reader.PCD_Init();', 'if (reader.PICC_IsNewCardPresent() && reader.PICC_ReadCardSerial()) { Serial.println("card"); reader.PICC_HaltA(); } delay(50);', '#include <SPI.h>\n#include <MFRC522.h>\nMFRC522 reader(10, 9);'))
    run(w, 0.5); w.control('s', 'card', true); expect(said(w, 1)).toContain('card')
  })
  test('interrupts: a button on pin 2 or 3', async () => {
    const w = createWorld(circuit({ b: board, k: 'button' }, ['b:3 - k:1a', 'k:2a - b:GND.1']), await compile(board, 'pinMode(3, INPUT_PULLUP); attachInterrupt(digitalPinToInterrupt(3), hit, FALLING);', 'Serial.println(n > 0); delay(50);', 'volatile int n;\nvoid hit() { n++; }'))
    expect(last(said(w, 0.3))).toBe('0'); w.control('k', 'down', true); expect(last(said(w, 0.3))).toBe('1')
  })
  test('TimerOne beats', async () => {
    const w = createWorld(bare, await compile(board, 'Timer1.initialize(100000); Timer1.attachInterrupt(tick);', 'delay(1000); noInterrupts(); int k = n; interrupts(); Serial.println(k);', '#include <TimerOne.h>\nvolatile int n;\nvoid tick() { n++; }'))
    const k = Number(last(said(w, 1.1))); expect(k).toBeGreaterThanOrEqual(9); expect(k).toBeLessThanOrEqual(11)
  })
  test('DHT11, and a memory that stays', async () => {
    const w = createWorld(circuit({ b: board, d: 'dht11' }, ['b:5V - d:VCC', 'b:GND.1 - d:GND', 'b:7 - d:DATA']), await compile(board, 'EEPROM.write(E2END, 77); Serial.println(EEPROM.read(E2END)); dht.begin();', 'delay(1500); Serial.print(dht.readTemperature(), 0); Serial.print(" "); Serial.println(dht.readHumidity(), 0);', '#include <DHT.h>\n#include <EEPROM.h>\nDHT dht(7, DHT11);'))
    w.control('d', 'temp', 29); w.control('d', 'hum', 61); const text = said(w, 4); expect(text).toMatch(/^77/); expect(last(text)).toBe('29 61')
  })
  test('an LED without a resistor asks too much of a pin', async () => {
    expect(kinds(after(createWorld(circuit({ b: board, led: ['led', { color: 'red' }] }, ['b:4 - led:A', 'led:K - b:GND.1']), await compile(board, 'pinMode(4, OUTPUT); digitalWrite(4, HIGH);')), 0.3))).toContain('too-much-current')
  })
})

describe('Mega only', () => {
  test('Serial1, Serial2 and Serial3 talk over their pins, both ways', async () => {
    const w = createWorld(circuit({ b: 'mega' }, ['b:18 - b:17', 'b:16 - b:15', 'b:14 - b:19']), await compile('mega', 'Serial1.begin(9600); Serial2.begin(9600); Serial3.begin(9600); Serial1.print("abc");', 'if (Serial2.available()) Serial2.write(Serial2.read()); if (Serial3.available()) Serial3.write(Serial3.read() + 1); if (Serial1.available()) Serial.write(Serial1.read());'))
    expect(said(w, 0.3)).toBe('bcd')
  })
  test('all 54 pins switch, and read each other', async () => {
    const pairs = Array.from({ length: 25 }, (_, i) => [2 + i, 29 + i]).filter(([, b]) => b < 54)
    const w = createWorld(circuit({ b: 'mega' }, pairs.map(([a, b]) => `b:${a} - b:${b}`)), await compile('mega', `int bad = 0; for (int i = 2; i < 27; i++) { pinMode(i, OUTPUT); pinMode(i + 27, INPUT); for (int k = 0; k < 4; k++) { digitalWrite(i, k & 1); delay(1); if (digitalRead(i + 27) != (k & 1)) bad++; } pinMode(i, INPUT); pinMode(i + 27, OUTPUT); digitalWrite(i + 27, HIGH); delay(1); if (!digitalRead(i)) bad++; pinMode(i + 27, INPUT); } Serial.println(bad);`))
    expect(said(w, 0.6).trim()).toBe('0')
  })
  test('dims on 2 to 13 and 44 to 46', async () => {
    const pins = [2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 44, 45, 46], w = createWorld(circuit({ b: 'mega' }, []), await compile('mega', pins.map((p, i) => `analogWrite(${p}, ${40 + i * 12});`).join(' '))), f = after(w, 0.5)
    pins.forEach((p, i) => expect(volts(w, f, `b:${p}`), `pin ${p}`).toBeCloseTo((40 + i * 12) / 255 * 5, 0.9))
  })
  test('interrupts on 18 to 21, and a program past 128 KB', async () => {
    const w = createWorld(circuit({ b: 'mega' }, ['b:22 - b:21', 'b:23 - b:18']), await compile('mega', 'pinMode(22, OUTPUT); pinMode(23, OUTPUT); attachInterrupt(digitalPinToInterrupt(21), a, RISING); attachInterrupt(digitalPinToInterrupt(18), b, RISING); for (int i = 0; i < 5; i++) { digitalWrite(22, 1); digitalWrite(23, i & 1); delay(1); digitalWrite(22, 0); delay(1); } Serial.print(n); Serial.print(" "); Serial.println(m); Serial.println(far(3)); Serial.println(pgm_read_byte_far(pgm_get_far_address(big4) + 29999));', '',
      'volatile int n, m;\nvoid a() { n++; }\nvoid b() { m++; }\nextern "C" const byte big4[];\n' + [1, 2, 3, 4, 5].map(k => `asm(".section .fini1,\\"ax\\",@progbits\\n.global big${k}\\nbig${k}: .fill 30000,1,${k + 40}\\n.text");`).join('\n') + '\n__attribute__((section(".fini2"), noinline, used)) int far(int x) { return x < 1 ? 7 : far(x - 1) + 1; }'))
    const lines = said(w, 0.4).trim().split(/\r?\n/); expect(lines).toEqual(['5 2', '10', '44'])
  })
})

test('pins that the board does not have, or that only measure, are explained', async () => {
  expect(await problems('nano', 'void setup() {\n  pinMode(A7, OUTPUT);\n}\nvoid loop() {}\n')).toEqual(['Line 2: pin A7 can only measure.'])
  expect(await problems('nano', 'const int LED = 30;\nvoid setup() { pinMode(LED, OUTPUT); }\nvoid loop() {}\n')).toEqual(['Line 2: the Nano board has no pin 30.'])
  expect(await problems('mega', 'void setup() { pinMode(53, OUTPUT); analogRead(A15); }\nvoid loop() {}\n')).toEqual([])
  expect(await problems('mega', '#include <SoftwareSerial.h>\nSoftwareSerial s(7, 8);\nvoid setup() { s.begin(9600); }\nvoid loop() {}\n')).toEqual(['Line 2: SoftwareSerial cannot listen on pin 7 of the Mega.'])
})
