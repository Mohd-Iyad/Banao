// The shift register 74HC595 and the SD card, each worked by real compiled sketches
import { beforeAll, describe, expect, test } from 'vitest'
import type { BoardType } from '../../src/compiler/boards'
import { nodeCompile } from '../../tools/precompile'
import { after, circuit, createWorld, run, volts } from './kit'

const compile = async (code: string, board: BoardType = 'uno') => { const r = await nodeCompile(code, board); if (!r.ok) throw Error(JSON.stringify(r.problems)); return r.program }
beforeAll(async () => { await compile('void setup() {}\nvoid loop() {}\n') }, 60_000)
const OUT = ['QA', 'QB', 'QC', 'QD', 'QE', 'QF', 'QG', 'QH']

describe('shift register', () => {
  const POWER = ['b:5V - s:VCC', 'b:GND.1 - s:GND', 's:OE - s:GND', 's:SRCLR - s:VCC'], BUS = ['b:11 - s:SER', 'b:13 - s:SRCLK', 'b:10 - s:RCLK']
  const lights = (ohms: number, chip = 's') => ({ parts: Object.fromEntries(OUT.flatMap((q, i): [string, string | [string, Record<string, number>]][] => [[`${chip}r${i}`, ['resistor', { ohms }]], [`${chip}l${i}`, 'led']])), wires: OUT.flatMap((q, i) => [`${chip}:${q} - ${chip}r${i}:1`, `${chip}r${i}:2 - ${chip}l${i}:A`, `${chip}l${i}:K - ${chip}:GND`]) })
  const OUTS = 'const int DATA = 11, CLOCK = 13, LATCH = 10;\nvoid show(byte v) { digitalWrite(LATCH, LOW); shiftOut(DATA, CLOCK, MSBFIRST, v); digitalWrite(LATCH, HIGH); }\n', PINS = 'pinMode(DATA, OUTPUT); pinMode(CLOCK, OUTPUT); pinMode(LATCH, OUTPUT); '
  const byte = (w: ReturnType<typeof createWorld>, f = w.frame(), chip = 's') => OUT.reduce((n, q, i) => n | (volts(w, f, `${chip}:${q}`) > 2.5 ? 1 << i : 0), 0)
  /** What the outputs show at this moment */
  const now = (w: ReturnType<typeof createWorld>) => { w.frame(); return byte(w, run(w, 0.002).frame()) }
  const world = async (code: string, wires = [...POWER, ...BUS], ohms = 470) => { const l = lights(ohms); return createWorld(circuit({ b: 'uno', s: 'hc595', ...l.parts }, [...wires, ...l.wires]), await compile(code)) }

  test('shiftOut sets each of the 8 outputs, and 8 LEDs with 470 ohms are no problem', async () => {
    const w = await world(`${OUTS}void setup() { ${PINS}}\nvoid loop() { for (int i = 0; i < 8; i++) { show(1 << i); delay(20); } show(0xFF); delay(100); }\n`), seen: number[] = []
    for (let t = 0; t < 8; t++) { run(w, t ? 0.018 : 0.008); seen.push(now(w)) }
    expect(seen).toEqual([1, 2, 4, 8, 16, 32, 64, 128])
    const f = after(w, 0.06, 0.03); expect(byte(w, f)).toBe(255); for (let i = 0; i < 8; i++) expect(f.parts[`sl${i}`].bright).toBeGreaterThan(0.2); expect(f.faults).toEqual([])
  }, 30_000)
  test('SPI sends the same byte, in both orders', async () => {
    const code = (o: string, m = 0) => `#include <SPI.h>\nvoid setup() { pinMode(10, OUTPUT); SPI.begin(); SPI.beginTransaction(SPISettings(1000000, ${o}, SPI_MODE${m})); digitalWrite(10, LOW); SPI.transfer(0xB2); digitalWrite(10, HIGH); SPI.endTransaction(); }\nvoid loop() {}\n`
    const a = await world(code('MSBFIRST')); expect(byte(a, after(a, 0.1))).toBe(0xb2)
    const b = await world(code('LSBFIRST')); expect(byte(b, after(b, 0.1))).toBe(0x4d)
  }, 30_000)
  test('nothing shows before RCLK goes HIGH', async () => {
    const w = await world(`${OUTS}void setup() { ${PINS}show(0x0F); delay(50); shiftOut(DATA, CLOCK, MSBFIRST, 0xF0); /* LATCH is still HIGH */ delay(50); digitalWrite(LATCH, LOW); digitalWrite(LATCH, HIGH); }\nvoid loop() {}\n`)
    run(w, 0.08); expect(now(w)).toBe(0x0f); run(w, 0.05); expect(now(w)).toBe(0xf0)
  }, 30_000)
  test('two chips on the same clock make 16 outputs', async () => {
    const w = createWorld(circuit({ b: 'uno', s: 'hc595', z: 'hc595' }, [...POWER, ...BUS, 's:QHS - z:SER', 'b:13 - z:SRCLK', 'b:10 - z:RCLK', 's:VCC - z:VCC', 's:GND - z:GND', 'z:OE - z:GND', 'z:SRCLR - z:VCC', ...['s', 'z'].flatMap(c => OUT.map((q, i) => `${c}:${q} - b:${['2', '3', '4', '5', '6', '7', '8', '9', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5', '0', '1'][i + (c === 'z' ? 8 : 0)]}`))]),
      await compile('#include <SPI.h>\nvoid setup() { pinMode(10, OUTPUT); SPI.begin(); digitalWrite(10, LOW); SPI.transfer16(0xA53C); digitalWrite(10, HIGH); }\nvoid loop() {}\n'))
    const f = after(w, 0.1); expect(byte(w, f, 'z').toString(16)).toBe('a5'); expect(byte(w, f, 's').toString(16)).toBe('3c')
  }, 30_000)
  test('OE switches the outputs off, but the chip remembers; SRCLR empties it', async () => {
    const wires = [...POWER.filter(x => !/OE|SRCLR/.test(x)), ...BUS, 'b:7 - s:OE', 'b:6 - s:SRCLR']
    const w = await world(`${OUTS}void setup() { ${PINS}pinMode(7, OUTPUT); pinMode(6, OUTPUT); digitalWrite(6, HIGH); show(0xFF); delay(50); digitalWrite(7, HIGH); delay(50); digitalWrite(7, LOW); delay(50); digitalWrite(6, LOW); delay(20); digitalWrite(LATCH, LOW); digitalWrite(LATCH, HIGH); }\nvoid loop() {}\n`, wires)
    run(w, 0.03); expect(now(w)).toBe(255); run(w, 0.05); w.frame(); expect(run(w, 0.005).frame().parts.sl3.bright).toBeLessThan(0.05); run(w, 0.045); expect(now(w)).toBe(255); run(w, 0.012); expect(now(w)).toBe(255); run(w, 0.05); expect(now(w)).toBe(0)
  }, 30_000)
  test.each(['esp32', 'esp8266'] as const)('%s with 3.3 V', async board => {
    const [d, c, l] = board === 'esp32' ? ['23', '18', '5'] : ['D7', 'D5', 'D8']
    const w = createWorld(circuit({ b: board, s: 'hc595', r: ['resistor', { ohms: 220 }], led: 'led' }, ['b:3V3 - s:VCC', 'b:GND.1 - s:GND', 's:OE - s:GND', 's:SRCLR - s:VCC', `b:${d} - s:SER`, `b:${c} - s:SRCLK`, `b:${l} - s:RCLK`, 's:QC - r:1', 'r:2 - led:A', 'led:K - s:GND']), await compile(`void setup() { pinMode(${d}, OUTPUT); pinMode(${c}, OUTPUT); pinMode(${l}, OUTPUT); shiftOut(${d}, ${c}, MSBFIRST, 4); digitalWrite(${l}, HIGH); }\nvoid loop() {}\n`, board)), f = after(w, 0.8)
    expect(f.parts.led.bright).toBeGreaterThan(0.2); expect(f.faults).toEqual([])
  }, 30_000)
  test('faults: no power, a loose OE, 8 LEDs with small resistors, and an LED without one', async () => {
    const all = `${OUTS}void setup() { ${PINS}show(0xFF); }\nvoid loop() {}\n`, told = (f: { faults: { symptom: string; explain: string }[] }) => f.faults.map(x => `${x.symptom} ${x.explain}`).join('\n')
    expect(told(after(await world(all, [...POWER.slice(1, 3), 's:SRCLR - b:7', ...BUS]), 0.5))).toContain('Connect VCC to 5V')
    expect(told(after(await world(all, [...POWER.filter(x => !x.includes('OE')), ...BUS]), 0.5))).toContain('OE')
    const many = after(await world(all, undefined, 150), 3); expect(told(many)).toContain('works too hard'); expect(many.parts.s.broken).toBe(false)
    const w = createWorld(circuit({ b: 'uno', s: 'hc595', l: 'led' }, [...POWER, ...BUS, 's:QA - l:A', 'l:K - s:GND']), await compile(all)); expect(told(after(w, 0.5))).toContain('Too much electricity goes through QA')
    const short = createWorld(circuit({ b: 'uno', s: 'hc595' }, [...POWER, ...BUS, 's:QA - s:GND']), await compile(all)); expect(after(short, 6).parts.s.broken).toBe(true)
  }, 40_000)
})

describe('SD card', () => {
  const PIN: Record<string, string[]> = { uno: ['12', '11', '13', '10', '5V'], esp32: ['19', '23', '18', '5', 'VIN'], esp8266: ['D6', 'D7', 'D5', 'D8', 'VIN'] }
  const wires = (b: string) => ['MISO', 'MOSI', 'SCK', 'CS', 'VCC'].map((p, i) => `b:${PIN[b][i]} - s:${p}`).concat('b:GND.1 - s:GND')
  const sketch = (cs: string, body: string) => `#include <SPI.h>\n#include <SD.h>\n\nFile myFile;\n\nvoid setup() {\n  Serial.begin(115200);\n  if (!SD.begin(${cs})) {\n    Serial.println("initialization failed!");\n    while (1);\n  }\n${body}\n}\n\nvoid loop() {}\n`
  const world = async (board: string, body: string, w = wires(board)) => createWorld(circuit({ b: board, s: 'sdcard' }, w), await compile(sketch(PIN[board][3], body), board as BoardType))
  const lines = (list: unknown) => (String(list).match(/.{17}/gs) ?? []).map(x => x.trimEnd())

  test('the usual example: write a line, close, open again and read it', async () => {
    const w = await world('uno', '  myFile = SD.open("test.txt", FILE_WRITE);\n  if (myFile) {\n    myFile.println("testing 1, 2, 3.");\n    myFile.close();\n  }\n  myFile = SD.open("test.txt");\n  while (myFile.available()) {\n    Serial.write(myFile.read());\n  }\n  myFile.close();'), f = run(w, 0.5).frame()
    expect(f.serial).toBe('testing 1, 2, 3.\r\n'); expect(f.faults).toEqual([]); expect(lines(f.parts.s.list)).toEqual(['TEST.TXT       18', '', '', '', 'testing 1, 2, 3.', '', ''])
  }, 30_000)
  test.each(['esp32', 'esp8266'])('%s does the same, and adds to the end', async board => {
    const more = board === 'esp32' ? 'FILE_APPEND' : 'FILE_WRITE'
    const w = await world(board, `  myFile = SD.open("/data-of-today.csv", FILE_WRITE);\n  myFile.println("a,b");\n  myFile.close();\n  for (int i = 1; i < 3; i++) {\n    myFile = SD.open("/data-of-today.csv", ${more});\n    myFile.print(i);\n    myFile.print(",");\n    myFile.println(i * 1.5);\n    myFile.close();\n  }\n  myFile = SD.open("/data-of-today.csv");\n  Serial.println(myFile.size());\n  while (myFile.available()) {\n    Serial.write(myFile.read());\n  }\n  myFile.close();`), f = run(w, 1.5).frame()
    expect(f.serial).toContain('21\r\na,b\r\n1,1.50\r\n2,3.00\r\n'); expect(f.faults).toEqual([])
  }, 40_000)
  test('exists, remove, folders, seek, peek and a list of all files', async () => {
    const f = run(await world('uno', '  Serial.print(SD.exists("a.txt"));\n  myFile = SD.open("a.txt", FILE_WRITE); myFile.print("0123456789"); myFile.close();\n  Serial.print(SD.exists("A.TXT"));\n  SD.mkdir("logs"); myFile = SD.open("logs/b.txt", FILE_WRITE); myFile.print(12.5); myFile.close();\n  myFile = SD.open("a.txt"); myFile.seek(4); Serial.print((char)myFile.peek()); Serial.print((char)myFile.read()); Serial.print(myFile.position()); Serial.print(myFile.readStringUntil(\'8\')); myFile.close();\n  Serial.println();\n  File root = SD.open("/"); while (true) { File e = root.openNextFile(); if (!e) break; Serial.print(e.name()); Serial.print(e.isDirectory() ? "/" : " "); Serial.println(e.size()); e.close(); } root.close();\n  Serial.print(SD.remove("a.txt")); Serial.print(SD.exists("a.txt")); Serial.print(SD.rmdir("logs")); Serial.print(SD.open("none.txt") ? 1 : 0);'), 0.6).frame()
    expect(f.serial).toBe('01445567\r\nA.TXT 10\r\nLOGS/0\r\n1000')
  }, 30_000)
  test('a log that grows, and more files than the paper has lines', async () => {
    const f = run(await world('uno', '  for (int i = 0; i < 40; i++) { File f = SD.open("log.txt", FILE_WRITE); f.println(i); f.close(); }\n  for (int i = 0; i < 5; i++) { File f = SD.open(String("F") + i + ".TXT", FILE_WRITE); f.close(); }\n  myFile = SD.open("log.txt"); long sum = 0; while (myFile.available()) sum += myFile.parseInt(); Serial.print(sum);'), 1.5).frame()
    expect(f.serial).toBe('780'); expect(lines(f.parts.s.list)).toEqual(['LOG.TXT       150', 'F0.TXT          0', 'F1.TXT          0', 'and 3 more', '37', '38', '39'])
  }, 30_000)
  test('no card, a missing wire, 3.3 V and a wrong pin number all fail in a way that can be found', async () => {
    const body = '  Serial.println("ok");', out = await world('uno', body); out.control('s', 'card', false); expect(run(out, 0.3).frame().serial).toContain('failed')
    const { serial, faults } = run(await world('uno', body, wires('uno').filter(x => !x.includes('MISO'))), 0.5).frame(); expect(serial).toContain('failed'); expect(faults.map(x => x.explain).join()).toContain('MISO')
    const weak = run(await world('uno', body, wires('uno').map(x => x.replace('b:5V', 'b:3V3'))), 0.5).frame(); expect(weak.serial).toContain('failed'); expect(weak.faults.map(x => x.explain).join()).toContain('at least 4.5 V')
    expect(run(await world('uno', body, wires('uno').map(x => x.replace('b:10', 'b:4'))), 0.3).frame().serial).toContain('failed')
  }, 40_000)
  test('a forgotten close and a long name are told', async () => {
    const f = run(await world('uno', '  myFile = SD.open("a.txt", FILE_WRITE); myFile.print("lost"); Serial.print(SD.open("temperature.txt", FILE_WRITE) ? 1 : 0);'), 6).frame()
    expect(f.serial).toBe('0'); expect(lines(f.parts.s.list)[0]).toBe('A.TXT           0'); expect(f.faults.map(x => x.explain).join()).toContain('temperature.txt is too long')
    const g = run(await world('uno', '  myFile = SD.open("a.txt", FILE_WRITE); myFile.print("lost");'), 6).frame(); expect(g.faults.map(x => x.explain).join()).toContain('file.close()')
  }, 30_000)
  test('it shares the wires with a shift register, each with its own select pin', async () => {
    const w = createWorld(circuit({ b: 'uno', s: 'sdcard', c: 'hc595' }, [...wires('uno'), 'b:5V - c:VCC', 'b:GND.1 - c:GND', 'c:OE - c:GND', 'c:SRCLR - c:VCC', 'b:11 - c:SER', 'b:13 - c:SRCLK', 'b:9 - c:RCLK', 'c:QB - b:2']), await compile(sketch('10', '  pinMode(9, OUTPUT); myFile = SD.open("a.txt", FILE_WRITE); myFile.print("x"); myFile.close(); digitalWrite(9, LOW); SPI.transfer(2); digitalWrite(9, HIGH); myFile = SD.open("a.txt"); Serial.print((char)myFile.read()); Serial.print(digitalRead(2));')))
    expect(run(w, 0.4).frame().serial).toBe('x1')
  }, 30_000)
})
