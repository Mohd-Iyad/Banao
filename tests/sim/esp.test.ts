// Whole circuits around an ESP board: a real compiled program, real electricity
import { describe, expect, test } from 'vitest'
import type { EspBoard } from '../../src/compiler/boards'
import { nodeCompile } from '../../tools/precompile'
import { after, circuit, createWorld, kinds, volts } from './kit'

const compile = async (board: EspBoard, setup: string, loop = '', top = '') => { const r = await nodeCompile(`${top}\nvoid setup() {\n  Serial.begin(115200);\n  ${setup}\n}\nvoid loop() {\n  ${loop}\n}\n`, board); if (!r.ok) throw Error(JSON.stringify(r.problems)); return r.program }
const last = (text: string) => Number(text.trim().split(/\s+/).at(-1))
const led = (board: EspBoard, pin: string, ohms = 220) => circuit({ b: board, r: ['resistor', { ohms }], led: ['led', { color: 'red' }] }, [`b:${pin} - r:1`, 'r:2 - led:A', 'led:K - b:GND.1'])

describe.each([['esp32', '4', '34', 4095], ['esp8266', 'D5', 'A0', 1023]] as const)('%s', (board, out, measure, top) => {
  test('lights an LED, and dims it with analogWrite', async () => {
    const bright = async (code: string) => { const f = after(createWorld(led(board, out), await compile(board, `pinMode(${out}, OUTPUT); ${code}`)), 0.3); expect(f.faults).toEqual([]); return Number(f.parts.led.bright) }
    const full = await bright(`digitalWrite(${out}, HIGH);`), some = await bright(`analogWrite(${out}, 60);`)
    expect(full).toBeGreaterThan(0.2); expect(some).toBeGreaterThan(0.02); expect(some).toBeLessThan(full * 0.5)
  })
  test('reads a knob from end to end', async () => {
    const w = createWorld(circuit({ b: board, k: 'potentiometer' }, ['b:3V3 - k:VCC', 'k:SIG - b:' + measure, 'k:GND - b:GND.1']), await compile(board, '', `Serial.println(analogRead(${measure})); delay(20);`))
    const read = (turn: number) => { w.control('k', 'turn', turn); after(w, 0.2); return last(after(w, 0.2).serial) }, ends = [read(0), read(1)].sort((a, b) => a - b)
    expect(ends[0]).toBeLessThan(top * 0.02); expect(ends[1]).toBeGreaterThan(top * 0.98); expect(Math.abs(read(0.5) - top / 2)).toBeLessThan(top * 0.03)
  })
  test('5 V on a pin gives a warning', async () => {
    const f = after(createWorld(circuit({ b: board, r: ['resistor', { ohms: 100 }] }, ['b:VIN - r:1', `r:2 - b:${out}`]), await compile(board, `pinMode(${out}, INPUT);`, 'delay(10);')), 0.2)
    expect(kinds(f)).toContain('too-much-voltage')
  })
})

test('an LED without a resistor asks too much of an ESP8266 pin', async () => {
  const p = circuit({ b: 'esp8266', led: ['led', { color: 'red' }] }, ['b:D5 - led:A', 'led:K - b:GND.1'])
  expect(kinds(after(createWorld(p, await compile('esp8266', 'pinMode(D5, OUTPUT); digitalWrite(D5, HIGH);')), 0.3))).toContain('too-much-current')
})
test('an ESP32 does not start while pin 12 is held high, and starts when it is free', async () => {
  const program = await compile('esp32', 'Serial.println("started");'), f = after(createWorld(circuit({ b: 'esp32', r: ['resistor', { ohms: 1000 }] }, ['b:3V3 - r:1', 'r:2 - b:12']), program), 0.4)
  expect(kinds(f)).toContain('start-pin'); expect(f.serial).toBe('')
  expect(after(createWorld(circuit({ b: 'esp32' }, []), program), 0.4, 0.4).serial).toContain('started')
})
test('dacWrite gives a steady voltage in between', async () => {
  const w = createWorld(circuit({ b: 'esp32', r: ['resistor', { ohms: 10000 }] }, ['b:25 - r:1', 'r:2 - b:GND.1']), await compile('esp32', 'dacWrite(25, 128);'))
  expect(volts(w, after(w, 0.2), 'b:25')).toBeCloseTo(1.65, 1)
})
test('a servo on the ESP32 follows the code', async () => {
  const w = createWorld(circuit({ b: 'esp32', s: 'servo' }, ['b:VIN - s:V+', 'b:GND.1 - s:GND', 'b:18 - s:SIG']), await compile('esp32', 's.attach(18); s.write(150);', '', '#include <ESP32Servo.h>\nServo s;'))
  expect(Math.abs(Number(after(w, 1.5).parts.s.angle) - 150)).toBeLessThan(8)
})
