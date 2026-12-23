// TimerOne on the Uno: a steady beat that needs no delay and no loop
import { expect, test } from 'vitest'
import { nodeCompile } from '../../tools/precompile'
import { after, circuit, createWorld, run, volts } from './kit'

const world = async (code: string, wires: string[] = []) => {
  const r = await nodeCompile(code); if (!r.ok) throw Error(JSON.stringify(r.problems))
  return createWorld(circuit({ u: 'uno', r1: 'resistor', led1: 'led' }, wires), r.program)
}
const sketch = (setup: string, loop = '  delay(5000);') => `#include <TimerOne.h>\nvolatile int beats = 0;\nvoid tick() {\n  beats = beats + 1;\n}\nvoid setup() {\n  Serial.begin(9600);\n${setup}\n}\nvoid loop() {\n${loop}\n}\n`
/** What is printed in this many seconds */
const said = async (code: string, seconds: number) => { const w = await world(code); let s = ''; for (let i = 0; i < seconds * 20; i++) { run(w, 0.05); s += w.frame().serial } return s.trim().split(/\s+/).map(Number) }

test.each([[500, 4000], [1000, 2000], [20_000, 100], [500_000, 4], [1_000_000, 2]])('a beat of %i millionths of a second', async (us, in2) => {
  const [n] = await said(sketch(`  Timer1.initialize(${us});\n  Timer1.attachInterrupt(tick);`, '  delay(2010);\n  Serial.println(beats);\n  delay(5000);'), 2.5)
  expect(Math.abs(n - in2 * 1.005)).toBeLessThanOrEqual(1 + in2 * 0.01)
})
test('without a number a beat is one second, and the first beat comes after one beat', async () => {
  expect(await said(sketch('  Timer1.initialize();\n  Timer1.attachInterrupt(tick);', '  delay(900);\n  Serial.println(beats);\n  delay(200);\n  Serial.println(beats);\n  delay(9000);'), 1.5)).toEqual([0, 1])
})
test('the longest beat is 8.4 seconds', async () => {
  expect(await said(sketch('  Timer1.initialize(60000000);\n  Timer1.attachInterrupt(tick);', '  delay(8300);\n  Serial.println(beats);\n  delay(200);\n  Serial.println(beats);\n  delay(9000);'), 9)).toEqual([0, 1])
})
test('setPeriod changes the beat, and setting the same one again and again does not disturb it', async () => {
  const [slow, both] = await said(sketch('  Timer1.initialize(500000);\n  Timer1.attachInterrupt(tick);', '  delay(1010);\n  Serial.println(beats);\n  for (int i = 0; i < 100; i++) {\n    Timer1.setPeriod(50000);\n    delay(10);\n  }\n  Serial.println(beats);\n  delay(9000);'), 2.5)
  expect(slow).toBe(2); expect(both - slow).toBeGreaterThanOrEqual(18); expect(both - slow).toBeLessThanOrEqual(21)
})
test('stop, start and detachInterrupt', async () => {
  expect(await said(sketch('  Timer1.initialize(100000);\n  Timer1.attachInterrupt(tick);', '  delay(550);\n  Timer1.stop();\n  delay(500);\n  Serial.println(beats);\n  Timer1.start();\n  delay(250);\n  Timer1.detachInterrupt();\n  delay(500);\n  Serial.println(beats);\n  delay(9000);'), 2.2)).toEqual([5, 7])
})
test('pwm gives a part of the voltage on pin 9', async () => {
  const w = await world(sketch('  Timer1.initialize(1000);\n  Timer1.pwm(9, 256);'), ['u:9 - r1:1', 'r1:2 - led1:A', 'led1:K - u:GND.1'])
  expect(volts(w, after(w, 0.5), 'u:9')).toBeCloseTo(1.2, 1)
})
test.each(['esp32', 'esp8266'] as const)('%s says that it needs Ticker', async board => {
  const r = await nodeCompile(sketch('  Timer1.initialize(500000);\n  Timer1.attachInterrupt(tick);'), board)
  expect(r.ok).toBe(false); if (!r.ok) expect(`${r.problems[0].title} ${r.problems[0].help}`).toMatch(/Line 1: TimerOne\.h does not work on this board.*Ticker/)
})
test('the example in that message works', async () => {
  const r = await nodeCompile('#include <Ticker.h>\nTicker beat;\nvoid tick() {\n  Serial.println("tick");\n}\nvoid setup() {\n  Serial.begin(115200);\n  beat.attach(0.5, tick);\n}\nvoid loop() {\n}\n', 'esp32')
  expect(r.ok).toBe(true)
})
test('a wrong word after Timer1 or EEPROM gets the right one', async () => {
  const a = await nodeCompile(sketch('  Timer1.initialise(500000);')), b = await nodeCompile('#include <EEPROM.h>\nint n = 0;\nvoid setup() {\n  EEPROM.gett(0, n);\n}\nvoid loop() {\n}\n'), c = await nodeCompile('int n = 0;\nvoid setup() {\n  EEPROM.get(0, n);\n}\nvoid loop() {\n}\n')
  for (const [r, word] of [[a, 'initialize'], [b, 'get'], [c, 'EEPROM.h']] as const) { expect(r.ok).toBe(false); if (!r.ok) expect(JSON.stringify(r.problems[0])).toContain(word) }
})
