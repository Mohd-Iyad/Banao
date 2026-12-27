import { describe, expect, it } from 'vitest'
import type { Program } from '../../src/compiler/types'
import { codeOf, withCode } from '../../src/model/code'
import { remove } from '../../src/editor/ops'
import { together } from '../../src/editor/oneBoard'
import { PARTS } from '../../src/parts'
import { fromFile, toFile } from '../../src/save/file'
import { nodeCompile } from '../../tools/precompile'
import { circuit, createWorld, kinds, run } from './kit'

const made = new Map<string, Promise<Program>>()
const build = (code: string, board: 'uno' | 'nano' | 'mega' | 'esp32' = 'uno') => { const k = board + code; if (!made.has(k)) made.set(k, nodeCompile(code, board).then(r => { if (!r.ok) throw new Error(JSON.stringify(r.problems)); return r.program })); return made.get(k)! }
const BLINK = (pin: number, ms: number) => `void setup() { pinMode(${pin}, OUTPUT); Serial.begin(115200); } void loop() { digitalWrite(${pin}, HIGH); delay(${ms}); digitalWrite(${pin}, LOW); delay(${ms}); Serial.println("${ms}"); }`
const TALK = `#include <SoftwareSerial.h>
SoftwareSerial link(2, 3); int n, good, bad;
void setup() { Serial.begin(115200); link.begin(9600); link.setTimeout(100); delay(20); }
void loop() { link.print("n="); link.println(++n); String s = link.readStringUntil('\\n'); s.trim(); if (s == "ok " + String(n)) good++; else bad++; if (n % 10 == 0) { Serial.print(good); Serial.print(" "); Serial.println(bad); } }`
const ANSWER = `#include <SoftwareSerial.h>
SoftwareSerial link(2, 3);
void setup() { link.begin(9600); link.setTimeout(100); }
void loop() { if (link.available()) { String s = link.readStringUntil('\\n'); s.trim(); if (s.startsWith("n=")) { link.print("ok "); link.println(s.substring(2)); } } }`
const CROSS = ['a:3 - b:2', 'b:3 - a:2', 'a:GND.1 - b:GND.1']
/** The last whole line that a board said */
const last = (s: string) => s.trim().split('\r\n').at(-1)!

describe('two boards', () => {
  it('each runs its own program, and each has its own words', async () => {
    const w = createWorld(circuit({ a: 'uno', b: 'nano', r1: 'resistor', l1: 'led', r2: 'resistor', l2: 'led' }, ['a:9 - r1:1', 'r1:2 - l1:A', 'l1:K - a:GND.1', 'b:5 - r2:1', 'r2:2 - l2:A', 'l2:K - b:GND.1']), await build(BLINK(9, 100)), { others: { b: { program: await build(BLINK(5, 30), 'nano') } } })
    let a = '', b = ''; for (let i = 0; i < 20; i++) { run(w, .05); const f = w.frame(); a += f.boards!.a.serial; b += f.boards!.b.serial; expect(f.serial).toBe(f.boards!.a.serial) }
    expect(a.trim().split('\r\n')).toEqual(Array(a.trim().split('\r\n').length).fill('100')); expect(a.match(/100/g)!.length).toBeGreaterThanOrEqual(4); expect(b.match(/30/g)!.length).toBeGreaterThanOrEqual(15); expect(b).not.toContain('100')
    const f = w.frame(); expect(f.faults).toEqual([]); expect(f.boards!.b.pins['5'].mode).toBe('output'); expect(f.boards!.a.pins['5'].mode).toBe('input')
  })
  it('one switches a pin, the other one sees it', async () => {
    const w = createWorld(circuit({ a: 'uno', b: 'uno' }, ['a:7 - b:7', 'a:GND.1 - b:GND.1']), await build(BLINK(7, 50)), { others: { b: { program: await build('void setup() { pinMode(7, INPUT); pinMode(13, OUTPUT); } void loop() { digitalWrite(13, digitalRead(7)); }') } } })
    const seen = new Set<string>(); for (let i = 0; i < 30; i++) { run(w, .01); const f = w.frame(); seen.add(`${f.boards!.a.pins['7'].high}${f.boards!.b.pins['13'].high}`) }
    expect([...seen].sort()).toEqual(['falsefalse', 'truetrue'])
  })
  it('they talk over two wires with SoftwareSerial, without a mistake', async () => {
    const w = createWorld(circuit({ a: 'uno', b: 'uno' }, CROSS), await build(TALK), { others: { b: { program: await build(ANSWER) } } }); let said = ''
    for (let i = 0; i < 20; i++) { run(w, .1); said += w.frame().boards!.a.serial } const [good, bad] = last(said).split(' ').map(Number); expect(good).toBeGreaterThan(100); expect(bad).toBeLessThanOrEqual(1)
  }, 30_000)
  it('the serial ports of two Megas talk at 115200', async () => {
    const say = (text: string) => text.replaceAll('link', 'Serial1').replace(/#include.*\n.*SoftwareSerial .*?; ?/, '').replaceAll('9600', '115200')
    const w = createWorld(circuit({ a: 'mega', b: 'mega' }, ['a:18 - b:19', 'b:18 - a:19', 'a:GND.1 - b:GND.1']), await build(say(TALK), 'mega'), { others: { b: { program: await build(say(ANSWER.replace('SoftwareSerial link(2, 3);', 'SoftwareSerial link(2, 3); ')), 'mega') } } }); let said = ''
    for (let i = 0; i < 10; i++) { run(w, .1); said += w.frame().boards!.a.serial } const [good, bad] = last(said).split(' ').map(Number); expect(good).toBeGreaterThan(200); expect(bad).toBeLessThanOrEqual(1)
  }, 30_000)
  it('without a shared GND it says so', async () => {
    const w = createWorld(circuit({ a: 'uno', b: 'uno' }, ['a:7 - b:7']), await build(BLINK(7, 50)), { others: { b: { program: await build(BLINK(5, 50)) } } }); run(w, .1)
    const f = w.frame(); expect(kinds(f)).toContain('no-common-ground'); expect(f.faults.find(x => x.kind === 'no-common-ground')!.explain).toContain('Join a GND pin')
  })
  it('without a shared GND nothing gets across, by a wire or through a resistor', async () => {
    for (const wires of [['a:7 - b:7'], ['a:7 - r:1', 'r:2 - b:7']]) {
      const heard = async (shared: string[]) => { const w = createWorld(circuit({ a: 'uno', b: 'uno', r: 'resistor' }, [...wires, ...shared]), await build(BLINK(7, 50)), { others: { b: { program: await build('int n; void setup() { pinMode(7, INPUT); Serial.begin(115200); } void loop() { n = 0; for (int i = 0; i < 100; i++) { n += digitalRead(7) != (millis() / 50 % 2 == 0); delay(5); } Serial.println(n); }') } } }); run(w, 1.2); return Number(last(w.frame().boards!.b.serial)) }
      expect(Math.min(await heard(['a:GND.1 - b:GND.1']), 100 - await heard(['a:GND.1 - b:GND.1']))).toBeLessThan(15)
      const n = await heard([]); expect(n).toBeGreaterThan(20); expect(n).toBeLessThan(80)
    }
  })
  it('typing goes to one board, and Restart starts both', async () => {
    const echo = await build('void setup() { Serial.begin(9600); Serial.println("up"); } void loop() { if (Serial.available()) Serial.write(Serial.read()); }')
    const w = createWorld(circuit({ a: 'uno', b: 'uno' }, []), echo, { others: { b: { program: echo } } }); run(w, .1); w.frame(); w.serial('x', 'b'); run(w, .1); let f = w.frame(); expect([f.boards!.a.serial, f.boards!.b.serial]).toEqual(['', 'x'])
    w.reset(); run(w, .2); f = w.frame(); expect([f.boards!.a.serial, f.boards!.b.serial]).toEqual(['up\r\n', 'up\r\n'])
  })
  it('follows the lines of the board that is looked at', async () => {
    const w = createWorld(circuit({ a: 'uno', b: 'uno' }, []), await build('void setup() {\n}\nvoid loop() {\n  delay(1);\n}'), { others: { b: { program: await build('void setup() {\n}\nvoid loop() {\n\n\n  delay(1);\n  delay(2);\n}') } } }); w.exact = true; w.lookAt('b')
    const seen: (number | null)[] = []; for (let i = 0; i < 6; i++) { w.run(w.cycle + 16e6, true); seen.push(w.line) } expect(seen.slice(-4).sort()).toEqual([6, 6, 7, 7])
  })
})
const BUS = ['a:A4 - b:A4', 'a:A5 - b:A5', 'a:GND.1 - b:GND.1']
const ANSWERS = `#include <Wire.h>
char got[33]; int n = 0; volatile bool fresh = false;
void hear(int count) { int i = 0; while (Wire.available()) got[i++] = Wire.read(); got[i] = 0; fresh = true; }
void say() { n++; Wire.write("No "); Wire.write((byte)('0' + n % 10)); }
void setup() { Serial.begin(115200); Wire.begin(8); Wire.onReceive(hear); Wire.onRequest(say); }
void loop() { if (fresh) { fresh = false; Serial.println(got); } }`
const ASKS = (speed = 100000) => `#include <Wire.h>
void setup() { Serial.begin(115200); Wire.begin(); Wire.setClock(${speed}); delay(20); }
int n = 0;
void loop() { Wire.beginTransmission(8); Wire.print("x is "); Wire.print(++n); int e = Wire.endTransmission(); Wire.requestFrom(8, 4); String s; while (Wire.available()) s += (char)Wire.read(); Serial.print(e); Serial.print(" "); Serial.println(s); delay(10); }`
const words = (s: string) => s.trim().split('\r\n')
describe('I2C between two boards', () => {
  const both = async (ask: string, answer = ANSWERS, wires = BUS, types: ['uno' | 'nano' | 'mega', 'uno' | 'nano' | 'mega'] = ['uno', 'uno']) => createWorld(circuit({ a: types[0], b: types[1] }, wires), await build(ask, types[0]), { others: { b: { program: await build(answer, types[1]) } } })
  for (const speed of [100000, 400000]) it(`one asks and the other answers, at ${speed / 1000} kHz`, async () => {
    const w = await both(ASKS(speed)); run(w, .2); const f = w.frame(), a = words(f.boards!.a.serial), b = words(f.boards!.b.serial)
    expect(a.slice(0, 5)).toEqual(['0 No 1', '0 No 2', '0 No 3', '0 No 4', '0 No 5']); expect(b.slice(0, 5)).toEqual(['x is 1', 'x is 2', 'x is 3', 'x is 4', 'x is 5']); expect(a.length).toBeGreaterThan(8)
  })
  it('between a Mega and a Nano, each with its own pins', async () => {
    const w = await both(ASKS(), ANSWERS, ['a:20 - b:A4', 'a:21 - b:A5', 'a:GND.1 - b:GND.1'], ['mega', 'nano']); run(w, .1); expect(words(w.frame().boards!.a.serial).slice(0, 2)).toEqual(['0 No 1', '0 No 2'])
  })
  it('a byte takes as long as on real wires', async () => {
    const w = await both(`#include <Wire.h>
void setup() { Serial.begin(115200); Wire.begin(); delay(20); Wire.beginTransmission(8); for (int i = 0; i < 20; i++) Wire.write(i); unsigned long t = micros(); Wire.endTransmission(); Serial.println(micros() - t); } void loop() {}`); run(w, .1)
    const us = Number(words(w.frame().boards!.a.serial)[0]); expect(us).toBeGreaterThan(1890); expect(us).toBeLessThan(2400)
  })
  it('an ESP32 asks an Uno, and Banao says that it cannot answer yet', async () => {
    const wires = ['a:21 - b:A4', 'a:22 - b:A5', 'a:GND.1 - b:GND.1'], w = createWorld(circuit({ a: 'esp32', b: 'uno' }, wires), await build(ASKS(), 'esp32'), { others: { b: { program: await build(ANSWERS) } } })
    run(w, .2); expect(words(w.frame().boards!.a.serial).slice(0, 3)).toEqual(['0 No 1', '0 No 2', '0 No 3']); expect(kinds(w.frame())).not.toContain('alone')
    const p = circuit({ a: 'esp32', b: 'uno' }, wires), code = 'void hear(int) {} void setup() { Wire.begin(8); Wire.onReceive(hear); }', x = createWorld({ ...p, code: [{ name: 'sketch.ino', text: code }] }, await build('void setup() {} void loop() {}', 'esp32'), { others: { b: { program: await build(ASKS()) } } }); run(x, .3)
    expect(x.frame().faults.find(f => f.kind === 'alone')?.symptom).toBe('This board does not hear the other one on I2C.')
  })
  it('gives 255 after the last byte', async () => {
    const w = await both('#include <Wire.h>\nvoid setup() { Serial.begin(115200); Wire.begin(); delay(20); Wire.requestFrom(8, 4); while (Wire.available()) { Serial.print(Wire.read()); Serial.print(" "); } } void loop() {}', '#include <Wire.h>\nvoid say() { Wire.write("AB"); }\nvoid setup() { Wire.begin(8); Wire.onRequest(say); } void loop() {}')
    run(w, .1); expect(w.frame().boards!.a.serial).toBe('65 66 255 255 ')
  })
  it('a sleepy board makes the other one wait, and one without power says nothing', async () => {
    const w = await both(ASKS(), ANSWERS.replace('void say() {', 'void say() { delayMicroseconds(3000);')); run(w, .2); const a = words(w.frame().boards!.a.serial); expect(a.slice(0, 3)).toEqual(['0 No 1', '0 No 2', '0 No 3']); expect(a.length).toBeLessThan(13)
    const off = await both(ASKS(), ANSWERS, [...BUS, 'b:RESET - b:GND.2']); run(off, .1); expect(words(off.frame().boards!.a.serial)[0].trim()).toBe('2')
  })
  it('nobody answers with crossed wires, another address or no shared GND', async () => {
    const one = async (wires: string[], ask = ASKS()) => { const w = await both(ask, ANSWERS, wires); run(w, .1); return words(w.frame().boards!.a.serial)[0].trim() }
    expect(await one(['a:A4 - b:A5', 'a:A5 - b:A4', 'a:GND.1 - b:GND.1'])).toBe('2'); expect(await one(BUS.slice(0, 2))).toBe('2'); expect(await one(BUS, ASKS().replace('beginTransmission(8)', 'beginTransmission(9)').replace('requestFrom(8', 'requestFrom(9'))).toBe('2')
  })
  it('both can ask and answer, in turns', async () => {
    const turn = (me: number, you: number, at: number) => `#include <Wire.h>
volatile int got = 0; void hear(int) { while (Wire.available()) got = Wire.read(); }
void setup() { Serial.begin(115200); Wire.begin(${me}); Wire.onReceive(hear); delay(${at}); }
void loop() { Wire.beginTransmission(${you}); Wire.write(${me * 10}); int e = Wire.endTransmission(); delay(20); Serial.print(e); Serial.print(" "); Serial.println(got); }`
    const w = await both(turn(3, 4, 20), turn(4, 3, 30)); run(w, .2); const f = w.frame(); expect(words(f.boards!.a.serial)[2]).toBe('0 40'); expect(words(f.boards!.b.serial)[2]).toBe('0 30')
  })
  it('a sensor on the same wires still answers, and Restart starts the talk again', async () => {
    const scan = `#include <Wire.h>
void setup() { Serial.begin(115200); Wire.begin(); delay(20); for (int i = 1; i < 120; i++) { Wire.beginTransmission(i); if (!Wire.endTransmission()) { Serial.print(i); Serial.print(" "); } } } void loop() {}`
    const w = createWorld(circuit({ a: 'uno', b: 'uno', lcd: 'lcd1602' }, [...BUS, 'lcd:SDA - a:A4', 'lcd:SCL - a:A5', 'lcd:VCC - a:5V', 'lcd:GND - a:GND.2']), await build(scan), { others: { b: { program: await build(ANSWERS) } } })
    run(w, .2); expect(w.frame().boards!.a.serial.trim()).toBe('8 39'); w.reset(); run(w, .2); expect(w.frame().boards!.a.serial.trim()).toBe('8 39')
  })
})
const FOUR = (m: string[], s: string[]) => [...m.map((pin, i) => `a:${pin} - b:${s[i]}`), 'a:GND.1 - b:GND.1'], UNO = ['10', '11', '12', '13'], MEGA = ['53', '51', '50', '52']
const SPI_ANSWERS = (mode = 0, more = '') => `#include <SPI.h>
volatile byte buf[20], n = 0; volatile bool whole = false;
ISR(SPI_STC_vect) { byte c = SPDR; if (n < 19) buf[n++] = c; if (c == 10) whole = true; SPDR = c + 1; }
void setup() { Serial.begin(115200); pinMode(MISO, OUTPUT); SPCR |= _BV(SPE) | ${mode << 2}${more}; SPDR = 7; SPI.attachInterrupt(); }
void loop() { if (whole) { buf[n - 1] = 0; Serial.println((char *)buf); n = 0; whole = false; } }`
const SPI_ASKS = (wait = 20, mode = 'SPI_MODE0', order = 'MSBFIRST') => `#include <SPI.h>
void setup() { Serial.begin(115200); SPI.begin(); delay(20); }
void loop() { SPI.beginTransaction(SPISettings(1000000, ${order}, ${mode})); digitalWrite(SS, LOW); delayMicroseconds(20); const char *p = "Hello\\n"; while (*p) { Serial.print(SPI.transfer(*p++)); Serial.print(" "); delayMicroseconds(${wait}); } digitalWrite(SS, HIGH); SPI.endTransaction(); Serial.println(); delay(10); }`
describe('SPI between two boards', () => {
  const both = async (ask: string, answer: string, wires = FOUR(UNO, UNO), types: ['uno' | 'nano' | 'mega', 'uno' | 'nano' | 'mega'] = ['uno', 'uno']) => { const w = createWorld(circuit({ a: types[0], b: types[1] }, wires), await build(ask, types[0]), { others: { b: { program: await build(answer, types[1]) } } }); run(w, .08); const f = w.frame(); return { a: words(f.boards!.a.serial), b: words(f.boards!.b.serial) } }
  const GOOD = '73 102 109 109 112'
  it('the letters arrive, and each answer comes with the next letter', async () => {
    const r = await both(SPI_ASKS(), SPI_ANSWERS()); expect(r.b.slice(0, 3)).toEqual(['Hello', 'Hello', 'Hello']); expect(r.a[0].trim()).toBe(`7 ${GOOD}`); expect(r.a[1].trim()).toBe(`11 ${GOOD}`)
  })
  for (const mode of [1, 2, 3]) it(`in mode ${mode}`, async () => { const r = await both(SPI_ASKS(20, `SPI_MODE${mode}`), SPI_ANSWERS(mode)); expect(r.b[1]).toBe('Hello'); expect(r.a[1].trim()).toBe(`11 ${GOOD}`) })
  it('with the lowest bit first, and between a Mega and a Nano', async () => {
    const low = await both(SPI_ASKS(20, 'SPI_MODE0', 'LSBFIRST'), SPI_ANSWERS(0, ' | _BV(DORD)')); expect(low.b[1]).toBe('Hello'); expect(low.a[1].trim()).toBe(`11 ${GOOD}`)
    const mega = await both(SPI_ASKS(), SPI_ANSWERS(), FOUR(MEGA, UNO), ['mega', 'nano']); expect(mega.b[1]).toBe('Hello'); expect(mega.a[1].trim()).toBe(`11 ${GOOD}`)
    const back = await both(SPI_ASKS(), SPI_ANSWERS(), FOUR(UNO, MEGA), ['nano', 'mega']); expect(back.b[1]).toBe('Hello'); expect(back.a[1].trim()).toBe(`11 ${GOOD}`)
  })
  it("with the chip's own registers on both sides, and no interrupt", async () => {
    const r = await both(`byte put(byte v) { SPDR = v; while (!(SPSR & _BV(SPIF))); return SPDR; }
void setup() { Serial.begin(115200); digitalWrite(SS, HIGH); pinMode(SS, OUTPUT); pinMode(MOSI, OUTPUT); pinMode(SCK, OUTPUT); SPCR = _BV(SPE) | _BV(MSTR) | _BV(SPR1); delay(20); digitalWrite(SS, LOW); for (int i = 1; i < 7; i++) { Serial.print(put(i * 10)); Serial.print(" "); delayMicroseconds(50); } digitalWrite(SS, HIGH); } void loop() {}`,
      `void setup() { Serial.begin(115200); pinMode(MISO, OUTPUT); SPCR = _BV(SPE); SPDR = 99; } void loop() { if (SPSR & _BV(SPIF)) { byte c = SPDR; SPDR = c * 2; Serial.println(c); } }`)
    expect(r.b).toEqual(['10', '20', '30', '40', '50', '60']); expect(r.a[0].trim()).toBe('99 20 40 60 80 100')
  })
  it('a board that is not chosen, or has no shared GND, gives no answer', async () => {
    const loose = [...FOUR(UNO, UNO).filter(w => !w.includes('a:10')), 'b:10 - b:5V']; expect((await both(SPI_ASKS(), SPI_ANSWERS(), loose)).b).toEqual([''])
    const apart = await both(SPI_ASKS(), SPI_ANSWERS(), FOUR(UNO, UNO).slice(0, 4)); expect(apart.b.join()).not.toContain('Hello')
  })
  it('the answer wire is loose while nobody asks: no mistake, unless pinMode(MISO, OUTPUT) is missing', async () => {
    const see = async (answer: string) => { const w = createWorld(circuit({ a: 'uno', b: 'uno' }, FOUR(UNO, UNO)), await build(SPI_ASKS()), { others: { b: { program: await build(answer) } } }); run(w, .4); return w.frame().faults.map(f => f.symptom) }
    expect(await see(SPI_ANSWERS())).toEqual([]); expect(await see(SPI_ANSWERS().replace('pinMode(MISO, OUTPUT); ', ''))).toContain('Pin 12 reads random values.')
  })
  it('an ESP32 asks an Uno', async () => {
    const w = createWorld(circuit({ a: 'esp32', b: 'uno' }, FOUR(['5', '23', '19', '18'], UNO)), await build(SPI_ASKS().replaceAll('SS,', '5,').replace('SPI.begin();', 'pinMode(5, OUTPUT); digitalWrite(5, HIGH); SPI.begin();'), 'esp32'), { others: { b: { program: await build(SPI_ANSWERS()) } } })
    run(w, .1); const f = w.frame(); expect(words(f.boards!.b.serial)[1]).toBe('Hello'); expect(words(f.boards!.a.serial)[1].trim()).toBe(`11 ${GOOD}`)
  })
})
describe('code of each board', () => {
  it('the first file is that of the first board, as before', () => {
    let p = circuit({ a: 'uno', b: 'nano' }, []); p = { ...p, code: [{ name: 'sketch.ino', text: 'one' }] }; expect(codeOf(p)).toBe('one'); expect(codeOf(p, 'a')).toBe('one'); expect(codeOf(p, 'b')).toContain('void setup()')
    p = withCode(p, 'two', 'b'); expect([codeOf(p, 'a'), codeOf(p, 'b')]).toEqual(['one', 'two']); p = withCode(p, 'uno', 'a'); expect(p.code).toEqual([{ name: 'sketch.ino', text: 'uno' }, { name: 'b.ino', text: 'two', board: 'b' }]); expect(withCode(p, 'two', 'b')).toBe(p)
  })
  it('goes with its board, and stays in the file', () => {
    const p = withCode({ ...circuit({ a: 'uno', b: 'nano' }, []), code: [{ name: 'sketch.ino', text: 'one' }, { name: 'Foo.library', text: '{}' }] }, 'two', 'b'), again = fromFile(toFile(p))
    expect(again.ok && codeOf(again.project, 'b')).toBe('two'); expect(remove(p, PARTS, ['b']).code.map(f => f.text)).toEqual(['one', '{}'])
    const left = remove(p, PARTS, ['a']); expect(left.code).toEqual([{ name: 'sketch.ino', text: 'two' }, { name: 'Foo.library', text: '{}' }]); expect(codeOf(remove(p, PARTS, ['a', 'b']))).toBe('one')
  })
  it('two boards may be on the workbench, one of them with Wi-Fi', () => {
    expect([['uno', 'nano'], ['uno', 'esp32'], ['esp32', 'esp8266'], ['uno', 'uno', 'uno']].map(t => together(t, true))).toEqual([true, true, false, false]); expect(together(['uno', 'nano'], false)).toBe(false); expect(together(['uno'], false)).toBe(true)
  })
})
