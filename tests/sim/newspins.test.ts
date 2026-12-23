// The pins with which the clock, the tilt sensor and the card reader call the board: SQW, INT and IRQ, with real programs on the boards
import { beforeAll, describe, expect, test } from 'vitest'
import type { BoardType } from '../../src/compiler/boards'
import { nodeCompile } from '../../tools/precompile'
import { after, circuit, createWorld, run, volts } from './kit'

const compile = async (code: string, board: BoardType = 'uno') => { const r = await nodeCompile(code, board); if (!r.ok) throw Error(JSON.stringify(r.problems)); return r.program }
beforeAll(async () => { await compile('void setup() {}\nvoid loop() {}\n') }, 60_000)
const BOARDS = ['uno', 'nano', 'mega', 'esp32', 'esp8266'] as const, avr = (b: string) => !b.startsWith('esp')
const CALL: Record<string, string> = { uno: '2', nano: '3', mega: '18', esp32: '27', esp8266: 'D5' }, PIN = CALL, I2C: Record<string, [string, string]> = { mega: ['20', '21'], esp32: ['21', '22'], esp8266: ['D2', 'D1'] }
const bus = (b: string) => { const [SDA, SCL] = I2C[b] ?? ['A4', 'A5']; return { VCC: avr(b) ? '5V' : '3V3', GND: 'GND.1', SDA, SCL } }
const START = Date.UTC(2026, 0, 31, 10, 29, 55)
const make = async (board: string, type: string, wires: Record<string, string>, code: string) => createWorld(circuit({ b: board, s: type }, Object.entries(wires).map(([a, b]) => `b:${b} - s:${a}`)), await compile(code, board as BoardType), { clock: START })
/** A program that counts the calls on its pin */
const calls = (b: string, head: string, setup: string, loop: string, edge = 'FALLING', mode = 'INPUT', PIN = CALL) => `${head}
volatile unsigned long n = 0;
${avr(b) ? '' : 'IRAM_ATTR '}void woken() { n++; }
void setup() { Serial.begin(115200); pinMode(${PIN[b]}, ${mode}); ${setup} attachInterrupt(digitalPinToInterrupt(${PIN[b]}), woken, ${edge}); }
void loop() { ${loop} }
`

describe('SQW of the clock', () => {
  const clock = (b: string, setup: string, loop: string) => make(b, 'rtc', { ...bus(b), SQW: PIN[b] }, calls(b, '#include <RTClib.h>\nRTC_DS3231 rtc;', `rtc.begin(); ${setup}`, loop))
  const quiet = 'rtc.disable32K(); rtc.clearAlarm(1); rtc.clearAlarm(2); rtc.writeSqwPinMode(DS3231_OFF);'
  test.each(BOARDS)('%s is woken by alarm 1, and the wire stays LOW until the alarm is cleared', async b => {
    const w = await clock(b, `${quiet} Serial.print(rtc.isEnabled32K()); rtc.disableAlarm(2); Serial.println(rtc.setAlarm1(rtc.now() + TimeSpan(2), DS3231_A1_Second));`, `if (n) { n = 0; delay(100); Serial.print(rtc.alarmFired(1)); Serial.print(digitalRead(${PIN[b]})); rtc.clearAlarm(1); Serial.print(rtc.alarmFired(1)); Serial.print(digitalRead(${PIN[b]})); Serial.println(rtc.now().second()); }`)
    run(w, 1.98); let f = w.frame(); expect(f.serial).toBe('01\r\n'); expect(volts(w, f, 's:SQW')).toBeGreaterThan(3)
    f = after(w, 0.07, 0.05); expect(volts(w, f, 's:SQW')).toBeLessThan(0.2); expect(f.serial).toBe('')
    f = after(w, 0.5, 0.5); expect(f.serial).toBe('100157\r\n'); expect(f.faults).toEqual([]); expect(after(w, 3, 3).serial).toBe('')
  })
  test('alarm 2 goes off when a minute starts, and alarm 1 on a day of the week', async () => {
    const say = 'if (n) { n = 0; Serial.print(rtc.alarmFired(1)); Serial.print(rtc.alarmFired(2)); Serial.print(" "); DateTime t = rtc.now(); Serial.print(t.minute()); Serial.print(" "); rtc.clearAlarm(1); rtc.clearAlarm(2); }'
    expect(after(await clock('uno', `${quiet} rtc.setAlarm2(DateTime(2026, 1, 31, 10, 30, 0), DS3231_A2_Hour);`, say), 7, 7).serial).toBe('01 30 ')
    expect(after(await clock('uno', `${quiet} rtc.setAlarm2(DateTime(2026, 1, 31, 10, 31, 0), DS3231_A2_Minute);`, say), 7, 7).serial).toBe('')
    expect(after(await clock('uno', `${quiet} rtc.setAlarm1(DateTime(2026, 1, 31, 10, 30, 1), DS3231_A1_Day);`, say), 8, 8).serial).toBe('10 30 ')
    expect(after(await clock('uno', `${quiet} rtc.setAlarm1(DateTime(2026, 1, 30, 10, 30, 1), DS3231_A1_Day);`, say), 8, 8).serial).toBe('')
    expect(after(await clock('uno', `${quiet} rtc.adjust(DateTime(2027, 2, 28, 23, 59, 58)); rtc.setAlarm1(DateTime(2027, 3, 1, 0, 0, 0), DS3231_A1_Date);`, say), 4, 4).serial).toBe('10 0 ')
  })
  test('an alarm that may not use the pin is still remembered', async () => {
    const w = await clock('uno', `${quiet} rtc.setAlarm1(rtc.now(), DS3231_A1_PerSecond); rtc.disableAlarm(1);`, 'delay(1500); Serial.print(rtc.alarmFired(1)); Serial.print(n); while (true);'); expect(after(w, 2, 2).serial).toBe('10')
  })
  test('one tick a second, that falls when the second starts', async () => {
    const w = await clock('uno', 'rtc.writeSqwPinMode(DS3231_SquareWave1Hz); Serial.print(rtc.readSqwPinMode() == DS3231_SquareWave1Hz); Serial.print(rtc.setAlarm1(rtc.now(), DS3231_A1_Second)); Serial.print(" ");', 'static unsigned long was = 0; if (n != was) { was = n; Serial.print(n); Serial.print(":"); Serial.print(rtc.now().second()); Serial.print(" "); }')
    run(w, 5.3); let f = w.frame(); expect(f.serial).toBe('10 1:56 2:57 3:58 4:59 5:0 '); f = after(w, 0.1); expect(volts(w, f, 's:SQW')).toBeLessThan(0.2); f = after(w, 0.4); expect(volts(w, f, 's:SQW')).toBeGreaterThan(4.9)
  })
  test.each([['1kHz', 1024], ['4kHz', 4096], ['8kHz', 8192]] as const)('%s counts %d', async (name, hz) => {
    const w = await clock('uno', `rtc.writeSqwPinMode(DS3231_SquareWave${name});`, 'delay(100); noInterrupts(); n = 0; interrupts(); delay(500); noInterrupts(); unsigned long all = n; interrupts(); Serial.print(all); while (true);'), f = after(w, 0.9, 0.9)
    expect(Math.abs(Number(f.serial) - hz / 2)).toBeLessThan(hz / 200); expect(f.faults).toEqual([])
  })
  test('switched off, it is still', async () => { expect(after(await clock('uno', 'rtc.writeSqwPinMode(DS3231_SquareWave1kHz); delay(20); rtc.writeSqwPinMode(DS3231_OFF);', 'delay(200); Serial.print(n); while (true);'), 0.5, 0.5).serial).toBe('0') })
})

describe('INT of the tilt sensor', () => {
  const wires = (b: string) => ({ ...bus(b), INT: PIN[b] })
  test.each(BOARDS)('%s hears that new numbers are ready', async b => {
    const w = await make(b, 'tilt', wires(b), calls(b, '#include <Wire.h>\n#include <MPU6050.h>\nMPU6050 s;\nint16_t x, y, z;', 'Wire.begin(); s.initialize(); s.setDLPFMode(MPU6050_DLPF_BW_42); s.setRate(9); s.setIntDataReadyEnabled(true);', 'delay(1000); Serial.print(n); s.getAcceleration(&x, &y, &z); Serial.print(" "); Serial.print(z); Serial.print(" "); while (true) delay(10);', 'RISING'))
    const f = after(w, 1.4, 1.4), [n, z] = f.serial.split(' ').map(Number); expect(n).toBeGreaterThanOrEqual(99); expect(n).toBeLessThanOrEqual(101); expect(z).toBe(16384); expect(f.faults).toEqual([])
  })
  test('with a latch it waits until somebody asks for the news', async () => {
    const w = await make('uno', 'tilt', wires('uno'), calls('uno', '#include <Wire.h>\n#include <MPU6050.h>\nMPU6050 s;', 'Wire.begin(); s.initialize(); s.setRate(79); s.setInterruptMode(1); s.setInterruptLatch(1); s.setIntEnabled(1);', 'delay(200); Serial.print(n); Serial.print(digitalRead(2)); Serial.print(s.getIntStatus()); delayMicroseconds(200); Serial.print(digitalRead(2)); delay(200); Serial.print(n); while (true);'))
    expect(after(w, 0.6, 0.6).serial).toBe('10112')
  })
  test('without a wire the program can ask too', async () => {
    const w = await make('uno', 'tilt', bus('uno'), '#include <Wire.h>\n#include <MPU6050.h>\nMPU6050 s;\nvoid setup() { Serial.begin(115200); Wire.begin(); s.initialize(); s.setDLPFMode(3); s.setRate(99); delay(150); Serial.print(s.getIntDataReadyStatus()); Serial.print(s.getIntDataReadyStatus()); delay(150); Serial.print(s.getIntDataReadyStatus()); }\nvoid loop() {}\n'); expect(after(w, 0.5, 0.5).serial).toBe('101')
  })
  test('it wakes the board when it moves, and lying still at another angle is no motion', async () => {
    const w = await make('uno', 'tilt', wires('uno'), calls('uno', '#include <Adafruit_MPU6050.h>\n#include <Adafruit_Sensor.h>\n#include <Wire.h>\nAdafruit_MPU6050 mpu;', 'mpu.begin(); mpu.setHighPassFilter(MPU6050_HIGHPASS_0_63_HZ); mpu.setMotionDetectionThreshold(1); mpu.setMotionDetectionDuration(20); mpu.setInterruptPinLatch(true); mpu.setInterruptPinPolarity(true); mpu.setMotionInterrupt(true); mpu.setAccelerometerRange(MPU6050_RANGE_8_G);', 'if (n) { n = 0; if (mpu.getMotionInterruptStatus()) Serial.print("moved "); }'))
    run(w, 1); expect(w.frame().serial).toBe(''); w.control('s', 'side', 20); run(w, 0.5); expect(w.frame().serial).toMatch(/^moved /); run(w, 3); w.frame(); expect(after(w, 1, 1).serial).toBe('')
  })
})

describe('IRQ of the card reader', () => {
  const PIN: Record<string, string> = { uno: '2', nano: '3', mega: '18', esp32: '27', esp8266: 'D2' }
  const PINS: Record<string, string[]> = { uno: ['10', '13', '11', '12', '9'], nano: ['10', '13', '11', '12', '9'], mega: ['53', '52', '51', '50', '9'], esp32: ['5', '18', '23', '19', '4'], esp8266: ['D8', 'D5', 'D7', 'D6', 'D3'] }
  const wires = (b: string) => { const [SDA, SCK, MOSI, MISO, RST] = PINS[b]; return { '3V3': '3V3', GND: 'GND.1', SDA, SCK, MOSI, MISO, RST, IRQ: PIN[b] } }
  const reader = (b: string, setup: string) => calls(b, `#include <SPI.h>\n#include <MFRC522.h>\nMFRC522 rfid(${PINS[b][0]}, ${PINS[b][4]});
void look() { rfid.PCD_WriteRegister(rfid.FIFODataReg, rfid.PICC_CMD_REQA); rfid.PCD_WriteRegister(rfid.CommandReg, rfid.PCD_Transceive); rfid.PCD_WriteRegister(rfid.BitFramingReg, 0x87); }`,
  `SPI.begin(); rfid.PCD_Init(); ${setup}`, `if (n) { Serial.print(digitalRead(${PIN[b]})); if (rfid.PICC_ReadCardSerial()) for (byte i = 0; i < rfid.uid.size; i++) { Serial.print(" "); Serial.print(rfid.uid.uidByte[i], HEX); } rfid.PCD_WriteRegister(rfid.ComIrqReg, 0x7F); Serial.print(digitalRead(${PIN[b]})); rfid.PICC_HaltA(); Serial.println(); n = 0; } look(); delay(100);`, 'FALLING', 'INPUT_PULLUP', PIN)
  test.each(BOARDS)('%s hears that a card answers, once for each card', async b => {
    const w = await make(b, 'rfid', wires(b), reader(b, 'rfid.PCD_WriteRegister(rfid.ComIEnReg, 0xA0);')), hold = (id: string) => { w.control('s', id, true); run(w, 0.5); const s = w.frame().serial; w.control('s', id, false); run(w, 0.2); return s }
    run(w, 0.5); const f = w.frame(); expect(f.serial).toBe(''); expect(f.faults).toEqual([]); expect(hold('card')).toBe('0 B3 4F 21 9A1\r\n'); expect(hold('tag')).toBe('0 5A C7 8 361\r\n'); expect(w.frame().serial).toBe('')
  })
  test('it is silent when the program did not ask for news', async () => { const w = await make('uno', 'rfid', wires('uno'), reader('uno', '')); run(w, 0.2); w.control('s', 'card', true); expect(after(w, 0.5, 0.5).serial).toBe('') })
  test('turned round and strong, it goes HIGH, and the sum of the reader can call too', async () => {
    const w = await make('uno', 'rfid', wires('uno'), '#include <SPI.h>\n#include <MFRC522.h>\nMFRC522 r(10, 9);\nvoid setup() { Serial.begin(115200); SPI.begin(); r.PCD_Init(); r.PCD_WriteRegister(r.ComIEnReg, 0); r.PCD_WriteRegister(r.DivIEnReg, 0x84); Serial.print(digitalRead(2)); r.PCD_WriteRegister(r.FIFODataReg, 1); r.PCD_WriteRegister(r.CommandReg, r.PCD_CalcCRC); Serial.print(digitalRead(2)); Serial.print(r.PCD_ReadRegister(r.Status1Reg) >> 4 & 1); r.PCD_WriteRegister(r.DivIrqReg, 4); Serial.print(digitalRead(2)); }\nvoid loop() {}\n')
    expect(after(w, 0.3, 0.3).serial).toBe('0110')
  })
})
