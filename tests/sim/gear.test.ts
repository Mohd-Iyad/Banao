// Joystick, four digits, clock, card reader and tilt sensor, and FastLED and AccelStepper, each on all boards that fit
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest'
import type { BoardType } from '../../src/compiler/boards'
import { crc } from '../../src/parts/models/rfid'
import { nodeCompile } from '../../tools/precompile'
import { after, circuit, createWorld, kinds, run } from './kit'

const compile = async (code: string, board: BoardType = 'uno') => { const r = await nodeCompile(code, board); if (!r.ok) throw Error(JSON.stringify(r.problems)); return r.program }
beforeAll(async () => { await compile('void setup() {}\nvoid loop() {}\n'); vi.useFakeTimers({ toFake: ['Date'], now: new Date(2025, 1, 28, 23, 59, 57) }) }, 60_000)
afterAll(() => { vi.useRealTimers() })
const BOARDS = ['uno', 'esp32', 'esp8266'], GOOD: Record<string, string> = { uno: '5V', esp32: '3V3', esp8266: '3V3' }, I2C: Record<string, [string, string]> = { uno: ['A4', 'A5'], esp32: ['21', '22'], esp8266: ['D2', 'D1'] }
const make = async (board: string, type: string, wires: Record<string, string>, code: string) => createWorld(circuit({ b: board, s: type }, Object.entries(wires).map(([a, b]) => `b:${b} - s:${a}`)), await compile(code, board as BoardType))
const bus = (b: string) => ({ VCC: GOOD[b], GND: 'GND.1', SDA: I2C[b][0], SCL: I2C[b][1] })

describe('joystick', () => {
  test.each([['uno', 'A0', 'A1', '2', 1023], ['esp32', '34', '35', '4', 4095]] as const)('%s reads both ways and the press', async (board, x, y, sw, top) => {
    const w = await make(board, 'joystick', { GND: 'GND.1', '5V': GOOD[board], VRx: x, VRy: y, SW: sw }, `void setup() { Serial.begin(115200); pinMode(${sw}, INPUT_PULLUP); }\nvoid loop() { Serial.print(analogRead(${x})); Serial.print(" "); Serial.print(analogRead(${y})); Serial.print(" "); Serial.println(digitalRead(${sw})); delay(20); }\n`)
    const now = () => { run(w, 0.1); w.frame(); return after(w, 0.1).serial.trim().split('\r\n').at(-1)!.split(' ').map(Number) }, near = (v: number, share: number) => expect(Math.abs(v / top - share)).toBeLessThan(0.02)
    let v = now(); near(v[0], .5); near(v[1], .5); expect(v[2]).toBe(1)
    w.control('s', 'x', 1); w.control('s', 'y', 0); w.control('s', 'down', true); v = now(); near(v[0], 1); near(v[1], 0); expect(v[2]).toBe(0); expect(w.frame().faults).toEqual([])
  })
})

describe('display with four digits', () => {
  const pins: Record<string, [string, string]> = { uno: ['2', '3'], esp32: ['18', '19'], esp8266: ['D5', 'D6'] }, wires = (b: string) => ({ VCC: GOOD[b], GND: 'GND.1', CLK: pins[b][0], DIO: pins[b][1] })
  const code = (b: string, what: string) => `#include <TM1637Display.h>\nTM1637Display d(${pins[b].join()});\nvoid setup() { d.setBrightness(5); ${what} }\nvoid loop() {}\n`
  test.each(BOARDS)('%s shows numbers', async b => {
    const f = after(await make(b, 'fourdigit', wires(b), code(b, 'd.showNumberDec(1207);')), 0.2); expect(f.parts.s.segs).toBe('065b3f07'); expect(f.parts.s.bright).toBeCloseTo(12 / 16); expect(f.faults).toEqual([])
  })
  test.each([['d.showNumberDec(42);', '0000665b'], ['d.showNumberDec(-5);', '0000406d'], ['d.showNumberDec(7, true);', '3f3f3f07'], ['d.showNumberDecEx(1234, 0b01000000, true);', '06db4f66'], ['d.showNumberDec(1207); d.showNumberDec(9, false, 1, 3);', '065b3f6f'], ['d.showNumberHexEx(0xBEEF);', '7c797971'], ['d.showNumberDec(8888); d.clear();', '00000000']])('%s', async (what, segs) => {
    expect(after(await make('uno', 'fourdigit', wires('uno'), code('uno', what)), 0.3).parts.s.segs).toBe(segs)
  })
  test('without setBrightness it stays dark, as a real one', async () => { expect(after(await make('uno', 'fourdigit', wires('uno'), code('uno', 'd.showNumberDec(1207);').replace('d.setBrightness(5);', '')), 0.2).parts.s.segs).toBe('00000000') })
})

describe('clock', () => {
  const code = (kind: string, more = '') => `#include <RTClib.h>\n${kind} rtc;\nvoid setup() { Serial.begin(115200); if (!rtc.begin()) Serial.print("none"); ${more} DateTime t = rtc.now(); char f[] = "DDD DD MMM YYYY hh:mm:ss"; Serial.print(t.toString(f)); }\nvoid loop() {}\n`
  test.each(BOARDS)('%s starts with the time of the computer', async b => { const f = after(await make(b, 'rtc', bus(b), code('RTC_DS3231')), 0.3, 0.3); expect(f.serial).toBe('Fri 28 Feb 2025 23:59:57'); expect(f.faults).toEqual([]) })
  test('time goes on into the next month', async () => { expect(after(await make('uno', 'rtc', bus('uno'), code('RTC_DS1307', 'delay(4100);')), 4.4, 4.4).serial).toBe('Sat 01 Mar 2025 00:00:01') })
  test('it can be set, and counts with dates', async () => {
    const t = 'rtc.adjust(DateTime(2024, 2, 28, 13, 5, 9)); Serial.print(rtc.lostPower()); DateTime n = rtc.now(), k = n + TimeSpan(2, 11, 0, 0); Serial.print(k.timestamp()); Serial.print(" "); Serial.print((k - n).days()); Serial.print(" "); Serial.print(n.unixtime()); Serial.print(" "); Serial.print(n.dayOfTheWeek()); Serial.print(" "); char h[] = "hh:mm AP"; Serial.print(n.toString(h)); Serial.print(" "); Serial.print(rtc.getTemperature()); Serial.print(" ");'
    expect(after(await make('uno', 'rtc', bus('uno'), code('RTC_DS3231', t)), 0.3, 0.3).serial).toBe('02024-03-02T00:05:09 2 1709125509 3 01:05 PM 25.00 Wed 28 Feb 2024 13:05:09')
  })
  test('the day on which the code was made can be put into it', async () => {
    const f = after(await make('uno', 'rtc', bus('uno'), code('RTC_DS3231', 'DateTime made(F(__DATE__), F(__TIME__)); rtc.adjust(made); if (!made.isValid() || made.year() < 2024) Serial.print("bad ");')), 0.3, 0.3); expect(f.serial).toMatch(/^\w{3} \d\d \w{3} 20\d\d \d\d:\d\d:\d\d$/)
  })
  test('12 hours on the clock, read without a library', async () => {
    const raw = '#include <Wire.h>\nvoid setup() { Serial.begin(115200); Wire.begin(); Wire.beginTransmission(0x68); Wire.write(2); Wire.write(0x71); Wire.endTransmission(); Wire.beginTransmission(0x68); Wire.write(1); Wire.endTransmission(); Wire.requestFrom(0x68, 2); int m = Wire.read(); int h = Wire.read(); Serial.print(h, HEX); Serial.print(m, HEX); }\nvoid loop() {}\n'
    expect(after(await make('uno', 'rtc', bus('uno'), raw), 0.2, 0.2).serial).toBe('7159')
  })
})

describe('card reader', () => {
  const pins: Record<string, string[]> = { uno: ['10', '13', '11', '12', '9'], esp32: ['5', '18', '23', '19', '4'], esp8266: ['D8', 'D5', 'D7', 'D6', 'D3'] }
  const wires = (b: string) => ({ '3V3': '3V3', GND: 'GND.1', SDA: pins[b][0], SCK: pins[b][1], MOSI: pins[b][2], MISO: pins[b][3], RST: pins[b][4] })
  const code = (b: string, then = 'rfid.PICC_HaltA(); rfid.PCD_StopCrypto1();') => `#include <SPI.h>\n#include <MFRC522.h>\nMFRC522 rfid(${pins[b][0]}, ${pins[b][4]});\nvoid setup() { Serial.begin(115200); SPI.begin(); rfid.PCD_Init(); rfid.PCD_DumpVersionToSerial(); }\nvoid loop() {\n  if (!rfid.PICC_IsNewCardPresent()) return;\n  if (!rfid.PICC_ReadCardSerial()) return;\n  for (byte i = 0; i < rfid.uid.size; i++) { Serial.print(rfid.uid.uidByte[i] < 0x10 ? " 0" : " "); Serial.print(rfid.uid.uidByte[i], HEX); }\n  ${then}\n}\n`
  test.each(BOARDS)('%s reads each card once', async b => {
    const w = await make(b, 'rfid', wires(b), code(b)), hold = (id: string) => { w.control('s', id, true); run(w, 0.3); const s = w.frame().serial; w.control('s', id, false); run(w, 0.1); return s }
    run(w, 1.5); const f = w.frame(); expect(f.serial).toBe('Firmware Version: 0x92 = v2.0\r\n'); expect(f.faults).toEqual([])
    expect(hold('card')).toBe(' B3 4F 21 9A'); expect(hold('tag')).toBe(' 5A C7 08 36'); expect(hold('card')).toBe(' B3 4F 21 9A')
  })
  test('something can be written on a card, but only with the right key', async () => {
    const then = (key: string) => `MFRC522::MIFARE_Key key; for (byte i = 0; i < 6; i++) key.keyByte[i] = ${key}; byte text[18] = "Banao was here"; byte size = 18; MFRC522::StatusCode s = rfid.PCD_Authenticate(MFRC522::PICC_CMD_MF_AUTH_KEY_A, 4, &key, &(rfid.uid)); Serial.print(" "); Serial.print(rfid.GetStatusCodeName(s)); if (s == MFRC522::STATUS_OK) { s = rfid.MIFARE_Write(4, text, 16); byte back[18]; if (s == MFRC522::STATUS_OK) s = rfid.MIFARE_Read(4, back, &size); if (s == MFRC522::STATUS_OK) Serial.print((char *)back); Serial.print(rfid.MIFARE_Read(9, back, &size) == MFRC522::STATUS_OK ? "open" : "shut"); } rfid.PICC_HaltA(); rfid.PCD_StopCrypto1();`
    const say = async (key: string) => { const w = await make('uno', 'rfid', wires('uno'), code('uno', then(key))); run(w, 0.2); w.frame(); w.control('s', 'card', true); run(w, 0.4); return w.frame().serial }
    expect(await say('0xFF')).toBe(' B3 4F 21 9A Success.Banao was hereshut'); expect(await say('0')).toContain('Timeout')
  })
  test('without its wires the board says so, and 5 volts break it', async () => {
    const { MISO: _, ...deaf } = wires('uno'); expect(after(await make('uno', 'rfid', deaf, code('uno')), 0.3, 0.3).serial).toContain('WARNING')
    const f = after(await make('uno', 'rfid', { ...wires('uno'), '3V3': '5V' }, code('uno')), 1.5); expect(f.parts.s.broken).toBe(true); expect(f.faults.map(x => x.explain).join()).toContain('connect 3V3 to 3V3')
  })
  test('the check sum is the one of ISO 14443', () => { expect(crc([0x50, 0])).toEqual([0x57, 0xcd]); expect(crc([0x30, 4])).toEqual([0x26, 0xee]) })
})

describe('tilt sensor', () => {
  const ada = '#include <Adafruit_MPU6050.h>\n#include <Adafruit_Sensor.h>\n#include <Wire.h>\nAdafruit_MPU6050 mpu;\nvoid setup() { Serial.begin(115200); if (!mpu.begin()) Serial.println("none"); mpu.setAccelerometerRange(MPU6050_RANGE_8_G); mpu.setGyroRange(MPU6050_RANGE_500_DEG); mpu.setFilterBandwidth(MPU6050_BAND_21_HZ); }\nvoid loop() { sensors_event_t a, g, temp; mpu.getEvent(&a, &g, &temp); Serial.print(a.acceleration.x); Serial.print(" "); Serial.print(a.acceleration.y); Serial.print(" "); Serial.print(a.acceleration.z); Serial.print(" "); Serial.print(g.gyro.y); Serial.print(" "); Serial.println(temp.temperature); delay(20); }\n'
  const last = (s: string) => s.trim().split('\r\n').at(-1)!.split(' ').map(Number)
  test.each(BOARDS)('%s feels which way is down, and turning', async b => {
    const w = await make(b, 'tilt', bus(b), ada), f = after(w, 0.5), flat = last(f.serial); expect(f.faults).toEqual([]); expect(flat[0]).toBeCloseTo(0, 1); expect(flat[2]).toBeCloseTo(9.81, 1); expect(flat[4]).toBeCloseTo(25, 0)
    w.control('s', 'side', 30); run(w, 0.05); const turning = last(after(w, 0.05, 0.05).serial); expect(turning[3]).toBeGreaterThan(0.5)
    const still = last(after(w, 1).serial); expect(still[0]).toBeCloseTo(-4.9, 1); expect(still[3]).toBeCloseTo(0, 1); w.control('s', 'front', -90); expect(last(after(w, 1.5).serial)[1]).toBeCloseTo(-8.49, 1)
  })
  const raw = (a: string) => `#include <MPU6050.h>\nMPU6050 s(${a});\nint16_t ax, ay, az, gx, gy, gz;\nvoid setup() { Serial.begin(115200); Wire.begin(); s.initialize(); Serial.print(s.testConnection()); s.getMotion6(&ax, &ay, &az, &gx, &gy, &gz); Serial.print(" "); Serial.print(az); }\nvoid loop() {}\n`
  test('AD0 gives it another address', async () => {
    expect(after(await make('uno', 'tilt', bus('uno'), raw('0x68')), 0.2, 0.2).serial).toBe('1 16384')
    expect(after(await make('uno', 'tilt', { ...bus('uno'), AD0: '5V' }, raw('0x69')), 0.2, 0.2).serial).toBe('1 16384'); expect(after(await make('uno', 'tilt', { ...bus('uno'), AD0: '5V' }, raw('0x68')), 0.2, 0.2).serial).toMatch(/^0/)
  })
  test('it cannot share an address with the clock', async () => {
    const both = (more: string[]) => after(createWorld(circuit({ b: 'uno', s: 'tilt', c: 'rtc' }, ['b:5V - s:VCC', 's:VCC - c:VCC', 'b:GND.1 - s:GND', 's:GND - c:GND', 'b:A4 - s:SDA', 's:SDA - c:SDA', 'b:A5 - s:SCL', 's:SCL - c:SCL', ...more]), null), 0.1)
    expect(kinds(both([]))).toEqual(['pins-swapped']); expect(kinds(both(['c:VCC - s:AD0']))).toEqual([])
  })
})

describe('FastLED', () => {
  const FIVE: Record<string, string> = { uno: '5V', esp32: 'VIN', esp8266: 'VIN' }, pin: Record<string, string> = { uno: '6', esp32: '13', esp8266: 'D2' }
  const code = (b: string, what: string, kind = `WS2812B, ${pin[b]}, GRB`) => `#include <FastLED.h>\n#define NUM_LEDS 8\nCRGB leds[NUM_LEDS];\nvoid setup() { FastLED.addLeds<${kind}>(leds, NUM_LEDS).setCorrection(TypicalLEDStrip); ${what} FastLED.show(); }\nvoid loop() {}\n`
  const seen = async (b: string, what: string, kind?: string) => { const f = after(await make(b, 'neopixel', { DIN: pin[b], GND: 'GND.1', '5V': FIVE[b] }, code(b, what, kind)), 0.2); expect(f.faults).toEqual([]); return String(f.parts.s.rgb).match(/.{6}/g)! }
  test.each(BOARDS)('%s sets colours by name, by number and by hue', async b => {
    const v = await seen(b, 'leds[0] = CRGB::Red; leds[1] = CRGB(1, 2, 3); leds[2] = 0x102030; leds[3] = CHSV(0, 255, 255); leds[4].setRGB(9, 8, 7); leds[5] = CHSV(160, 255, 255); leds[6] = CHSV(96, 0, 255); if (leds[0] == CRGB::Red) leds[7] = CRGB::Blue;')
    expect(v).toEqual(['ff0000', '010203', '102030', 'ff0000', '090807', '0000ff', 'ffffff', '0000ff'])
  })
  test('the short name, brightness and fading', async () => {
    const v = await seen('uno', 'fill_solid(leds, NUM_LEDS, CRGB::White); leds[1].fadeToBlackBy(128); leds[2].nscale8(0); FastLED.setBrightness(127);', 'NEOPIXEL, 6'); expect(v[0]).toBe('7f7f7f'); expect(parseInt(v[1].slice(0, 2), 16)).toBeCloseTo(64, -1); expect(v[2]).toBe('000000')
  })
  test('palettes, rainbows and waves', async () => {
    const v = await seen('uno', 'CRGBPalette16 pal = RainbowColors_p; leds[0] = ColorFromPalette(pal, 0); leds[1] = ColorFromPalette(pal, 96); leds[2] = ColorFromPalette(LavaColors_p, 192); fill_rainbow(leds + 3, 2, 0, 96); leds[5] = CRGB(sin8(0), sin8(64), sin8(192)); leds[6] = blend(CRGB::Black, CRGB::White, 128); leds[7] = HeatColor(255); EVERY_N_MILLISECONDS(20) { leds[7] = CRGB::Black; } int n = beatsin8(60, 10, 20); if (n < 10 || n > 20) leds[0] = 0; random16_set_seed(4); if (random8(5) > 4) leds[0] = 0;')
    expect(v.slice(0, 3)).toEqual(['ff0000', '00ff00', 'ffffff']); expect(v[5]).toBe('80ff01'); expect(v[6]).toBe('808080'); expect(v[7].slice(0, 4)).toBe('ffff')
  })
})

describe('AccelStepper', () => {
  const pins: Record<string, string[]> = { uno: ['8', '9', '10', '11'], esp32: ['19', '18', '5', '17'], esp8266: ['D1', 'D2', 'D5', 'D6'] }, wires = (b: string) => ({ VCC: b === 'uno' ? '5V' : 'VIN', GND: 'GND.1', ...Object.fromEntries(pins[b].map((x, i) => [`IN${i + 1}`, x])) })
  const code = (b: string, kind: string, go: string, loop = 'm.run();') => { const p = pins[b]; return `#include <AccelStepper.h>\nAccelStepper m(${kind}, ${[p[0], p[2], p[1], p[3]].join()});\nvoid setup() { Serial.begin(115200); m.setMaxSpeed(500); m.setAcceleration(1000); ${go} }\nvoid loop() { ${loop} }\n` }
  test.each(BOARDS)('%s glides a quarter turn and stops there', async b => {
    const w = await make(b, 'stepper', wires(b), code(b, 'AccelStepper::FULL4WIRE', 'm.moveTo(512);', 'if (!m.run()) { Serial.print(m.currentPosition()); while (true) delay(10); }')); run(w, 0.1); const slow = Number(w.frame().parts.s.angle); expect(slow).toBeGreaterThan(0); expect(slow).toBeLessThan(3)
    const f = after(w, 2, 2); expect(f.serial).toBe('512'); expect(Number(f.parts.s.angle)).toBeCloseTo(90, 0); expect(f.faults).toEqual([])
  })
  test('half steps, backwards', async () => { const f = after(await make('uno', 'stepper', wires('uno'), code('uno', 'AccelStepper::HALF4WIRE', 'm.move(-1024);')), 3); expect(Number(f.parts.s.angle)).toBeCloseTo(-90, 0); expect(f.faults).toEqual([]) })
  test('a steady speed', async () => { const w = await make('uno', 'stepper', wires('uno'), code('uno', '4', 'm.setSpeed(200);', 'm.runSpeed();')), a = Number(after(w, 0.5).parts.s.angle), b = Number(after(w, 1).parts.s.angle); expect((b - a) / 360 * 2048).toBeCloseTo(200, -1) })
})
