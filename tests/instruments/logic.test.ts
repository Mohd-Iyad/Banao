// The logic analyser on real programs: compiled, run in the simulation, recorded and read back
import { describe, expect, it } from 'vitest'
import type { BoardType } from '../../src/compiler/boards'
import { Capture } from '../../src/instruments/logic/capture'
import { cut, findSpeed, line, readI2C, readSerial, readSpi, SPEEDS, type Item } from '../../src/instruments/logic/decode'
import { HZ } from '../../src/sim/world'
import { nodeCompile } from '../../tools/precompile'
import { circuit, createWorld, kinds } from '../sim/kit'

type Parts = Parameters<typeof circuit>[0]
/** Runs a program and records these pins, in pictures of a thirtieth of a second as the page gets them */
async function record(code: string, points: string[], seconds: number, parts: Parts = { uno: 'uno' }, wires: string[] = [], board: BoardType = 'uno', skip = 0) {
  const r = await nodeCompile(code, board); if (!r.ok) throw Error(JSON.stringify(r.problems))
  const w = createWorld(circuit(parts, wires), r.program), c = new Capture()
  if (skip) w.run(skip * HZ)
  w.recordWith({ on: true, points }); let faults: string[] = []
  for (let t = 0; t < seconds; t += 1 / 30) { w.run(w.cycle + Math.round(HZ / 30)); const f = w.frame(); c.add(f.logic!); faults = kinds(f) }
  return { w, c, faults, wave: (i: number) => c.wave(i)! }
}
const text = (r: ReturnType<typeof readSerial>) => r.is === 'ok' ? r.items.filter(x => x.kind === 'byte').map(x => String.fromCharCode(x.value!)).join('') : `${r.is}: ${r.is === 'bad' ? r.why : ''}`
const bytes = (r: ReturnType<typeof readSerial>) => r.is === 'ok' ? r.items.filter(x => x.kind === 'byte').map(x => x.value) : r
const sends = (speed: number, what = '"Hello, 123!"', wait = 20) => `void setup(){Serial.begin(${speed});}\nvoid loop(){Serial.println(${what});delay(${wait});}`

describe('Serial', () => {
  for (const speed of [9600, 115200]) it(`reads Serial.print at ${speed}`, async () => {
    const { wave } = await record(sends(speed), ['uno:1'], .3), r = readSerial(wave(0), speed)
    expect(text(r)).toMatch(/^(Hello, 123!\r\n){5,}/); expect(findSpeed(wave(0))).toBe(speed)
    // A bit lasts exactly as long as the chip makes it: 1667 cycles are not possible, 1664 are
    const e = wave(0).edges, short = Math.min(...Array.from({ length: e.length - 6 }, (_, i) => e[i + 6] - e[i + 5])); expect(short * HZ).toBeCloseTo(speed === 9600 ? 1664 : 136, 3)
  })
  it('never invents letters: every wrong speed says that it cannot read this', async () => {
    for (const speed of [9600, 115200]) {
      const { wave } = await record(sends(speed), ['uno:1'], .3)
      for (const s of SPEEDS) if (Math.abs(Math.log(s / speed)) > .04) { const r = readSerial(wave(0), s); expect(r.is, `${speed} read at ${s}: ${text(r)}`).toBe('bad'); if (r.is === 'bad') expect(r.speed).toBe(speed) }
    }
  })
  it('finds the letters when the recording starts in the middle of them', async () => {
    const { wave } = await record('void setup(){Serial.begin(9600);}\nvoid loop(){Serial.print("abcdefghij");}', ['uno:1'], .3, undefined, undefined, 'uno', .1003)
    const t = text(readSerial(wave(0), 9600)); expect(t.length).toBeGreaterThan(200); expect('abcdefghij'.repeat(60)).toContain(t)
  })
  it('never invents letters, at whatever moment the recording starts', async () => {
    const { wave } = await record(sends(9600, '"Hello"', 5), ['uno:1'], .4), w = wave(0), all = 'Hello\r\n'.repeat(40)
    for (let i = 0; i < 400; i++) { const r = readSerial(cut(w, .05 + i * .000137, .3), 9600), t = text(r); expect(r.is, `${i} ${t}`).toBe('ok'); expect(t.length).toBeGreaterThan(50); expect(all, `${i}`).toContain(t) }
    // Also when only a little was recorded: nothing, or what was really sent
    for (let i = 0; i < 400; i++) { const r = readSerial(cut(w, .05 + i * .000137, .056 + i * .000137), 9600); if (r.is === 'ok') expect(all, `${i} ${text(r)}`).toContain(text(r)) }
  })
  it('says so when letters without a pause can be read in two ways', async () => {
    const { wave } = await record('void setup(){Serial.begin(9600);}\nvoid loop(){Serial.print("U");}', ['uno:1'], .3); expect(readSerial(cut(wave(0), .1003, .3), 9600).is).toBe('bad')
  })
  it('reads the serial pin of an ESP32, and a second port made by a program', async () => {
    const e = await record(sends(115200), ['b:1'], .2, { b: 'esp32' }, [], 'esp32'); expect(text(readSerial(e.wave(0), 115200))).toContain('Hello, 123!\r\n')
    const s = await record('#include <SoftwareSerial.h>\nSoftwareSerial s(10,11);\nvoid setup(){s.begin(9600);}\nvoid loop(){s.print("Pip");delay(5);}', ['uno:11'], .2); expect(text(readSerial(s.wave(0), 9600))).toMatch(/^(Pip){10,}$/)
  })
  it('does not read a blinking light, a PWM pin or a quiet wire as letters', async () => {
    const { wave } = await record('void setup(){pinMode(13,OUTPUT);analogWrite(9,100);}\nvoid loop(){digitalWrite(13,!digitalRead(13));delay(50);}', ['uno:13', 'uno:9', 'uno:7'], .5)
    for (const s of SPEEDS) for (const i of [0, 1]) expect(readSerial(wave(i), s).is, `${i} at ${s}`).not.toBe('ok')
    expect(readSerial(wave(2), 9600)).toEqual({ is: 'none' })
  })
})

const SCREEN = '#include <Wire.h>\nvoid send(byte a,byte b){Wire.beginTransmission(0x3C);Wire.write(a);Wire.write(b);Wire.endTransmission();}\nvoid setup(){Wire.begin();}\nvoid loop(){send(0x00,0xAF);send(0x40,0x5A);Wire.beginTransmission(0x22);Wire.write(7);Wire.endTransmission();delay(20);}'
const I2C = [{ uno: 'uno', s: 'oled' } as Parts, ['uno:A4 - s:SDA', 'uno:A5 - s:SCL', 'uno:5V - s:VCC', 'uno:GND.1 - s:GND']] as const
describe('I2C', () => {
  it('reads what goes to the screen, and who does not answer', async () => {
    const { wave, faults } = await record(SCREEN, ['s:SDA', 's:SCL'], .2, ...[I2C[0], [...I2C[1]]] as [Parts, string[]]), r = readI2C(wave(0), wave(1))
    expect(faults).toEqual([]); if (r.is !== 'ok') throw Error(JSON.stringify(r))
    const say = (x: Item) => x.kind === 'address' ? `${x.value!.toString(16)}${x.read ? 'R' : 'W'}` : x.kind === 'byte' ? x.value!.toString(16) : x.kind
    expect(r.items.slice(0, 20).map(say)).toEqual(['start', '3cW', 'yes', '0', 'yes', 'af', 'yes', 'stop', 'start', '3cW', 'yes', '40', 'yes', '5a', 'yes', 'stop', 'start', '22W', 'no', 'stop'])
    // 100 000 bits in a second
    const c = wave(1).edges; expect((c[4] - c[2]) * 1e6).toBeCloseTo(10, 1)
  })
  it('reads the bytes of the screen library', async () => {
    const { wave } = await record('#include <Adafruit_SSD1306.h>\nAdafruit_SSD1306 d(128,64,&Wire,-1);\nvoid setup(){d.begin(SSD1306_SWITCHCAPVCC,0x3C);d.clearDisplay();d.fillRect(0,0,8,8,SSD1306_WHITE);d.display();}\nvoid loop(){}', ['s:SDA', 's:SCL'], .4, I2C[0], [...I2C[1]])
    const r = readI2C(wave(0), wave(1)); if (r.is !== 'ok') throw Error(JSON.stringify(r))
    expect(new Set(r.items.filter(x => x.kind === 'address').map(x => x.value))).toEqual(new Set([0x3c])); const b = r.items.filter(x => x.kind === 'byte').map(x => x.value); expect(b).toContain(0xaf); expect(b.filter(x => x === 0xff).length).toBeGreaterThanOrEqual(8)
  })
  it('reads bytes that come back from a part', async () => {
    const { wave } = await record('#include <Wire.h>\nvoid setup(){Wire.begin();}\nvoid loop(){Wire.beginTransmission(0x68);Wire.write(0x75);Wire.endTransmission(false);Wire.requestFrom(0x68,1);Wire.read();delay(10);}', ['t:SDA', 't:SCL'], .1, { uno: 'uno', t: 'tilt' }, ['uno:A4 - t:SDA', 'uno:A5 - t:SCL', 'uno:5V - t:VCC', 'uno:GND.1 - t:GND'])
    const r = readI2C(wave(0), wave(1)); if (r.is !== 'ok') throw Error(JSON.stringify(r)); expect(line(r.items, 'hex')).toMatch(/^\[0x68 write\] 0x75\s+\[0x68 read\] 0x68 \(no answer\)/)
  })
  it('says so when the wires are swapped or carry something else', async () => {
    const { wave } = await record(SCREEN, ['s:SDA', 's:SCL'], .2, I2C[0], [...I2C[1]]); expect(readI2C(wave(1), wave(0)).is).toBe('bad'); expect(readSerial(wave(0), 9600).is).toBe('bad')
    const s = await record(sends(9600), ['uno:1', 'uno:2'], .3); expect(readI2C(s.wave(0), s.wave(1)).is).not.toBe('ok'); expect(readI2C(s.wave(1), s.wave(0)).is).not.toBe('ok')
  })
  it('does not change what the program does', async () => {
    const r = await nodeCompile('#include <Wire.h>\nvoid setup(){Serial.begin(9600);Wire.begin();unsigned long t=micros();for(int i=0;i<50;i++){Wire.beginTransmission(0x3C);Wire.write(0);Wire.write(i);Wire.endTransmission();}Serial.print(micros()-t);}\nvoid loop(){}', 'uno'); if (!r.ok) throw Error()
    const took = [false, true].map(on => { const w = createWorld(circuit(I2C[0], [...I2C[1]]), r.program); if (on) w.recordWith({ on, points: ['s:SDA', 's:SCL'] }); w.run(.2 * HZ); return w.frame().serial }); expect(took[1]).toBe(took[0]); expect(+took[0]).toBeGreaterThan(14000)
  })
})

const SHIFT = 'void setup(){pinMode(10,OUTPUT);digitalWrite(10,HIGH);pinMode(11,OUTPUT);pinMode(13,OUTPUT);}\nvoid loop(){digitalWrite(10,LOW);shiftOut(11,13,MSBFIRST,0xA5);shiftOut(11,13,MSBFIRST,0x3C);digitalWrite(10,HIGH);delay(3);}'
describe('SPI and shiftOut', () => {
  const up = { up: true, top: true }
  it('reads shiftOut with and without the select wire', async () => {
    const { wave } = await record(SHIFT, ['uno:13', 'uno:11', 'uno:10'], .1)
    for (const s of [null, wave(2)]) { const b = bytes(readSpi(wave(0), wave(1), s, up)) as number[]; expect(b.length).toBeGreaterThan(20); expect(b.slice(0, 4)).toEqual([0xa5, 0x3c, 0xa5, 0x3c]) }
    expect((bytes(readSpi(wave(0), wave(1), null, { up: true, top: false })) as number[]).slice(0, 2)).toEqual([0xa5, 0x3c])
  })
  it('reads the SPI library', async () => {
    const { wave } = await record('#include <SPI.h>\nvoid setup(){SPI.begin();}\nvoid loop(){digitalWrite(10,LOW);SPI.transfer(0x81);SPI.transfer(0x12);digitalWrite(10,HIGH);delay(2);}', ['uno:13', 'uno:11', 'uno:10'], .1)
    expect((bytes(readSpi(wave(0), wave(1), wave(2), up)) as number[]).slice(0, 4)).toEqual([0x81, 0x12, 0x81, 0x12])
  })
  it('says so when the wires are mixed up or the bits do not make bytes', async () => {
    const { wave } = await record(SHIFT, ['uno:13', 'uno:11', 'uno:10'], .1); expect(readSpi(wave(1), wave(0), null, up).is).toBe('bad'); expect(readSpi(wave(1), wave(0), wave(2), up).is).toBe('bad')
    const five = await record('void setup(){pinMode(11,OUTPUT);pinMode(13,OUTPUT);}\nvoid loop(){for(int i=0;i<5;i++){digitalWrite(13,HIGH);digitalWrite(13,LOW);}delay(2);}', ['uno:13', 'uno:11'], .1); expect(readSpi(five.wave(0), five.wave(1), null, up).is).toBe('bad')
  })
})

describe('the recording', () => {
  it('has the exact moment of every change, also of a pulse of a millionth of a second', async () => {
    const { wave } = await record('void setup(){DDRB|=1;cli();for(;;){PORTB|=1;__asm__("nop\\nnop\\nnop\\nnop\\nnop\\nnop\\nnop\\nnop\\nnop\\nnop\\nnop\\nnop\\nnop\\nnop\\n");PORTB&=~1;delayMicroseconds(100);}}\nvoid loop(){}', ['uno:8'], .05), e = wave(0).edges
    expect(e.length).toBeGreaterThan(500); for (let i = 20; i < 60; i += 2) expect((e[i + 1] - e[i]) * HZ).toBeCloseTo(16, 3)
  })
  it('finds the moment a slow voltage passes the level, between two steps', () => {
    const w = createWorld(circuit({ uno: 'uno', g: 'siggen', r: 'resistor', c: ['capacitor', { uF: .001 }] }, ['g:- - uno:GND.1', 'g:+ - uno:A0', 'g:+ - r:1', 'r:2 - c:1', 'c:2 - uno:GND.1']), null, { controls: { 'g.on': true, 'g.shape': 2, 'g.hz': 100, 'g.height': 5, 'g.middle': 2.5 } }), c = new Capture()
    w.recordWith({ on: true, points: ['uno:A0'] }); w.run(.1 * HZ); c.add(w.frame().logic!); const e = c.wave(0)!.edges
    // A triangle that starts at 2.5 V and moves 1 V in 1 ms: 3 V after 0.5 ms, 5 V after 2.5 ms, and down to 1.5 V after 6 ms
    expect(e[0]).toBeCloseTo(.0005, 6); expect(e[1]).toBeCloseTo(.006, 6); expect(e[2] - e[0]).toBeCloseTo(.01, 6)
  })
  it('joins the pieces, finds edges, forgets the oldest, and starts again when a piece is missing', () => {
    const c = new Capture(), piece = (from: number, to: number, start: boolean, e: number[], fresh = false) => c.add({ from, to, fresh, start: [start], loose: [false], edges: [Float64Array.from(e)] })
    piece(0, 1, false, [.2, .4, .6], true); piece(1, 2, true, [1.5]); expect(Array.from(c.wave(0)!.edges)).toEqual([.2, .4, .6, 1.5]); expect(c.find(0, false, .5)).toBe(1.5); expect(c.find(0, true, .5)).toBe(.6); expect(c.find(0, true, .7)).toBe(null)
    piece(3, 4, true, [3.1]); expect(Array.from(c.wave(0)!.edges)).toEqual([3.1])
    for (let i = 0; i < 30; i++) piece(4 + i, 5 + i, false, Array.from({ length: 10_000 }, (_, k) => 4 + i + (k + .5) / 10_000)); const w = c.wave(0)!; expect(w.edges.length).toBeLessThan(240_001); expect(w.from).toBeGreaterThan(5); expect(cut(w, 20.00001, 20.0002)).toMatchObject({ start: false, edges: [20.00005, 20.00015000000000] })
  })
  it('knows when nothing holds a wire', () => { const w = createWorld(circuit({ uno: 'uno' }, []), null); w.recordWith({ on: true, points: ['uno:7', 'uno:5V', null] }); w.run(HZ / 10); expect(w.frame().logic!.loose).toEqual([true, false, false]) })
  it('costs nothing when nobody looks', () => { const w = createWorld(circuit({ uno: 'uno' }, []), null); w.recordWith({ on: false, points: ['uno:7'] }); w.run(HZ / 10); expect(w.frame().logic).toBeUndefined() })
})
